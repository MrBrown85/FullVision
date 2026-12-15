/**
 * The teacher sees how far a recording ran past the piece's Maximum Length (shared/recording-over.js): a recording
 * is never stopped at the limit on the student's page (Colin, Dec 2: "Yes, warn only"). Demo Mode, Science 8:
 * Plate Boundaries Explainer (sci8a22) has a 3-minute limit, Each Student; Amara sent 5:05 and Tyler 4:20, each on
 * their own. The group's Conscription Crisis (sci8a23) has 20 minutes In All and runs 18:20, so it says nothing more.
 * Plain words, never a warning colour; the grader, the Assignments page's player and the phone grader.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const SOLO = 'sci8a22';
const GROUP = 'sci8a23';
const AMARA = 'st13';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function open(page, { wide = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/(dashboard|teacher-mobile)/, { timeout: 20000 });
  await appBooted(page);
  await page.waitForFunction(() => !!window.RecordingData && RecordingData._has('sci8'));
  if (wide) await page.addStyleTag({ content: WIDE });
  return errors;
}

/** Nothing inside `loc` is cut off or runs past its box. */
async function noneClipped(loc) {
  const cut = await loc.evaluateAll(els =>
    els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className + ': ' + el.textContent),
  );
  expect(cut).toEqual([]);
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  for (const wide of [false, true]) {
    test(`the Assignments player and the grader say how far over${wide ? ', in a wide font' : ''}`, async ({
      page,
    }) => {
      const errors = await open(page, { wide });
      await page.goto('/assignments');
      if (wide) await page.addStyleTag({ content: WIDE });
      const card = page.locator('#ac-' + SOLO);
      await card.waitFor();
      await card.locator('.assess-title').click();
      await expect(card.locator('.aa-row')).toHaveCount(2);
      expect((await card.locator('.aa-time').allTextContents()).sort()).toEqual([
        '0:00 / 4:20 (1:20 over)',
        '0:00 / 5:05 (2:05 over)',
      ]);
      // Plain text: the same colour as before it said more.
      const colours = await card.locator('.aa-time').evaluateAll(els => els.map(e => getComputedStyle(e).color));
      const text = await page.evaluate(() => getComputedStyle(document.body).color);
      expect(new Set(colours)).toEqual(new Set([text]));
      await noneClipped(card.locator('.aa-meta, .aa-time'));

      // Moving along the recording keeps the words (the arrow key moves 5 seconds; no waiting on the sound).
      const amara = card.locator('.aa-row[data-sid="' + AMARA + '"]');
      await amara.locator('.aa-wave').focus();
      await page.keyboard.press('ArrowRight');
      await expect(amara.locator('.aa-time')).toHaveText('0:05 / 5:05 (2:05 over)');

      // The grader: the chip's line and the player's total.
      await card.locator('.assess-grade-work-btn.aa-grade').click();
      const dialog = page.locator('.grader-dialog');
      await expect(dialog).toBeVisible();
      const total = dialog.locator('[data-gra-total]');
      await expect(total).toHaveText(/^(5:05 \(2:05 over\)|4:20 \(1:20 over\))$/);
      const over = (await total.textContent()).replace(/^\S+ /, '');
      // The chip's line, for a recording sent with no other work.
      const chipLine = await page.evaluate(
        ([aid, sid]) =>
          GraderAudio.line(
            'sci8',
            getAssessments('sci8').find(a => a.id === aid),
            sid,
          ),
        [SOLO, AMARA],
      );
      expect(chipLine).toMatch(/^Recording · 5:05 \(2:05 over\) · 3 Parts · Handed In /);
      expect(over).toMatch(/^\(\d:\d\d over\)$/);
      const same = await dialog
        .locator('.gra-time')
        .evaluate(el => getComputedStyle(el.querySelector('[data-gra-total]')).color === getComputedStyle(el).color);
      expect(same).toBe(true);
      await noneClipped(dialog.locator('.gra-time, .grader-toolbar .grader-work-what'));
      // The transport row stays on one line.
      const rows = await dialog
        .locator('.gra-time')
        .evaluate(el => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
      expect(rows).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }

  test('a recording under its limit, and a piece with none, read as they did', async ({ page }) => {
    const errors = await open(page);
    const got = await page.evaluate(
      ([g, s]) => ({
        group: RecordingOver.length('sci8', g, RecordingData.of('sci8', g, 'st9')),
        priya: RecordingOver.length('sci8', 'sci8a5', RecordingData.of('sci8', 'sci8a5', 'st9')),
        amara: RecordingOver.length('sci8', s, RecordingData.of('sci8', s, 'st13')),
      }),
      [GROUP, SOLO],
    );
    expect(got).toEqual({ group: '18:20', priya: '0:22', amara: '5:05 (2:05 over)' });
    expect(errors).toEqual([]);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the phone grader says how far over under the waveform', async ({ page }) => {
    const errors = await open(page);
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await page.locator('#m-grade-list .m-tg-row[data-aid="' + SOLO + '"]').click();
    await expect(page.locator('#m-swiper')).toBeVisible();
    const idx = await page.evaluate(
      sid => [...document.querySelectorAll('#m-grade-progress .m-prog-seg')].findIndex(t => t.dataset.sid === sid),
      AMARA,
    );
    await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
    await page.locator('#m-sheet-container .m-roster-row[data-idx="' + idx + '"]').click();
    const card = page.locator('#m-swiper .m-swiper-card[data-sid="' + AMARA + '"]');
    const times = card.locator('.m-ra-times');
    await expect(times).toContainText('5:05 (2:05 over)', { timeout: 10000 });
    await noneClipped(card.locator('.m-ra-times, .m-ra-times span'));
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
    const line = await page.evaluate(
      sid => MGradePhotos.sentLine(getStudentSubmission('sci8', sid, 'sci8a22'), null, 'sci8'),
      AMARA,
    );
    expect(line).toMatch(/Recording · 5:05 \(2:05 over\)$/);
    expect(errors).toEqual([]);
  });
});
