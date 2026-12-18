/**
 * Points work on the phone: the score is a field. A tap selects the number,
 * typing replaces it, and Done or tapping away saves with the desktop points
 * box's rules. + and − stay. The card names every competency the assessment
 * assesses. Runs in Demo Mode on Mid-Year Comprehensive Exam (out of 80).
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

async function openExam(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  // The demo class seeds after the curriculum bank loads.
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-action="m-grade-seg"][data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: 'Mid-Year Comprehensive Exam' }).click();
  // The field's handlers are bound once the screen has slid in.
  await expect(page.locator('#m-swiper')).toBeVisible();
  await page.waitForTimeout(500);
  return page.locator('.m-swiper-card').first();
}

const stored = (page, sid) =>
  page.evaluate(sid => {
    const cid = getActiveCourse();
    const a = getAssessments(cid).find(x => x.title === 'Mid-Year Comprehensive Exam');
    return getPointsScore(cid, sid, a.id);
  }, sid);

test('typed points replace the score, a number that cannot be one is refused, and they reach the gradebook', async ({
  page,
}) => {
  const card = await openExam(page);
  const sid = await card.getAttribute('data-sid');
  await expect(card.locator('.m-score-tag-label')).toHaveText([
    'Sustained Inquiry',
    'Data Representation',
    'Informed Skepticism',
  ]);

  const field = card.locator('.m-pts-input');
  await expect(field).toHaveAttribute('inputmode', 'decimal');
  await expect(field).toHaveValue('65');

  // Tap, type: the typed number replaces 65. Done (Enter) saves.
  await field.tap();
  await page.keyboard.type('72');
  await page.keyboard.press('Enter');
  await expect(field).not.toBeFocused();
  await expect(field).toHaveValue('72');
  expect(await stored(page, sid)).toBe(72);

  // Above twice the maximum, or below 0, is a slip: the score stays and a message says why, as on the desktop.
  await field.tap();
  await page.keyboard.type('999');
  await card.locator('.m-overall-label').click();
  await expect(field).toHaveValue('72');
  await expect(card.locator('.m-pts-pct')).toHaveText('90%');
  await expect(page.locator('#m-toast')).toContainText(
    '999 was not saved. This is out of 80, and extra credit stops at 160.',
  );
  await field.tap();
  await page.keyboard.type('-5');
  await card.locator('.m-overall-label').click();
  await expect(field).toHaveValue('72');
  await expect(page.locator('#m-toast')).toContainText('-5 was not saved. A score can’t be below 0.');
  expect(await stored(page, sid)).toBe(72);

  // + and − stay.
  await field.tap();
  await page.keyboard.type('72');
  await page.keyboard.press('Enter');
  await card.locator('[data-action="m-grade-points-inc"]').click();
  await expect(field).toHaveValue('73');
  await card.locator('[data-action="m-grade-points-dec"]').click();
  await expect(field).toHaveValue('72');

  // The desktop gradebook shows the typed score.
  const desktop = await page.context().newPage();
  await desktop.setViewportSize({ width: 1400, height: 900 });
  await desktop.goto('/gradebook');
  await appBooted(desktop);
  const cell = await desktop.evaluate(async sid => {
    const cid = getActiveCourse();
    const a = getAssessments(cid).find(x => x.title === 'Mid-Year Comprehensive Exam');
    for (let i = 0; i < 50; i++) {
      const td = document.querySelector(`[data-sid="${sid}"][data-aid="${a.id}"]`);
      if (td) return td.innerText.trim();
      await new Promise(f => setTimeout(f, 100));
    }
    return null;
  }, sid);
  expect(cell).toBe('72');
});

test('+ and − step within the bonus limit, and the % shows beside the field', async ({ page }) => {
  const card = await openExam(page);
  const sid = await card.getAttribute('data-sid');
  const field = card.locator('.m-pts-input');
  const pct = card.locator('.m-pts-pct');
  await expect(pct).toHaveText('81%'); // 65 / 80

  // Typing updates the % as the desktop does; above the maximum it says bonus.
  await field.tap();
  await page.keyboard.type('95');
  await expect(pct).toHaveText('119%bonus');
  await page.keyboard.press('Enter');
  // "bonus" is in the same --text colour as the card's headings.
  await expect(pct.locator('.gb-pts-bonus')).toHaveCSS(
    'color',
    await card.locator('.m-overall-label').evaluate(el => getComputedStyle(el).color),
  );

  // − from a bonus score steps down by one, not to the maximum.
  await card.locator('[data-action="m-grade-points-dec"]').click();
  await expect(field).toHaveValue('94');
  expect(await stored(page, sid)).toBe(94);

  // + stops at twice the maximum, the typing limit.
  await field.tap();
  await page.keyboard.type('160');
  await page.keyboard.press('Enter');
  await card.locator('[data-action="m-grade-points-inc"]').click();
  await expect(field).toHaveValue('160');
  await expect(pct).toHaveText('200%bonus');

  // At or under the maximum there is no bonus line.
  await field.tap();
  await page.keyboard.type('72');
  await page.keyboard.press('Enter');
  await expect(pct).toHaveText('90%');
  await expect(pct.locator('.gb-pts-bonus')).toHaveCount(0);
});

// + and − used to read the maximum as a whole number: out of 12.5 the %
// came out of 12 and + stopped at 24, short of the typing limit of 25.
test('+ and − use a decimal maximum for the % and the bonus limit', async ({ page }) => {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    const cid = getActiveCourse();
    const list = getAssessments(cid).map(a =>
      a.title === 'Mid-Year Comprehensive Exam' ? { ...a, maxPoints: 12.5 } : a,
    );
    saveAssessments(cid, list);
  });
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-action="m-grade-seg"][data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: 'Mid-Year Comprehensive Exam' }).click();
  await expect(page.locator('#m-swiper')).toBeVisible();
  await page.waitForTimeout(500);
  const card = page.locator('.m-swiper-card').first();
  const sid = await card.getAttribute('data-sid');
  const field = card.locator('.m-pts-input');
  const pct = card.locator('.m-pts-pct');

  await field.tap();
  await page.keyboard.type('9');
  await page.keyboard.press('Enter');
  await card.locator('[data-action="m-grade-points-inc"]').click();
  await expect(field).toHaveValue('10');
  await expect(pct).toHaveText('80%');

  await field.tap();
  await page.keyboard.type('24.5');
  await page.keyboard.press('Enter');
  await card.locator('[data-action="m-grade-points-inc"]').click();
  await expect(field).toHaveValue('25');
  await expect(pct).toHaveText('200%bonus');
  expect(await stored(page, sid)).toBe(25);
});
