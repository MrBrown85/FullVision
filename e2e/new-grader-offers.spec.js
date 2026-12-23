// What a comment box offers in the rebuilt Grader, in Demo Mode. What counts is what was saved, and for whom.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { HANNAH, NOOR, RUBRIC, card, level, nameShown, openGrader, openGradebook, step } from './new-grader.js';

const ROW = 'Variable Identification';
const box = page => card(page, ROW).getByRole('textbox', { name: `Comment on ${ROW}` });
const openBox = page =>
  card(page, ROW)
    .getByRole('button', { name: `Comment on ${ROW}` })
    .click();
const sameAs = page => card(page, ROW).getByRole('group', { name: 'Same As' });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await openGradebook(page);
});

test('an empty comment offers one given to another student, with the name changed, and a press saves it (N13 N19 in part)', async ({
  page,
}) => {
  await openGrader(page, NOOR, RUBRIC);
  await openBox(page);
  await expect(sameAs(page)).toHaveCount(0);
  await page.keyboard.type('Noor, name every variable.');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(HANNAH);

  await openBox(page);
  await page.keyboard.type(' ');
  const offer = sameAs(page).getByRole('button', { name: 'Noor: Hannah, name every variable.' });
  await expect(offer).toBeVisible();
  await page.keyboard.type('Mine');
  await expect(sameAs(page)).toHaveCount(0);
  await box(page).fill('');
  await offer.click();
  await expect(box(page)).toHaveValue('Hannah, name every variable.');
  await expect(sameAs(page)).toHaveCount(0);
  // Saved at once, and still in the box, at its end.
  await expect(box(page)).toBeFocused();
  await page.keyboard.type(' Then test one.');
  await level(page, ROW, 'Emerging').click();
  await step(page, 'Previous').click();
  await expect(card(page, ROW)).toContainText('Noor, name every variable.');
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await expect(card(page, ROW)).toContainText('Hannah, name every variable. Then test one.');
});

test('a long comment keeps to one line on a narrow window, whole on its tip (N13)', async ({ page }) => {
  const long = 'Name every variable you changed, and say which one you kept the same and why. '.repeat(3).trim();
  await openGrader(page, NOOR, RUBRIC);
  await openBox(page);
  await page.keyboard.type(long);
  await step(page, 'Next').click();
  await page.setViewportSize({ width: 700, height: 800 });
  await openBox(page);
  const offer = sameAs(page).getByRole('button');
  await expect(offer).toHaveAttribute('title', long);
  const [chip, around] = [await offer.boundingBox(), await card(page, ROW).boundingBox()];
  expect(chip.height).toBeLessThan(30);
  expect(chip.x + chip.width).toBeLessThanOrEqual(around.x + around.width - 16);
});
