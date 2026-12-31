/**
 * Speed recorder: load time and click response of the phone page, on a class
 * of 30 students by 60 assessments with every cell scored, and of the student
 * page. It records numbers; it never fails on them. A test fails only when a
 * page does not draw at all.
 * What does fail is e2e-perf/new-app.spec.js, for the computer app.
 *
 * Run: npx playwright test --config=playwright.perf.config.js
 * Slowed: PERF_CPU=4 (a quarter-speed CPU), PERF_NET=fast3g (a slow network; see slowDown below).
 * Numbers: printed as a table, attached to the report, and written to
 * test-results/perf/<name>.json (and to $GITHUB_STEP_SUMMARY on CI).
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/** The first by last name in Demo Mode's class, so theirs is the card in front. */
const FIRST = 'st1';
const levelOf = (student, piece) => 1 + ((student + piece) % 4);

// perf-ab runs this file on its base too, and one from before Dec 31 2026 has the class in door/.
const SAMPLE = ['data-api', 'door'].map(folder => `${folder}/sampleClass.json`).find(file => fs.existsSync(file));
const OLD_PIECES = JSON.parse(fs.readFileSync(SAMPLE, 'utf8')).things.filter(({ thing }) => thing === 'assessment');

/** What makes Demo Mode's class 30 students by 60 assessments, every cell scored: three more students, and 60 pieces in the
    place of its own. */
function bigClass() {
  const put = (thing, id, fields) =>
    Object.entries({ here: true, ...fields }).map(([part, value]) => ({ thing, id, part, put: value }));
  const more = [28, 29, 30].flatMap(n => [
    ...put('person', `st${n}-person`, { firstName: `Student${n}`, lastName: `Z${n}`, preferred: `Student${n}` }),
    ...put('student', `st${n}`, { person: `st${n}-person`, position: n, designations: [], isFlagged: false }),
  ]);
  const students = Array.from({ length: 30 }, (_, at) => `st${at + 1}`);
  const pieces = Array.from({ length: 60 }, (_, at) => ({
    id: `assess-${String(at + 1).padStart(3, '0')}`,
    title: `Task ${at + 1}`,
    assigned: new Date(Date.UTC(2026, 8, 3 + at)).toISOString().slice(0, 10),
    competencies: [['QP1', 'PC2', 'CM1'][at % 3]],
  }));
  const own = { category: 'sci8-cat-labs', isDraft: false, position: 0, scoring: 'levels', core: [], factor: 1 };
  const how = {
    way: 'alone',
    groups: [],
    leftOut: [],
    eachStudent: [],
    takes: [],
    afterDue: 'keep',
    groupWork: 'each',
  };
  return [
    ...OLD_PIECES.map(({ id }) => ({ thing: 'assessment', id, part: 'here', put: false })),
    ...more,
    ...pieces.flatMap(({ id, ...fields }) => put('assessment', id, { ...own, ...how, ...fields })),
    ...students.flatMap((student, s) =>
      pieces.map(({ id, competencies: [competency] }, p) => {
        return { student, work: id, part: 'level', competency, put: { level: levelOf(s, p), sign: 0 } };
      }),
    ),
  ];
}

/** Writes it into Demo Mode's log (layer/demo/log.ts), as if a visitor had made it, with Demo Mode on. From a page of no
    files, so the phone page is still loaded from nothing. */
