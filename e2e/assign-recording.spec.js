/**
 * Recordings on the Assignments page and in the Dashboard Inbox (slice A6, artboards 49 and 46). Demo Mode,
 * Science 8: Priya's two-part recording on Plate Tectonics Presentation (sci8a5), the student page and Send
 * Work on, and her work in. The sound is the sample WAV. Set FV_SHOTS to a folder to keep pictures.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';
import { needsSourceFiles } from '../scripts/e2e-build.mjs';

const PIECE = 'sci8a21';
const SHOTS = process.env.FV_SHOTS || '';
test.use({ viewport: { width: 1536, height: 740 } });

/** Demo Mode with the switch on, and the Light Refraction Lab taking recordings: six students each sent one
    (Priya's two parts, under their names) with the work they sent. */
async function start(page, { flag = true } = {}) {
  await page.addInitScript(on => {
    try {
      localStorage.setItem('fv-build-recordings', on ? '1' : '0');
    } catch (e) {}
  }, flag);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    const cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0 && !!window.RecordingData && !!RecordingData._has(cid);
  });
  await page.evaluate(aid => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const stored = getCourseSubmissions(cid);
    stored.course.send_work = true;
    stored.assessments.filter(x => x.id === aid).forEach(x => Object.assign(x, { takes_recording: true }));
    saveDemoStudentWork(cid, stored);
    const src = RecordingData.of(cid, 'sci8a5', 'st9');
    const mk = sid => {
      const st = getStudents(cid).find(s => s.id === sid);
      const name = st.firstName + ' ' + st.lastName;
      const parts = src.parts.map(p => ({ ...p, id: p.id.replace('st9', sid), by: sid, speakers: [sid] }));
      const members = [{ id: sid, name, initials: st.firstName[0] + st.lastName[0] }];
      const rec = { ...src, assessmentId: aid, parts, members, me: sid, sentBy: sid };
      return { aid, sid, rec, comments: [], transcript: null };
    };
    RecordingData._seed(cid, ['st11', 'st14', 'st12', 'st16', 'st19', 'st20'].map(mk));
  }, PIECE);
}

async function openAssignments(page) {
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  await page.locator('#ac-' + PIECE).waitFor();
}

async function openCard(page) {
  const card = page.locator('#ac-' + PIECE);
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  await expect(card.locator('.aa-row').first()).toBeVisible();
  return card;
}

const shot = async (page, loc, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(300);
  await loc.screenshot({ path: SHOTS + '/' + name + '.png' });
};

test.describe('the Assignments card', () => {
  test('shows the Recordings chip and the listening time on the button', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = page.locator('#ac-' + PIECE);
    await expect(card.locator('.assess-meta .aa-chip')).toHaveText('Recordings');
    await expect(card.locator('.assess-grade-work-btn.aa-grade')).toHaveText('Grade Submissions · 3 Min');
    await expect(card.locator('.aa-listen')).toHaveText('Listen to All');
    // Every button's line icon comes before its words.
    for (const sel of ['.aa-listen', '.aa-grade']) await expect(card.locator(sel + ' svg')).toHaveCount(1);
    await shot(page, card.locator('.assess-header'), '49-card-header');
  });

  test('an opened row has the player, the parts by name and no Transcript item', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    const row = card.locator('.aa-row').first();
    await expect(row.locator('.aa-time')).toHaveText('0:00 / 0:22');
    await expect(row.locator('.aa-part')).toHaveText([/^What Plates Are · \w+$/, /^The Boundaries · \w+$/]);
    await expect(row.locator('.aa-btn')).toHaveText('Open in Grader');
    await expect(row.getByText('Transcript')).toHaveCount(0);
    await expect(row.locator('.aa-wave .aw-bar')).toHaveCount(240);
    await shot(page, row, '49-row');
  });

  test('plays, seeks, and pauses one when another starts', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    const row = card.locator('.aa-row').first();
    await row.locator('.aa-play').click();
    await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Pause');
    await expect.poll(async () => (await row.locator('.aa-time').textContent()).startsWith('0:00 /')).toBe(false);
    // Seek by a click on the middle of the waveform.
    const box = await row.locator('.aa-wave').boundingBox();
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
    await expect.poll(async () => await row.locator('.aa-wave').getAttribute('aria-valuenow')).toMatch(/1[5-9]|2[0-2]/);
    // Listen to All takes over: the row's player pauses.
    await card.locator('.aa-listen').click();
    await expect(page.locator('#aa-bar')).toBeVisible();
    await expect(page.locator('#aa-bar .aa-bar-count')).toHaveText(/^1 of \d+$/);
    await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Play');
    await page.locator('#aa-bar .aa-bar-x').click();
    await expect(page.locator('#aa-bar')).toHaveCount(0);
  });

  test('the Open in Grader button opens the grader on her work', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    await card.locator('.aa-row .aa-btn').first().click();
    await expect(page.locator('.grader-dialog')).toBeVisible();
  });

  test('leaving the page stops the sound and takes the bar away', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    await card.locator('.aa-listen').click();
    await expect(page.locator('#aa-bar')).toBeVisible();
    await page.locator('#dock-mount nav').getByText('Dashboard').click();
    await expect(page.locator('#aa-bar')).toHaveCount(0);
  });
});

