/**
 * Grading a recording in the desktop grader (audio submissions, A5; boards 44, 34, 53, 54 and the redlines
 * 17). Demo Mode, Science 8, on Priya's sample recording of Plate Tectonics Presentation (two short parts,
 * shared/seed-recordings.ts), behind the build flag `recordings`.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

const PIECE = 'sci8a5';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
});

async function openDemo(page, { flag = true } = {}) {
  await page.addInitScript(on => {
    try {
      localStorage.setItem('fv-build-recordings', on ? '1' : '0');
    } catch (e) {
      /* storage blocked */
    }
  }, flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof RecordingData !== 'undefined' &&
      !!getActiveCourse() &&
      RecordingData.of(getActiveCourse(), 'sci8a5', 'st9'),
  );
}

async function openGrader(page, sid = 'st9') {
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + PIECE + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

const now = dialog => dialog.locator('[data-gra-now]');
const asMs = t => t.split(':').reduce((n, x) => n * 60 + Number(x), 0) * 1000;
const clock = async dialog => asMs((await now(dialog).textContent()) || '0:00');
const comments = page => page.evaluate(p => RecordingData.comments(getActiveCourse(), p.aid, 'st9'), { aid: PIECE });
const crit = (dialog, name) => dialog.locator('.grdt-crit', { hasText: name });

test('with the flag off the grader is as it was', async ({ page }) => {
  await openDemo(page, { flag: false });
  const dialog = await openGrader(page);
  await expect(dialog.locator('.gra')).toHaveCount(0);
  await expect(dialog.locator('[data-gra]')).toHaveCount(0);
  await expect(dialog.locator('.gra-moment')).toHaveCount(0);
});

test('the card, the strip, the waveform and the bar (boards 44 and 34)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openDemo(page);
  const dialog = await openGrader(page);
  await expect(dialog.locator('.gra-card')).toBeVisible();
  // Each part as wide as its share of the time.
  const parts = dialog.locator('.gra-part');
  await expect(parts).toHaveCount(2);
  const w = await parts.evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
  expect(w[0] / (w[0] + w[1])).toBeCloseTo(11753 / (11753 + 10475), 1);
  await expect(parts.nth(0)).toContainText('What Plates Are');
  await expect(dialog.locator('.aw-pin')).toHaveCount(2);
  await expect(dialog.locator('.aw-boundary')).toHaveCount(1);
  await expect(dialog.locator('[data-gra-total]')).toHaveText('0:22');
  await expect(dialog.locator('.grader-toolbar .grader-work-what')).toContainText('Handed In');
  // The card is at most 760 wide and centred in the pane.
  const box = await dialog.locator('.gra').boundingBox();
  expect(box.width).toBeLessThanOrEqual(760);
  // The bar's controls are 32 high like the grader's other bars.
  const heights = await dialog
    .locator('.grader-work-bar')
    .evaluate(bar => [
      ...new Set(
        [...bar.querySelectorAll('button:not(.seg-btn), .seg')].map(el =>
          Math.round(el.getBoundingClientRect().height),
        ),
      ),
    ]);
  expect(heights).toEqual([32]);
  await shot(page, '44-grader-recording');
  expect(errors).toEqual([]);
});

