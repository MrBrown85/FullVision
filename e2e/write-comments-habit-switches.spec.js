import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Work Habits switches on Write Comments (Colin, Nov 27): each habit's
   row has an In the Comment switch that adds the habit to the comment or
   takes it out. The bank's sentence is worded again for the habits it now
   names; a sentence the teacher edited is never rewritten; Generate Again
   keeps the choices; a sentence sits under the first habit it names; two
   sentences naming one habit show no note. Demo Mode,
   Science 8's Report 2, Cece. */
test.use({ viewport: { width: 1440, height: 1100 } });

const KEYS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
// Consistently: Completes Work, Comes Ready (one sentence); Usually: Works With Others, Takes Part (another).
const RATED = { completes: 4, ready: 4, others: 3, part: 3, feedback: 3, devices: 4 };

async function open(page, ratings = RATED) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(r => window.Router.navigate(r), '/reports');
  await page.locator('#tq-narrative').waitFor({ state: 'attached' });
  await page.evaluate(() => {
    const cfg = getReportConfig('sci8') || {};
    saveReportConfig('sci8', Object.assign({}, cfg, { form: ReportSheets.form() }));
  });
  await page.evaluate(r => window.Router.navigate(r), '/reports?tab=questionnaire&student=st1');
  await page.locator('#tq-narrative').waitFor({ state: 'attached' });
  await page.locator('#report-period').selectOption('Report 2');
  await page.locator('#tq-narrative').waitFor({ state: 'attached' });
  for (const key of KEYS)
    if (ratings[key]) await page.locator(`.qn-hs-stop[data-habit="${key}"][data-value="${ratings[key]}"]`).click();
  await page.locator('#tq-generate').click();
  await expect(lines(page).first()).toBeVisible();
}

const sw = (page, key) => page.locator(`.wc-fact-wrap[data-fact="habit:${key}"] input[role="switch"]`);
const lines = page => page.locator('.wc-box[data-part="habits"] .wc-line .wc-text');
const comment = page => page.locator('#tq-narrative').inputValue();
/* The switch clicked the way a teacher does (it is an invisible input over the track). */
const flip = async (page, key) => {
  await page.locator(`.wc-fact-wrap[data-fact="habit:${key}"] .wc-sw`).click();
};
const states = async page => {
  const out = {};
  for (const k of KEYS) out[k] = await sw(page, k).isChecked();
  return out;
};
const choice = page =>
  page.evaluate(() => (getStudentTermRating('sci8', 'st1', 'term-2').draftMeta || {}).habit_choice || null);
/* The habit each sentence sits under, first habit's name by sentence text. */
const placed = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.wc-box[data-part="habits"] .wc-line')].map(l => [
      l.closest('.wc-fact-wrap').dataset.fact.replace('habit:', ''),
      l.querySelector('.wc-text').textContent,
    ]),
  );

