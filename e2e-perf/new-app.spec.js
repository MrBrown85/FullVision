/**
 * The speed guard of the computer app, on the live site's data layer: the Gradebook, the Grader and Assignments, on Demo Mode's
 * class of 27 students and 52 pieces of work with about 640 pieces of student work in (work-in.js), at a quarter of the CPU's
 * speed, near a school Chromebook. The old app's was tests/speed-guard.test.js.
 *
 * Each step is timed ROUNDS times, from the press reaching the page to the first frame that shows what it does, and the middle
 * one is held to its limit in LIMITS. The numbers are in the run's summary.
 *
 *   npx playwright test --config=playwright.speed.config.js      SPEED_ROUNDS=10 for the spread, when a limit is set
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { PIECE, workIn } from './work-in.js';

const APP = process.env.SPEED_APP;
const ROUNDS = Number(process.env.SPEED_ROUNDS) || 3;
const CPU = Number(process.env.PERF_CPU) || 4;
/** In milliseconds: about 1.5 times the middle of ten rounds on GitHub's machines, and over the middle on the slowest of three.
    The same build took 770, 955 and 1,513 to open the Gradebook on them. Beside each, the middle on the second and the third, and
    the middle before that work (Dec 31 2026). The aim is less: 1 s for a page and 0.1 s for a press. */
const LIMITS = {
  'Gradebook, opened': 1780, // 955, 1,513, and about a twelfth more since every page is in the first file; before 1,719
  'Grader, from a cell': 600, // 364; before 331, or 1,250 behind Demo Mode's server
  'Grader, next student': 180, // 116, 130; before 112
  'Grader, a level': 510, // 334, 462; before 713
  'Grader, closed': 400, // 269, 358; before 247
  'Assignments, from the Gradebook': 1050, // 698, 931; before 591
  'Assignments, a piece opened': 470, // 309, 428; before 298
  'Assignments, a level': 540, // 350, 487; before 466
  'Gradebook, from Assignments': 520, // 347, 474; before 296
};

const THUMB = readFileSync('assets/sample-work/cell-lab-cece-1-thumb.jpg').toString('base64');

/** Puts the work in Demo Mode's log, its photos beside it, before the next page is opened. */
async function putIn(page, { entries }) {
  await page.evaluate(
    async ([all, picture]) => {
      const bytes = Uint8Array.from(atob(picture), each => each.charCodeAt(0));
      const data = new Blob([bytes], { type: 'image/jpeg' });
      const open = indexedDB.open('fullvision demo log');
      await new Promise((done, failed) => Object.assign(open, { onsuccess: done, onerror: failed }));
      const write = open.result.transaction(['entries', 'files'], 'readwrite');
      for (const id of all.flatMap(({ arrived = [] }) => arrived))
        for (const name of [id, `${id}-small`]) write.objectStore('files').put(data, `sci8/${name}`);
      for (const entry of all) write.objectStore('entries').add(entry);
      await new Promise((done, failed) => Object.assign(write, { oncomplete: done, onerror: failed }));
      open.result.close();
    },
    [entries, THUMB],
  );
}

/** Looks at every frame for what a step shows, in the page itself: asked from outside, the answer waits behind Demo Mode's
    server, which runs in the page and which no signed-in teacher has. */
const watchFrames = () => {
  window.until = (shows, from) =>
    new Promise(tell => {
      const look = () => (shows() ? tell(Math.round(performance.now() - from())) : requestAnimationFrame(look));
      look();
    });
  window.gridShown = window.until(
    () => document.querySelector('[role="grid"] [data-row]'),
    () => 0,
  );
};

/** Once frames have come one after another for a second. As the Gradebook opens, Demo Mode's server puts the work in again, in
    the page, and hands over the whole class: seconds, on a slowed CPU, that no signed-in teacher waits. A press that met them
    took one time, and a press that didn't another. */
const settled = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        let last = performance.now();
        let since = last;
        const look = () => {
          const now = performance.now();
          if (now - last > 100) since = now;
          last = now;
          if (now - since > 1000) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );

/** From the press reaching the page to the first frame where `shows`, given `what`, is true. */
async function timed(page, press, shows, what = null) {
  const took = await page.evaluateHandle(
    ([test, given]) => {
      let at = null;
      for (const kind of ['pointerdown', 'keydown'])
        addEventListener(kind, event => (at ??= event.timeStamp), { capture: true, once: true });
      const isShown = new Function('what', `return (${test})(what)`);
      return { ms: window.until(() => at !== null && isShown(given), () => at) }; // prettier-ignore
    },
    [String(shows), what],
  );
  await press();
  return took.evaluate(({ ms }) => ms);
}
/** Run in the page. */
const SHOWS = {
  student: was => ![null, undefined, was].includes(document.querySelector('[role="dialog"] header p')?.textContent),
  noGrader: () => !document.querySelector('[role="dialog"]'),
  pressed: button => button.isConnected && button.getAttribute('aria-pressed') === 'true',
  card: title => [...document.querySelectorAll('article')].some(each => each.textContent.includes(title)),
  cardOpen: title =>
    [...document.querySelectorAll('article')].some(
      each => each.textContent.includes(title) && each.querySelector('section [data-row]'),
    ),
  grid: () => Boolean(document.querySelector('[role="grid"] [data-row]')),
};

