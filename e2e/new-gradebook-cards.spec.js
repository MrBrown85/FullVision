// The card on a student's name in the rebuilt Gradebook (features/gradebook/), in Demo Mode. Each test names the lines of
// gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const grid = page => page.getByRole('grid');
const name = (page, who) => page.getByRole('rowheader').getByRole('link', { name: who });
const card = page => page.getByRole('tooltip');

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
});

for (const view of ['Scores', 'Competencies'])
  test(`resting on a name in ${view} opens the card beside its row (D4 D5)`, async ({ page }) => {
    await page.getByRole('tab', { name: view }).click();
    await name(page, 'Mateo Cruz').hover();
    await expect(card(page)).toContainText('Mateo Cruz');
    await expect(card(page).getByRole('img', { name: 'The grade over the year' })).toBeVisible();
    await expect(card(page).getByRole('img', { name: /% of the grade/ })).toBeVisible();
    const row = await page.getByRole('rowheader').filter({ hasText: 'Mateo Cruz' }).boundingBox();
    const box = await card(page).boundingBox();
    expect(box.y >= row.y + row.height || box.y + box.height <= row.y).toBe(true);
    await page.mouse.move(900, 20);
    await expect(card(page)).toBeHidden();
  });

test('the card lists new missing work, and a menu puts it away (D5)', async ({ page }) => {
  const who = 'Mateo Cruz';
  await name(page, who).click();
  await page.getByRole('menuitem', { name: 'Mark Missing' }).hover();
  await page.getByRole('menuitem', { name: /^All Blank Cells/ }).click();
  await page.mouse.move(900, 20);
  await name(page, who).hover();
  await expect(card(page)).toContainText('Missing Work');
  await name(page, who).click({ button: 'right' });
  await expect(page.getByRole('menu', { name: who })).toBeVisible();
  await expect(card(page)).toBeHidden();
});

test('the arrow keys open the card on a name at once, and Escape closes it (D4)', async ({ page }) => {
  await grid(page).focus();
  // The grid chooses its first cell a moment after the keyboard comes to it.
  await expect(grid(page)).toHaveAttribute('aria-activedescendant', 'score-0-0');
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toBeVisible();
  const first = await card(page).innerText();
  await page.keyboard.press('ArrowDown');
  await expect(card(page)).not.toHaveText(first);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(card(page)).toBeHidden();
});