for (const font of FONTS) {
  test.describe(font + ' font', () => {
    test('each habit row has an In the Comment switch, on when a sentence names it, in one line', async ({ page }) => {
      await open(page);
      await useFont(page, font);
      expect(await states(page)).toEqual({
        completes: true,
        ready: true,
        others: true,
        part: true,
        feedback: false,
        devices: false,
      });
      for (const k of KEYS) {
        await expect(sw(page, k)).toHaveAttribute('role', 'switch');
        await expect(sw(page, k)).toHaveAccessibleName('In the Comment');
      }
      // The switch, the bars and the rating word sit on one line at the row's right end, in the row.
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('.wc-box[data-part="habits"] .wc-fact')].map(f => {
          const r = f.getBoundingClientRect();
          const box = el => el.getBoundingClientRect();
          const s = box(f.querySelector('.wc-sw'));
          const b = box(f.querySelector('.qn-hs'));
          const v = f.querySelector('.wc-val');
          return {
            sameLine: Math.abs(s.top + s.height / 2 - (b.top + b.height / 2)) < 3,
            inside: s.right <= r.right + 0.5 && s.left >= r.left,
            afterWord: s.left >= box(v).right - 0.5,
            wordFits: v.scrollWidth <= v.clientWidth + 0.5,
            w: s.width,
          };
        }),
      );
      for (const r of rows) {
        expect(r).toMatchObject({ sameLine: true, inside: true, afterWord: true, wordFits: true });
        expect(r.w).toBeCloseTo(rows[0].w, 0);
      }
    });

    test('a switch on adds the habit, a switch off takes it out, and the choice is kept', async ({ page }) => {
      await open(page);
      await useFont(page, font);
      const was = await comment(page);
      await flip(page, 'devices');
      await expect(sw(page, 'devices')).toBeChecked();
      expect((await placed(page)).map(a => a[0])).toContain('devices');
      expect(await comment(page)).not.toBe(was);
      // The bank's own wording for the habit: the comment still says every other habit it did.
      expect(await comment(page)).toContain('hands in her work on time');
      await flip(page, 'feedback');
      await expect(sw(page, 'feedback')).toBeChecked();
      expect((await placed(page)).map(a => a[0])).toContain('feedback');
      // Off: the sentence is worded again without it.
      await flip(page, 'completes');
      await expect(sw(page, 'completes')).not.toBeChecked();
      expect(await comment(page)).not.toContain('hands in her work on time');
      expect(await states(page)).toEqual({
        completes: false,
        ready: true,
        others: true,
        part: true,
        feedback: true,
        devices: true,
      });
      // A sentence that named only that habit goes.
      await flip(page, 'ready');
      const kept = await choice(page);
      expect(kept.off.sort()).toEqual(['completes', 'ready']);
      expect(kept.on).toEqual(expect.arrayContaining(['devices', 'feedback']));
      // Back on again.
      await flip(page, 'completes');
      await expect(sw(page, 'completes')).toBeChecked();
      expect(await comment(page)).toContain('done on time');
    });

    test('every habit switched on has its own sentence, six switches on, six habits named', async ({ page }) => {
      await open(page);
      await useFont(page, font);
      for (const k of KEYS) {
        if (!(await sw(page, k).isChecked())) await flip(page, k);
      }
      for (const k of KEYS) await expect(sw(page, k)).toBeChecked();
    });

    test('Generate Again keeps what is on and leaves out what is off', async ({ page }) => {
      await open(page);
      await useFont(page, font);
      await flip(page, 'devices');
      await flip(page, 'feedback');
      await flip(page, 'completes');
      const want = { completes: false, ready: true, others: true, part: true, feedback: true, devices: true };
      for (let n = 0; n < 3; n++) {
        await page.locator('#tq-generate').click();
        await expect.poll(() => states(page)).toEqual(want);
        const text = await comment(page);
        expect(text).not.toContain('hands in her work on time');
        const at = (await placed(page)).map(a => a[0]);
        expect(at).toContain('devices');
        expect(at).toContain('feedback');
      }
      // And after the page is opened again.
      await page.reload();
      await page.locator('#report-period').selectOption('Report 2');
      await expect.poll(() => states(page)).toEqual(want);
    });

    test('a sentence the teacher edited is never rewritten; its habits stay on and cannot be switched', async ({
      page,
    }) => {
      await open(page);
      await useFont(page, font);
      await lines(page).first().click();
      const mine = 'She is dependable about handing in work and arriving ready.';
      await page.locator('.wc-edit').fill(mine);
      await page.keyboard.press('Enter');
      await expect(lines(page).first()).toHaveText(mine);
      for (const k of ['completes', 'ready']) {
        await expect(sw(page, k)).toBeChecked();
        await expect(sw(page, k)).toBeDisabled();
      }
      await flip(page, 'devices');
      await flip(page, 'others');
      await expect(sw(page, 'others')).not.toBeChecked();
      expect(await comment(page)).toContain(mine);
      await page.locator('#tq-generate').click();
      await expect.poll(() => comment(page)).toContain(mine);
      await expect(sw(page, 'others')).not.toBeChecked();
      await expect(sw(page, 'devices')).toBeChecked();
    });

    test('a sentence sits under the first habit it names; the others it names are lit when it is pointed at', async ({
      page,
    }) => {
      await open(page);
      await useFont(page, font);
      const at = await placed(page);
      // "hands in her work … comes to class ready" names Completes Work first; "works well with others … joins in" Works With Others.
      expect(at.map(a => a[0])).toEqual(['completes', 'others']);
      const first = page.locator('.wc-fact-wrap[data-fact="habit:completes"] .wc-line');
      await first.hover();
      await expect(page.locator('.wc-fact-wrap[data-fact="habit:ready"] .wc-fact')).toHaveClass(/\bhot\b/);
      await expect(page.locator('.wc-fact-wrap[data-fact="habit:others"] .wc-fact')).not.toHaveClass(/\bhot\b/);
      await page.locator('.wc-fact-wrap[data-fact="habit:others"] .wc-line').hover();
      await expect(page.locator('.wc-fact-wrap[data-fact="habit:part"] .wc-fact')).toHaveClass(/\bhot\b/);
      await expect(page.locator('.wc-fact-wrap[data-fact="habit:ready"] .wc-fact')).not.toHaveClass(/\bhot\b/);
      // Taking the first habit out moves the sentence under the next one it names.
      await flip(page, 'completes');
      expect((await placed(page)).map(a => a[0])).toEqual(['ready', 'others']);
    });

    test('two sentences naming one habit show no note and both stay', async ({ page }) => {
      await open(page);
      await useFont(page, font);
      await page.locator('.wc-box[data-part="habits"] [data-do="wcSay"]').click();
      await expect(page.locator('#wc-notes .wc-note', { hasText: /sentences name / })).toHaveCount(0);
      expect((await states(page)).completes).toBe(true);
    });
  });
}