const grid = page => page.getByRole('grid', { name: 'Scores' });
const grader = page => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Done' }) });
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });

/** The piece's title in the Gradebook. It is the newest, so its column is in sight as the page opens. */
const titleOf = page => page.getByRole('button', { name: new RegExp(`^${PIECE.title}`) });

/** Presses the row's level that isn't chosen. */
async function giveLevel(page, row) {
  const levels = row.getByRole('button', { name: /^(Emerging|Extending)( [−+])?$/ });
  const at = (await levels.first().getAttribute('aria-pressed')) === 'true' ? 1 : 0;
  return timed(page, () => levels.nth(at).click(), SHOWS.pressed, await levels.nth(at).elementHandle());
}

/** One round: every step's time, by its name, into `took`. */
async function round(page, took) {
  await page.goto(`${APP}/gradebook`);
  took['Gradebook, opened'] = await page.evaluate(() => window.gridShown);

  await settled(page);
  const column = await titleOf(page).getAttribute('data-title');
  const cell = page.locator(`[data-row][data-column="${column}"]`).first();
  took['Grader, from a cell'] = await timed(page, () => cell.click(), SHOWS.student);
  // Its work beside it, or the class isn't the one this is about.
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toBeVisible();
  const was = await grader(page).locator('header p').first().textContent();
  const next = grader(page).getByRole('button', { name: 'Next Student' });
  took['Grader, next student'] = await timed(page, () => next.click(), SHOWS.student, was);
  took['Grader, a level'] = await giveLevel(page, grader(page).getByRole('group', { name: PIECE.row, exact: true }));
  const done = grader(page).getByRole('button', { name: 'Done' });
  took['Grader, closed'] = await timed(page, () => done.click(), SHOWS.noGrader);

  const card = page.getByRole('article', { name: PIECE.title, exact: true });
  took['Assignments, from the Gradebook'] = await timed(page, () => go(page, 'Assignments').click(), SHOWS.card, PIECE.title); // prettier-ignore
  const opener = card.getByRole('button', { name: PIECE.title, exact: true });
  took['Assignments, a piece opened'] = await timed(page, () => opener.click(), SHOWS.cardOpen, PIECE.title);
  took['Assignments, a level'] = await giveLevel(page, card.locator('section [data-row]').first());
  took['Gradebook, from Assignments'] = await timed(page, () => go(page, 'Gradebook').click(), SHOWS.grid);
}

const middle = all => [...all].sort((one, other) => one - other)[Math.floor(all.length / 2)];

test('the Gradebook, the Grader and Assignments are as quick as they were', async ({ browser }) => {
  const rounds = [];
  for (let at = 0; at < ROUNDS; at += 1) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    await context.addInitScript(watchFrames);
    const page = await context.newPage();
    await page.goto(`${APP}/login.html?demo=1`);
    await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
    await putIn(page, workIn(Date.now()));
    // Opened once with the work in, so this browser keeps the class with it, as a teacher's does.
    await page.goto(`${APP}/gradebook`);
    await expect(
      page.getByRole('gridcell', { name: new RegExp(`, ${PIECE.title}: .*has photos$`) }).first(),
    ).toBeVisible();
    const slow = await context.newCDPSession(page);
    await slow.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const took = {};
    rounds.push(took);
    await round(page, took).catch(async error => {
      console.log(took, (await page.locator('body').ariaSnapshot()).slice(0, 6000)); // where it stopped
      throw error;
    });
    await context.close();
  }
  const steps = Object.keys(rounds[0]).map(name => {
    const all = rounds.map(each => each[name]);
    return { name, middle: middle(all), least: Math.min(...all), most: Math.max(...all), limit: LIMITS[name] };
  });
  console.table(steps);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Speed of the computer app (ms, ${ROUNDS} rounds)\n\n| Step | Middle | Least | Most | Limit |\n| --- | --- | --- | --- | --- |\n` +
        steps.map(each => `| ${Object.values(each).join(' | ')} |\n`).join(''),
    );
  expect(steps.filter(each => !(each.middle <= each.limit)).map(({ name, middle: ms, limit }) => `${name}: ${ms} ms, over ${limit}`)).toEqual([]); // prettier-ignore
});