test.describe('Listen to All', () => {
  test('names whose it is, goes on to the next, and only one plays at a time', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    const bar = page.locator('#aa-bar');
    await card.locator('.aa-listen').click();
    await expect(bar.locator('.aa-bar-count')).toHaveText(/^1 of 4$/);
    const first = await bar.locator('.aa-bar-name').textContent();
    await expect(bar.locator('.aa-bar-play')).toHaveAttribute('aria-label', 'Pause');
    await bar.locator('.aa-bar-btn').click();
    await expect(bar.locator('.aa-bar-count')).toHaveText(/^2 of 4$/);
    await expect(bar.locator('.aa-bar-name')).not.toHaveText(first);
    // Pause, then play a row's own player: the bar goes, and one plays.
    await bar.locator('.aa-bar-play').click();
    await expect(bar.locator('.aa-bar-play')).toHaveAttribute('aria-label', 'Play');
    const row = card.locator('.aa-row').first();
    await row.locator('.aa-play').click();
    await expect(page.locator('#aa-bar')).toHaveCount(0);
    await expect(card.locator('.aa-play[aria-label="Pause"]')).toHaveCount(1);
    // Starting another row's player pauses this one.
    await card.locator('.aa-row').nth(1).locator('.aa-play').click();
    await expect(card.locator('.aa-play[aria-label="Pause"]')).toHaveCount(1);
    await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Play');
  });

  test('the end of the last recording closes the bar', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    await card.locator('.aa-listen').click();
    for (let i = 0; i < 4; i++)
      await page
        .locator('#aa-bar .aa-bar-btn')
        .click({ timeout: 3000 })
        .catch(() => {});
    await expect(page.locator('#aa-bar')).toHaveCount(0);
  });
});

test.describe('the Inbox', () => {
  test('a recording stack shows a waveform sheet and its time', async ({ page }) => {
    await start(page);
    await page.waitForSelector('.dash-inbox-stack');
    await page.evaluate(() => PageDashboard.render());
    const stack = page.locator('.dash-inbox-stack-group', { has: page.locator('.aa-sheet') });
    await expect(stack).toHaveCount(1);
    await expect(stack.locator('.aa-sheet .aw-bar')).toHaveCount(48);
    await expect(stack.locator('.aa-min')).toHaveText('About 3 Min');
    await shot(page, page.locator('#dash-inbox'), '46-inbox');
    // Clicking it opens the stack, as any stack opens; the page opens the grader.
    await stack.locator('.dash-inbox-stack').click();
    await page.locator('.dash-inbox-page .aa-sheet').first().click();
    await expect(page.locator('.grader-dialog')).toBeVisible();
  });
});