test.describe('motion', () => {
  /* The In the Comment switch pressed the way the page's own script does: the input, in the same task as the
     read. (The span around it takes no click: pressing it read the glide the card's opening was still
     playing, which ends before a slow runner reads it.) Returns what the moved sentence is doing in that
     task, and, when `busy` ms is given, holds the page busy right after the press, then times each glide on
     the animation clock from the moment it really starts to the moment it ends. */
  const press = (page, busy = 0) =>
    page.evaluate(async busyMs => {
      const kinds = ['offset', 'easing', 'composite', 'computedOffset'];
      document.querySelector('.wc-fact-wrap[data-fact="habit:completes"] input[role="switch"]').click();
      const live = document
        .getAnimations()
        .filter(a => a.constructor.name === 'Animation')
        .filter(a => a.effect.target && a.effect.target.closest && a.effect.target.closest('#wc-boxes'));
      const t = performance.now();
      while (performance.now() - t < busyMs);
      const seen = live.map(a => ({
        d: a.effect.getTiming().duration,
        line: a.effect.target.classList.contains('wc-line'),
        keys: Object.keys(a.effect.getKeyframes()[0]).filter(k => !kinds.includes(k)),
      }));
      const lasted = await Promise.all(
        live.map(async a => {
          await a.ready;
          const from = a.startTime;
          await a.finished;
          return document.timeline.currentTime - from;
        }),
      );
      return { seen, lasted };
    }, busy);
  /* Completes Work taken out and everything let settle, so the next press puts it back and the sentences move. */
  const takeOut = async page => {
    await open(page);
    await flip(page, 'completes');
    await expect.poll(() => placed(page).then(a => a.map(x => x[0]))).toEqual(['ready', 'others']);
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => 0))));
  };
  const slid = r =>
    r.seen.map((a, i) => ({ ...a, ms: r.lasted[i] })).filter(a => a.line && a.keys.includes('transform'));

  for (const [busy, rate] of [
    [0, 1],
    [450, 1],
    [0, 6],
  ]) {
    test(`a sentence that moves glides about 200 ms, nothing fades in (page busy ${busy} ms after it moves, CPU x${rate})`, async ({
      page,
    }) => {
      await takeOut(page);
      await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
      const r = await press(page, busy);
      const moved = slid(r);
      expect(moved.length).toBeGreaterThan(0);
      // The glide is 200 ms of animation time from when it is first drawn, however late that draw is.
      for (const a of moved) {
        expect(a.d).toBe(200);
        expect(a.ms).toBeGreaterThanOrEqual(190);
      }
      expect(r.seen.some(a => a.keys.includes('opacity'))).toBe(false);
      expect((await placed(page)).map(a => a[0])).toEqual(['completes', 'ready', 'others']);
    });
  }

  test('Reduce Motion: the sentence moves with no glide and fades up in its place', async ({ page }) => {
    await takeOut(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const r = await press(page);
    // Something fades (150 ms) and nothing but opacity animates: no transform, no top.
    expect(r.seen.length).toBeGreaterThan(0);
    for (const a of r.seen) {
      expect(a.keys).toEqual(['opacity']);
      expect(a.d).toBe(150);
    }
    expect((await placed(page)).map(a => a[0])).toEqual(['completes', 'ready', 'others']);
  });

  test('with the CPU slowed five times the sentence still lands under the right habit', async ({ page }) => {
    await open(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 5 });
    await flip(page, 'completes');
    await expect.poll(() => placed(page).then(a => a.map(x => x[0]))).toEqual(['ready', 'others']);
    await flip(page, 'devices');
    await expect(sw(page, 'devices')).toBeChecked();
    expect((await placed(page)).map(a => a[0])).toContain('devices');
    // Nothing is still moving.
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});