test('play, seek, speed, skip silence and voice boost', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  await expect.poll(() => clock(dialog), { timeout: 8000 }).toBeGreaterThanOrEqual(1000);
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Play');
  // Part 2 starts where the first ends.
  await dialog.locator('.gra-part').nth(1).click();
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(11000);
  await expect(dialog.locator('.gra-part').nth(1)).toHaveClass(/is-playing/);
  await dialog.locator('[data-gra="back"]').click();
  await expect.poll(() => clock(dialog)).toBeLessThan(11000);
  // A click on the waveform seeks.
  const wave = await dialog.locator('[data-aw]').boundingBox();
  await page.mouse.click(wave.x + wave.width * 0.9, wave.y + wave.height / 2);
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(19000);
  await dialog.locator('[data-gra="rate"][data-rate="1.5"]').click();
  await expect(dialog.locator('[data-gra="rate"][data-rate="1.5"]')).toHaveAttribute('aria-pressed', 'true');
  await dialog.locator('[data-gra="skip"]').click();
  await expect(dialog.locator('[data-gra="skip"]')).toHaveAttribute('aria-checked', 'true');
  await dialog.locator('[data-gra="boost"]').click();
  await expect(dialog.locator('[data-gra="boost"]')).toHaveAttribute('aria-checked', 'true');
  // Kept on this device.
  await page.reload();
  const again = await openGrader(page);
  await expect(again.locator('[data-gra="rate"][data-rate="1.5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(again.locator('[data-gra="skip"]')).toHaveAttribute('aria-checked', 'true');
});

test('a comment at a moment with a criterion, and a jump from its pin', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  // A part plays from its start; the comment is at the moment it has reached.
  await dialog.locator('.gra-part').nth(1).click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  await dialog.locator('[data-gra="play"]').click();
  await page.locator('#grader-overlay').press('c');
  const picker = dialog.locator('[data-gra-picker]');
  await expect(picker).toBeVisible();
  await expect(picker).toContainText('Tag a Criterion');
  await expect(picker.locator('.gra-pick-none')).toHaveText('No Criterion');
  // The last criterion used is lit: the sample's latest tagged comment is Critical Analysis.
  await expect(picker.locator('.is-last')).toHaveText('Critical Analysis');
  await shot(page, '14-criterion-picker');
  await picker.getByRole('menuitem', { name: 'Research Quality' }).click();
  const field = dialog.locator('.gra-row textarea:focus');
  await expect(field).toBeVisible();
  await page.keyboard.type('Cite where this came from.');
  await expect.poll(async () => (await comments(page)).find(c => c.text === 'Cite where this came from.')).toBeTruthy();
  const saved = (await comments(page)).find(c => c.text === 'Cite where this came from.');
  expect(saved.crit).toBeTruthy();
  expect(saved.at).toBeGreaterThanOrEqual(11000);
  await expect(dialog.locator('.aw-pin')).toHaveCount(3);
  // The criterion's card shows where it was said.
  await expect(crit(dialog, 'Research Quality').locator('.gra-moment')).toBeVisible();
  // A pin plays from its moment.
  await dialog.locator('[data-gra="seek"]').first().click();
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(5000);
  await expect.poll(() => clock(dialog)).toBeLessThan(11000);
  // Edit and delete.
  await dialog.locator('.gra-row textarea').first().fill('Slow down here.');
  await expect.poll(async () => (await comments(page)).some(c => c.text === 'Slow down here.')).toBe(true);
  await dialog.locator('[data-gra="delete"]').last().click();
  await expect.poll(async () => (await comments(page)).length).toBe(2);
});

test('pointing at a pin plays a few seconds and goes back', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  await expect.poll(() => clock(dialog)).toBe(0);
  await dialog.locator('.aw-pin').nth(1).hover();
  // The second sample comment is at 0:15; the preview starts a little before it.
  await expect.poll(() => clock(dialog), { timeout: 6000 }).toBeGreaterThanOrEqual(13000);
  await expect.poll(() => clock(dialog), { timeout: 12000 }).toBe(0);
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Play');
});

test('a level chosen while it plays marks that moment, and its chip jumps back', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  await dialog.locator('.gra-part').nth(1).click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  const card = crit(dialog, 'Research Quality');
  await expect(card.locator('.gra-moment')).toHaveCount(0);
  await card.locator('[data-action="graderLevel"][data-level="3"]').click();
  await expect(card.locator('.gra-moment')).toBeVisible();
  await expect.poll(async () => (await comments(page)).some(c => String(c.id).startsWith('mk-'))).toBe(true);
  const mark = (await comments(page)).find(c => String(c.id).startsWith('mk-'));
  expect(mark.at).toBeGreaterThanOrEqual(11000);
  // Words typed into it are all kept.
  await dialog.locator('[data-gra-text="' + mark.id + '"]').pressSequentially('Good sources.');
  await expect.poll(async () => (await comments(page)).find(c => c.at === mark.at).text).toBe('Good sources.');
  await dialog.locator('[data-gra="play"]').click();
  await dialog.locator('.gra-part').nth(0).click();
  await card.locator('.gra-moment').click();
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(11000);
  await shot(page, '44-moment-on-rubric');
});