test.describe('with the switch off', () => {
  test('the card and the Inbox are as they were', async ({ page }) => {
    await start(page, { flag: false });
    await page.waitForSelector('.dash-inbox-stack');
    // A quiz's stack wears .aa-min for its caption (qz-assess): it is not a recording's.
    await expect(page.locator('.aa-sheet, .aa-min:not(.qz-assess)')).toHaveCount(0);
    await openAssignments(page);
    const card = page.locator('#ac-' + PIECE);
    await expect(card.locator('.aa-chip, .aa-listen, .aa-grade')).toHaveCount(0);
    // Work Together is on by default too: its Groups Asking button wears the same class, so this one is found by its action.
    await expect(card.locator('[data-action="gradeSubmissions"]')).toHaveText('Grade Submissions');
    await expect(card.locator('[data-action="gradeSubmissions"]')).toHaveJSProperty(
      'outerHTML',
      `<button type="button" class="assess-grade-work-btn" data-action="gradeSubmissions" data-aid="${PIECE}">Grade Submissions</button>`,
    );
    await card.locator('.assess-title').click();
    await expect(card.locator('.aa-row')).toHaveCount(0);
  });
});

test('with the switch off the page is the markup it was without these files', async ({ page }) => {
  needsSourceFiles(test, 'it takes import lines out of the entry module, teacher/entry.js');
  const markup = async blocked => {
    const p = await page.context().newPage();
    /* Without these files: the page runs its files from one entry (teacher/entry.js; docs/plans/es-modules-plan.md,
       slice 10), where a blocked file would stop every file, so their import lines come out of the entry instead.
       Nothing else imports them. */
    if (blocked)
      await p.route('**/teacher/entry.js', async r => {
        const res = await r.fetch();
        const text = await res.text();
        const without = text.replace(/^import '\.\/assign-audio[\w-]*\.js';\n/gm, '');
        expect(text.split('\n').length - without.split('\n').length).toBe(7);
        await r.fulfill({ response: res, body: without });
      });
    await p.addInitScript(() => localStorage.setItem('fv-build-recordings', '0'));
    await p.goto('/login.html?demo=1');
    await p.waitForURL(/\/dashboard/, { timeout: 15000 });
    await p.waitForSelector('.dash-inbox-stack');
    await p.evaluate(aid => {
      const cid = getActiveCourse();
      setStudentPageSwitch(cid, true, 'on_return');
      const stored = getCourseSubmissions(cid);
      stored.course.send_work = true;
      stored.assessments.filter(x => x.id === aid).forEach(x => Object.assign(x, { takes_recording: true }));
      saveDemoStudentWork(cid, stored);
    }, PIECE);
    await p.goto('/assignments');
    await p.locator('#ac-' + PIECE).waitFor();
    await p.locator('#ac-' + PIECE + ' .assess-title').click();
    await p
      .locator('#ac-' + PIECE + ' .rsg-student')
      .first()
      .waitFor();
    const card = await p.locator('#ac-' + PIECE).evaluate(el => el.outerHTML);
    await p.goto('/dashboard');
    await p.waitForSelector('.dash-inbox-stack');
    const inbox = await p.locator('#dash-inbox').evaluate(el => el.outerHTML);
    await p.close();
    return { card, inbox };
  };
  const without = await markup(true);
  const off = await markup(false);
  expect(without.card).toContain('rsg-student');
  expect(without.inbox).toContain('dash-inbox-stack');
  // Sizes the page fits to its window as it settles are not markup these files write.
  const bare = h => h.replace(/ style="[^"]*"/g, '');
  const where = (a0, b0) => {
    const [a, b] = [bare(a0), bare(b0)];
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i === a.length && i === b.length
      ? 'same'
      : a.slice(Math.max(0, i - 80), i + 80) + ' <> ' + b.slice(Math.max(0, i - 80), i + 80);
  };
  expect(where(off.card, without.card)).toBe('same');
  expect(where(off.inbox, without.inbox)).toBe('same');
});

