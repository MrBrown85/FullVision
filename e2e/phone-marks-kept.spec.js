// What the phone's grading screen keeps, and what it takes back: each is looked for again after the app is opened afresh.
// Demo Mode's Science 8. A group's marks are in e2e-saves/phone-grades.spec.js.
import { expect, test } from '@playwright/test';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

const SKILLS = 'Mid-Year Lab Skills Check';
const LAB = 'Cell Microscope Lab';
const CECE = 'st1';
const card = page => page.locator(`.m-swiper-card[data-sid="${CECE}"]`);
const bar = page => page.locator('#m-grade-return');
const undo = page => page.locator('#m-toast').getByRole('button', { name: 'Undo' });
const button = (within, name) => within.getByRole('button', { name, exact: true });
/** The first row's level buttons, and the one that is on. */
const levels = page => card(page).locator('.m-score-group, .m-crit-group').first().locator('.m-score-btn');
const given = page => card(page).locator('.m-score-group, .m-crit-group').first().locator('.m-score-active');

/** Opens the app, on Cece's card for a piece of work. */
async function openCard(page, title) {
  await page.goto('/teacher-mobile/');
  await appBooted(page);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row', { hasText: title }).click();
  await expect(page.locator('#m-screen-grade-swiper')).not.toHaveClass(/m-push-enter-active|m-screen-hidden/);
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row', { hasText: 'Cece Adeyemi' }).click();
  await expect(card(page)).toBeInViewport({ ratio: 0.9 });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
});

for (const [value, status] of [
  ['NS', 'Missing'],
  ['EXC', 'Excused'],
  ['LATE', 'Late'],
])
  test(`${status} is kept once set, and gone once undone or taken off`, async ({ page }) => {
    const chip = card(page).getByRole('button', { name: `Take Off ${status}`, exact: true });
    const mark = async () => {
      await page.locator('[data-action="m-grade-more"]').click();
      await page.locator(`#m-sheet-container [data-action="m-grade-status"][data-val="${value}"]`).click();
    };
    await openCard(page, SKILLS);
    await mark();
    await expect(chip).toBeVisible();
    await undo(page).click();
    await expect(chip).toHaveCount(0);
    await openCard(page, SKILLS);
    await expect(chip).toHaveCount(0);
    await mark();
    await openCard(page, SKILLS);
    await chip.click();
    await expect(chip).toHaveCount(0);
    await openCard(page, SKILLS);
    await expect(chip).toHaveCount(0);
  });

test('Complete turns to Incomplete and back to no mark at all, and each is kept', async ({ page }) => {
  const on = card(page).locator('.m-cmp-active');
  const tap = mark => card(page).locator(`.m-cmp-btn[data-mark="${mark}"]`).click();
  await openCard(page, 'Periodic Table Scavenger Hunt');
  await expect(on).toHaveAttribute('data-mark', 'complete');
  await tap('incomplete');
  await openCard(page, 'Periodic Table Scavenger Hunt');
  await expect(on).toHaveAttribute('data-mark', 'incomplete');
  await tap('incomplete');
  await openCard(page, 'Periodic Table Scavenger Hunt');
  await expect(card(page).locator('.m-cmp-btn')).toHaveCount(2);
  await expect(on).toHaveCount(0);
});

for (const [on, title] of [
  ['competencies', SKILLS],
  ['a rubric', LAB],
])
  test(`a level tapped again is cleared, and stays cleared, on ${on}`, async ({ page }) => {
    await openCard(page, title);
    await expect(given(page)).toHaveCount(1);
    await given(page).click();
    await expect(given(page)).toHaveCount(0);
    await openCard(page, title);
    await expect(levels(page)).toHaveCount(4);
    await expect(given(page)).toHaveCount(0);
  });

test('Undo of a Return within its seven seconds leaves the grade a Draft', async ({ page }) => {
  test.slow();
  await openCard(page, SKILLS);
  await levels(page).and(page.locator('[data-score="4"]')).click(); // it was returned with another
  const give = button(bar(page), 'Return and Next');
  await give.click();
  await undo(page).click();
  await page.waitForTimeout(7500); // past the time it would have gone
  await openCard(page, SKILLS);
  await expect(given(page)).toHaveAttribute('data-score', '4');
  await expect(give).toBeEnabled();
  // Not undone, it is returned.
  await give.click();
  await page.waitForTimeout(7500);
  await openCard(page, SKILLS);
  await expect(bar(page)).toContainText('Returned');
  await expect(give).toHaveCount(0);
});

test('Take Back of a Return for Revision gives back the grade as it was', async ({ page }) => {
  await openCard(page, LAB);
  const before = await given(page).getAttribute('data-score');
  await button(bar(page), 'For Revision').click();
  await page.locator('#m-sheet-container .m-revision-fix').fill('Label the diagram.');
  await page.locator('#m-sheet-container .m-revision-send').click();
  await expect(bar(page)).toContainText('Returned for Revision');
  await openCard(page, LAB);
  await expect(bar(page)).toContainText('Returned for Revision');
  await button(bar(page), 'Take Back').click();
  await expect(bar(page)).not.toContainText('Returned for Revision');
  await openCard(page, LAB);
  await expect(bar(page)).not.toContainText('Returned for Revision');
  await expect(button(bar(page), 'For Revision')).toBeVisible();
  await expect(given(page)).toHaveAttribute('data-score', before);
});