test('the keys, and none of the grader’s own taken', async ({ page }) => {
  test.setTimeout(120_000);
  await openDemo(page);
  const dialog = await openGrader(page);
  // FV_CPU=4: as on GitHub's runners, where this failed (issue 2123) until the playhead stopped stepping back.
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
  const overlay = page.locator('#grader-overlay');
  await overlay.press('Space');
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  await overlay.press('Space');
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Play');
  await overlay.press(']');
  await expect(dialog.locator('[data-gra="rate"][data-rate="1.5"]')).toHaveAttribute('aria-pressed', 'true');
  await overlay.press('[');
  await expect(dialog.locator('[data-gra="rate"][data-rate="1"]')).toHaveAttribute('aria-pressed', 'true');
  await overlay.press('Shift+2');
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(11000);
  await overlay.press('.');
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(21000);
  await overlay.press(',');
  await expect.poll(() => clock(dialog)).toBeLessThan(21000);
  // L: from here, to here, off.
  await overlay.press('l');
  const from = await clock(dialog);
  await overlay.press('.');
  await expect.poll(() => clock(dialog)).toBeGreaterThan(from + 5000);
  await overlay.press('l');
  await expect(dialog.locator('.aw-loop')).toBeVisible();
  await expect(dialog.locator('[data-gra="loop-off"]')).toBeVisible();
  await overlay.press('l');
  await expect(dialog.locator('.aw-loop')).toBeHidden();
  // ? lists them, behind the button.
  await dialog.locator('[data-gra="keys"]').click();
  const keys = dialog.locator('.gra-keys');
  await expect(keys).toContainText('Play / Pause');
  await expect(keys).toContainText('Jump to Part');
  await shot(page, '34-keys');
  await overlay.press('Escape');
  await expect(keys).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await overlay.press('?');
  await expect(keys).toBeVisible();
  await dialog.locator('[data-gra="keys"]').click();
  await expect(keys).toHaveCount(0);
  // The grader's keys stay the grader's: ← → change student, 1–4 pick a level on a card.
  const name = await dialog.locator('.grader-student').textContent();
  await overlay.press('ArrowRight');
  await expect(dialog.locator('.grader-student')).not.toHaveText(name);
  await overlay.press('ArrowLeft');
  await expect(dialog.locator('.grader-student')).toHaveText(name);
  await expect(dialog.locator('.gra-card')).toBeVisible();
  // In a field the keys are the field's.
  await overlay.press('c');
  await dialog.locator('[data-gra-picker] .gra-pick-none').click();
  await page.keyboard.type('c l [');
  await expect(dialog.locator('.gra-row textarea:focus')).toHaveValue('c l [');
  await expect(dialog.locator('[data-gra-picker]')).toBeHidden();
});

test('where the teacher stopped is kept per submission', async ({ page }) => {
  await openDemo(page);
  let dialog = await openGrader(page);
  await dialog.locator('.gra-part').nth(1).click();
  // Choosing a part plays it: let it run a second in, then pause.
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(12000);
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Play');
  const stopped = await clock(dialog);
  await dialog.locator('[data-grader="close"]').click();
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  dialog = await openGrader(page);
  await expect(dialog.locator('[data-gra-resumed]')).toBeVisible();
  await expect(dialog.locator('[data-gra-resumed]')).toHaveText(/^Resumed at 0:1\d$/);
  expect(Math.abs((await clock(dialog)) - stopped)).toBeLessThan(1500);
});