for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const font of FONTS) {
    test(`fits at ${w} x ${h} in the ${font} font`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await start(page);
      await openAssignments(page);
      await useFont(page, font);
      const card = await openCard(page);
      const row = card.locator('.aa-player').first();
      const box = await row.boundingBox();
      const parts = await row.locator('.aa-play, .aa-wave, .aa-rate, .aa-btn, .aa-help').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { cls: el.className, l: r.left, r: r.right, w: r.width };
        }),
      );
      // Nothing runs out of the player, and the page does not scroll sideways.
      for (const p of parts) {
        expect(p.l, p.cls).toBeGreaterThanOrEqual(box.x - 1);
        expect(p.r, p.cls).toBeLessThanOrEqual(box.x + box.width + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      // The header's buttons stay on the card.
      const head = await card.locator('.assess-header').boundingBox();
      for (const b of await card.locator('.assess-header-actions button:visible').all()) {
        const r = await b.boundingBox();
        expect(r.x + r.width).toBeLessThanOrEqual(head.x + head.width + 1);
      }
      if (font === 'page') await shot(page, page.locator('body'), `49-${w}x${h}`);
    });
  }
}

test('plays, seeks and goes on to the next at four times slower CPU', async ({ page }) => {
  // Every step of a throttled run on a GitHub runner is several times slower; the assertions are as they were.
  test.setTimeout(150_000);
  await start(page);
  await openAssignments(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU || 4) });
  const card = await openCard(page);
  const row = card.locator('.aa-row').first();
  // Every place the playhead is painted, from Play to Pause, read each frame from the row as it is now
  // (the row is drawn again while it plays).
  await row.evaluate(r => {
    const row = '[data-aa-row][data-sid="' + r.dataset.sid + '"][data-aid="' + r.dataset.aid + '"] ';
    const sel = row + '.aa-wave[style*="--aw-played"], ' + row + '.aa-wave [style*="--aw-played"]';
    const seen = (window.__playheads = []);
    const look = () => {
      const w = document.querySelector(sel);
      const v = w ? parseFloat(w.style.getPropertyValue('--aw-played')) : NaN;
      if (!isNaN(v) && v !== seen[seen.length - 1]) seen.push(v);
      if (!window.__playheadsDone) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await row.locator('.aa-play').click();
  await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Pause');
  await expect
    .poll(async () => Number(await row.locator('.aa-wave').getAttribute('aria-valuenow')), { timeout: 15000 })
    .toBeGreaterThanOrEqual(1);
  // The playhead is a position, not a jump: while playing it only ever moves on.
  const at = Number(await row.locator('.aa-wave').getAttribute('aria-valuenow'));
  await page.waitForTimeout(600);
  expect(Number(await row.locator('.aa-wave').getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(at);
  const heads = await page.evaluate(() => ((window.__playheadsDone = true), window.__playheads.slice()));
  // It moved on (a slow runner paints few frames), and never back.
  expect(heads.length).toBeGreaterThan(1);
  expect(heads[heads.length - 1]).toBeGreaterThan(heads[0]);
  expect(heads.filter((x, i) => i > 0 && x < heads[i - 1])).toEqual([]);
  await row.locator('.aa-play').click();
  await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Play');
  const bar = page.locator('#aa-bar');
  await card.locator('.aa-listen').click();
  await expect(bar.locator('.aa-bar-count')).toHaveText(/^1 of 4$/);
  await bar.locator('.aa-bar-btn').click();
  await expect(bar.locator('.aa-bar-count')).toHaveText(/^2 of 4$/);
  await expect(bar.locator('.aa-bar-play')).toHaveAttribute('aria-label', 'Pause');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
