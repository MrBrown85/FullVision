// Opening the rebuilt Grader (features/grader/) from the Gradebook, going from student to student, and closing it.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  HANNAH,
  NOOR,
  RUBRIC,
  card,
  cell,
  grader,
  grid,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
} from './new-grader.js';

const left = page => grader(page).getByRole('button', { name: 'Previous Student' });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await openGradebook(page);
});

test('a click opens it and changes nothing; Done comes back to the cell of the student it ended on (A1, A9, A16, E10)', async ({
  page,
}) => {
  const before = await saved(page, NOOR, RUBRIC);
  await openGrader(page, NOOR, RUBRIC);
  expect(await saved(page, NOOR, RUBRIC)).toEqual(before);
  await expect(grader(page)).toHaveAccessibleName(RUBRIC);
  await grader(page).getByRole('button', { name: 'Next Student' }).click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(await cell(page, HANNAH, RUBRIC)).toHaveAttribute('aria-selected', 'true');
  await expect(grid(page)).toBeFocused();
});

test('Return and Space open it on the chosen cell, and Escape comes back to it (A2, A13, K2)', async ({ page }) => {
  await (await cell(page, NOOR, RUBRIC)).click();
  await page.keyboard.press('Escape');
  for (const key of ['Enter', 'Space']) {
    await expect(grid(page)).toBeFocused();
    await page.keyboard.press(key);
    await expect(nameShown(page)).toHaveText(NOOR);
    await page.keyboard.press('Escape');
    await expect(grader(page)).toHaveCount(0);
  }
  await expect(await cell(page, NOOR, RUBRIC)).toHaveAttribute('aria-selected', 'true');
});

test('a level is saved for the student it was picked on, and steps go in the order on screen (A11, A12, C14)', async ({
  page,
}) => {
  await openGrader(page, CECE, RUBRIC);
  await expect(left(page)).toHaveAttribute('aria-disabled', 'true');
  await level(page, 'Variable Identification', 'Emerging').click();
  await page.keyboard.press('ArrowRight');
  await expect(nameShown(page)).toHaveText(NOOR);
  // The same criterion keeps the keyboard.
  await expect(card(page, 'Variable Identification').locator(':focus')).toHaveCount(1);
  await page.keyboard.press('2');
  await expect(level(page, 'Variable Identification', 'Developing')).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page, CECE, RUBRIC)).scores).toEqual([1, 3, 3]);
  expect((await saved(page, NOOR, RUBRIC)).scores).toEqual([2, 4, 4]);
});

test('Back closes it and stays on the Gradebook, and so does a press beside it (A13)', async ({ page }) => {
  await openGrader(page, NOOR, RUBRIC);
  await page.goBack();
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeVisible();
  expect(page.url()).toBe(NEW_APP + '/gradebook');
  await openGrader(page, NOOR, RUBRIC);
  await page.mouse.click(10, 700);
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeVisible();
});