async function seedBigClass(page) {
  await page.route('**/nothing-yet', route => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto('/nothing-yet');
  await page.evaluate(async edits => {
    localStorage.setItem('gb-demo-mode', '1');
    localStorage.setItem('gb-demo-mode-token', crypto.randomUUID());
    const open = indexedDB.open('fullvision demo log', 1);
    open.onupgradeneeded = () => {
      for (const store of ['about', 'files']) open.result.createObjectStore(store);
      open.result.createObjectStore('entries', { autoIncrement: true });
    };
    await new Promise((done, failed) => Object.assign(open, { onsuccess: done, onerror: failed }));
    const write = open.result.transaction('entries', 'readwrite');
    const sent = { device: 'perf', changes: [{ id: 'perf-big-class', age: 0, edits }] };
    write.objectStore('entries').add({ at: Date.now(), classId: 'sci8', sent });
    await new Promise((done, failed) => Object.assign(write, { oncomplete: done, onerror: failed }));
    open.result.close();
  }, bigClass());
  await slowDown(page);
}

/* PERF_CPU=4 runs the page at a quarter speed, near a school Chromebook. PERF_NET=fast3g gives it a slow
   network, as Chrome's DevTools preset of that name (Slow 4G in newer Chrome): 562.5 ms each way and about
   1.4 Mbit/s down, from a cold cache, the way a teacher meets a new release on a school's crowded Wi-Fi. perf-ab
   (scripts/perf-ab.mjs) times rounds of each. */
const NETWORKS = {
  fast3g: {
    latency: 562.5,
    downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8,
    uploadThroughput: (750 * 1024 * 0.9) / 8,
  },
};
const LOAD_TIMEOUT = process.env.PERF_NET ? 240_000 : 15_000;
async function slowDown(page) {
  const rate = Number(process.env.PERF_CPU) || 1;
  const net = NETWORKS[process.env.PERF_NET];
  if (process.env.PERF_NET && !net) throw new Error('PERF_NET: no network called ' + process.env.PERF_NET);
  if (rate <= 1 && !net) return;
  const cdp = await page.context().newCDPSession(page);
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  if (net) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net });
  }
}

// Event Timing (the data behind INP): the longest input-to-next-paint since
// the observer started. Installed before any page script runs.
async function watchInputs(page) {
  await page.addInitScript(() => {
    window.__perfEvents = [];
    window.__lcp = null;
    try {
      new PerformanceObserver(list => {
        const last = list.getEntries().pop();
        if (last) window.__lcp = last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.__perfEvents.push({ name: e.name, duration: e.duration });
      }).observe({ type: 'event', durationThreshold: 16, buffered: true });
    } catch (_) {}
  });
}

async function loadNumbers(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      loadMs: nav ? Math.round(nav.loadEventEnd) : null,
      readyMs: Math.round(performance.now()),
      lcpMs: window.__lcp == null ? null : Math.round(window.__lcp),
      scripts: performance.getEntriesByType('resource').filter(r => r.initiatorType === 'script').length,
      transferKB: Math.round(
        performance.getEntriesByType('resource').reduce((n, r) => n + (r.transferSize || 0), 0) / 1024,
      ),
    };
  });
}

// One click, timed from just before the click to the frame after `done`
// appears, plus the longest Event Timing entry the click produced.
async function clickNumbers(page, click, done) {
  await page.evaluate(() => (window.__perfEvents = []));
  const t0 = await page.evaluate(() => performance.now());
  await click();
  await done();
  const t1 = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => r(performance.now()))));
  const longest = await page.evaluate(() => Math.max(0, ...window.__perfEvents.map(e => e.duration)));
  return { clickToDrawnMs: Math.round(t1 - t0), longestEventMs: Math.round(longest) };
}

const rows = [];
function record(testInfo, name, numbers) {
  const row = { name, ...numbers };
  rows.push(row);
  const dir = path.join('test-results', 'perf');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name.replace(/\W+/g, '-') + '.json'), JSON.stringify(row, null, 2));
  testInfo.attach(name, { body: JSON.stringify(row, null, 2), contentType: 'application/json' });
}

test.afterAll(() => {
  console.table(rows);
  if (process.env.GITHUB_STEP_SUMMARY && rows.length) {
    const keys = [...new Set(rows.flatMap(Object.keys))];
    const md =
      '## Speed (30 students x 60 assessments)\n\n| ' +
      keys.join(' | ') +
      ' |\n|' +
      keys.map(() => ' --- ').join('|') +
      '|\n' +
      rows.map(r => '| ' + keys.map(k => r[k] ?? '').join(' | ') + ' |').join('\n') +
      '\n';
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  }
});