test('a part added after grading began gets a banner with Play Part 2', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => {
    const cid = getActiveCourse();
    const rec = RecordingData.of(cid, 'sci8a5', 'st9');
    localStorage.setItem('fv-rec-seen-' + [cid, 'sci8a5', 'st9'].join('|'), JSON.stringify([rec.parts[0].id]));
  });
  const dialog = await openGrader(page);
  const banner = dialog.locator('.gra-banner');
  await expect(banner).toContainText('Part 2 was added after you started grading.');
  await shot(page, '5-banner');
  await banner.getByRole('button', { name: 'Play Part 2' }).click();
  await expect(banner).toHaveCount(0);
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(11000);
});

test('when it ends the focus goes to the first criterion without a level', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page);
  // Clear the first criterion's level (the chosen one again clears it).
  const first = dialog.locator('.grdt-crit').first();
  await first.locator('.grdl-level.is-on').click();
  await expect(first.locator('.is-on')).toHaveCount(0);
  await page.evaluate(() => GraderAudio.state().player.seek(GraderAudio.state().total - 700));
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Play', { timeout: 25000 });
  await expect(dialog.locator('.grdt-crit').first()).toBeFocused();
});

test('a recording sent again: the two times, what changed, and where earlier comments fall (board 54)', async ({
  page,
}) => {
  await openDemo(page);
  // Two versions of Priya's work: Part 1 was there the first time, Part 2 was redone after it.
  await page.evaluate(() => {
    window.getSubmissionVersions = () => [
      { version: 1, sent_at: '2026-12-03T22:02:00.000Z' },
      { version: 2, sent_at: '2026-12-09T22:02:00.000Z' },
    ];
    // The data gives the first time's parts: Part 2 there was another take, a little longer.
    const of = RecordingData.of;
    RecordingData.of = (c, a, s) => {
      const r = of(c, a, s);
      if (r && s === 'st9')
        r.first = { parts: [r.parts[0], { ...r.parts[1], id: 'old-take-2', ms: 12000, keep: [[0, 12000]] }] };
      return r;
    };
    window.Router.navigate('/gradebook');
  });
  await page.waitForSelector('#dock-mount nav');
  const cell = page.locator('.gb-scores-cell[data-sid="st9"][data-aid="' + PIECE + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.gra-versions')).toBeVisible();
  await expect(dialog.locator('[data-gra="version"][data-version="now"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('[data-gra="version"]').first()).toContainText('First Time');
  const parts = dialog.locator('.gra-part');
  await expect(parts.nth(0)).toHaveClass(/is-same/);
  await expect(parts.nth(1)).toHaveClass(/is-redone/);
  await expect(parts.nth(1)).toContainText('Redone');
  await expect(dialog.locator('.gra-changed-btn')).toContainText('Play What Changed · 0:10');
  // The earlier comments, and where each now falls.
  await expect(dialog.locator('.gra-h').first()).toContainText('Your Comments From');
  await expect(dialog.locator('.gra-state').first()).toHaveText('In Part 1, Same');
  await expect(dialog.locator('.gra-state').nth(1)).toHaveText('In Part 2, Redone');
  await expect(dialog.locator('.gra-outlined')).toHaveCount(0); // no earlier levels kept in this sample
  await shot(page, '54-sent-again');
  await dialog.locator('.gra-changed-btn').click();
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(11000);
  // First Time: the first recording as it was, read-only, with no Comment button.
  await dialog.locator('[data-gra="version"][data-version="first"]').click();
  await expect(dialog.locator('.gra-part')).toHaveCount(2);
  await expect(dialog.locator('.gra-part.is-redone')).toHaveCount(0);
  await expect(dialog.locator('[data-gra-comment-label]')).toBeHidden();
  await expect(dialog.locator('.gra-row textarea').first()).toHaveAttribute('readonly', '');
  await shot(page, '54-first-time');
  await dialog.locator('[data-gra="version"][data-version="now"]').click();
  await expect(dialog.locator('.gra-part')).toHaveCount(2);
});

test('a link: Open in a New Tab, comments at a typed time, and Ask for the File', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page, 'st4');
  await expect(dialog.locator('.gra-link')).toBeVisible();
  const open = dialog.locator('.gra-open');
  await expect(open).toHaveText(/Open in a New Tab/);
  await expect(open).toHaveAttribute('href', 'https://example.org/liam-plate-model');
  await expect(open).toHaveAttribute('target', '_blank');
  await expect(dialog.locator('.grader-work-bar')).toBeHidden();
  await dialog.locator('[data-gra-at]').fill('2:75');
  await dialog.locator('[data-gra-link="add"]').click();
  await expect(dialog.locator('[data-gra-bad]')).toBeVisible();
  await dialog.locator('[data-gra-at]').fill('0:48');
  await dialog.locator('[data-gra-crit]').selectOption({ index: 1 });
  await dialog.locator('[data-gra-add-text]').fill('The model shows the plates well.');
  await dialog.locator('[data-gra-link="add"]').click();
  await expect(dialog.locator('.gra-row')).toHaveCount(1);
  await expect(dialog.locator('.gra-pin')).toHaveText('0:48');
  await expect
    .poll(() => page.evaluate(() => RecordingData.comments(getActiveCourse(), 'sci8a5', 'st4').length))
    .toBe(1);
  await expect(dialog.locator('.gra-ask')).toContainText('Want the Recording Here?');
  await shot(page, '53-link');
  await dialog.locator('[data-gra-link="ask"]').click();
  const fix = page.locator('#grader-overlay .grader-sheet-fix');
  if (await fix.count()) await expect(fix).toHaveValue(/audio file/);
});

for (const [width, height] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const font of FONTS) {
    test(`it fits at ${width} x ${height} (${font} font)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openDemo(page);
      const dialog = await openGrader(page);
      await useFont(page, font);
      await expect(dialog.locator('.gra-card')).toBeVisible();
      const fit = await dialog.evaluate(d => {
        const pane = d.querySelector('.grader-work');
        const p = pane.getBoundingClientRect();
        const inside = el => {
          const r = el.getBoundingClientRect();
          return r.left >= p.left - 1 && r.right <= p.right + 1;
        };
        const bar = d.querySelector('.grader-work-bar');
        const card = d.querySelector('.gra-card');
        const wide = [...d.querySelectorAll('.gra-card *')].filter(
          el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible',
        );
        return {
          bar: inside(bar),
          card: inside(card),
          barClip: bar.scrollWidth <= bar.clientWidth + 1,
          wide: wide.map(e => e.className),
        };
      });
      expect(fit).toEqual({ bar: true, card: true, barClip: true, wide: [] });
      // The transport and the comment button are in view without scrolling the pane's card sideways.
      await expect(dialog.locator('[data-gra="comment"]')).toBeVisible();
      await shot(page, `grader-${width}x${height}-${font}`);
    });
  }
}

test('the timing parts hold with the CPU slowed 4×', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await openDemo(page);
  const dialog = await openGrader(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await dialog.locator('[data-gra="play"]').click();
  await expect.poll(() => clock(dialog), { timeout: 12000 }).toBeGreaterThanOrEqual(1000);
  await dialog.locator('.gra-part').nth(1).click();
  await expect.poll(() => clock(dialog), { timeout: 12000 }).toBeGreaterThanOrEqual(11000);
  const card = crit(dialog, 'Research Quality');
  await card.locator('[data-action="graderLevel"][data-level="2"]').click();
  await expect(card.locator('.gra-moment')).toBeVisible({ timeout: 8000 });
  await dialog.locator('[data-gra="play"]').click();
  await page.locator('#grader-overlay').press('c');
  await expect(dialog.locator('[data-gra-picker]')).toBeVisible();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