test('Phone grade tab', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedBigClass(page);
  await watchInputs(page);
  await page.goto('/teacher-mobile/');
  await page.locator('.m-tab-item[data-tab="grade"]').waitFor({ timeout: LOAD_TIMEOUT });
  const load = await loadNumbers(page);
  const tab = await clickNumbers(
    page,
    () => page.locator('.m-tab-item[data-tab="grade"]').click(),
    () => page.locator('#m-screen-grade-picker').waitFor(),
  );
  await page.locator('.m-seg-btn[data-val="all"]').click();
  // Opening a task slides the grading screen in (0.35 s). openMs is the tap
  // to the screen being there; openSettledMs is the tap to the screen at rest.
  const swiper = page.locator('#m-screen-grade-swiper');
  const t0 = await page.evaluate(() => performance.now());
  const open = await clickNumbers(
    page,
    () => page.locator('#m-grade-list .m-tg-row[data-aid="assess-030"]').click(),
    () => swiper.waitFor(),
  );
  // Checked every frame, so the frame the slide ends on is the one counted.
  const settled = await (
    await page.waitForFunction(
      () => {
        const s = document.getElementById('m-screen-grade-swiper');
        return s && !/m-push-enter/.test(s.className) && performance.now();
      },
      null,
      { polling: 'raf' },
    )
  ).jsonValue();
  // The tap is timed on a screen at rest. Timed during the slide, Playwright
  // waits for the button to stop moving before it taps, so the slide was
  // counted as the tap (it read about 395 ms; S19-C10). A finger does not
  // wait: a tap during the slide scores at once.
  // The first student has a 2 on Task 30 (levelOf), so tapping 3 changes the mark, and
  // the 3 itself must light up (any lit level was already there).
  const card = page.locator(`.m-swiper-card[data-sid="${FIRST}"]`);
  const level3 = card.locator('.m-score-btn[data-score="3"]');
  const level4 = card.locator('.m-score-btn[data-score="4"]');
  await expect(card.locator('.m-score-btn[data-score="2"]')).toHaveClass(/m-score-active/);
  // In the page, from the click reaching it: drawnMs, the first frame that
  // shows the 3 (its fill then fades in over 0.15 s, which blocks nothing);
  // readyMs, the first moment after that frame the page is free to take the
  // next tap.
  await page.evaluate(first => {
    const btn = document.querySelector(`.m-swiper-card[data-sid="${first}"] .m-score-btn[data-score="3"]`);
    const tap = (window.__tap = {});
    document.addEventListener('click', e => (tap.at = e.timeStamp), { capture: true, once: true });
    const watch = () => {
      if (tap.at == null || !btn.classList.contains('m-score-active')) return requestAnimationFrame(watch);
      tap.drawn = performance.now() - tap.at;
      const ch = new MessageChannel();
      ch.port1.onmessage = () => (tap.ready = performance.now() - tap.at);
      ch.port2.postMessage(0);
    };
    requestAnimationFrame(watch);
  }, FIRST);
  const score = await clickNumbers(
    page,
    () => level3.click(),
    () => page.waitForFunction(() => window.__tap.ready != null, null, { polling: 'raf' }),
  );
  const inPage = await page.evaluate(() => window.__tap);
  // The next tap is taken: another level on the card can be tapped (seen,
  // still, enabled, nothing over it). trial: true checks without tapping.
  await level4.click({ trial: true });
  record(testInfo, 'Phone grade tab', {
    ...load,
    tabMs: tab.clickToDrawnMs,
    openMs: open.clickToDrawnMs,
    openSettledMs: Math.round(settled - t0),
    scoreTapMs: score.clickToDrawnMs,
    scoreTapDrawnMs: Math.round(inPage.drawn),
    scoreTapReadyMs: Math.round(inPage.ready),
    scoreTapLongestEventMs: score.longestEventMs,
  });
});

/* The student page, from a printed card: load to the card screen drawn (readyMs, the number perf-ab compares), then
   Yes to the Assignments tab drawn. Demo Mode's sample card; nothing is asked of a server. Added with the
   student page's move to modules (docs/plans/es-modules-plan.md, slice 8), which perf-ab could not see before. */
test('Student page', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await watchInputs(page);
  await slowDown(page);
  await page.goto('/s/#demo-card-rec-closed');
  await page.getByRole('button', { name: 'Continue' }).waitFor({ timeout: LOAD_TIMEOUT });
  const load = await loadNumbers(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  const signIn = await clickNumbers(
    page,
    () => page.getByRole('button', { name: 'Yes', exact: true }).click(),
    () => page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().waitFor(),
  );
  record(testInfo, 'Student page', { ...load, signInMs: signIn.clickToDrawnMs });
});
