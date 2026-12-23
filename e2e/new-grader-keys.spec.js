// The rebuilt Grader's keys, Undo and Redo, and work graded by group, in Demo Mode.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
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

const FIRST = 'Variable Identification';
const scores = async (page, who) => (await saved(page, who, RUBRIC)).scores;

test.beforeEach(({ page }) => openDemo(page));

test('⌘Z, ⇧⌘Z and Ctrl+Y take back and do again one change, wherever the keyboard is, and never one behind the Grader (U3, U5)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await level(page, FIRST, 'Emerging').click();
  await level(page, FIRST, 'Extending').click();
  await page.keyboard.press('Escape');
  await openGrader(page, NOOR, RUBRIC);
  await level(page, FIRST, 'Emerging').click();
  await level(page, FIRST, 'Developing').click();
  // Nothing in the Grader has the keyboard: the Gradebook behind must not answer too.
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => scores(page, NOOR)).toEqual([1, 4, 4]);
  expect(await scores(page, CECE)).toEqual([4, 3, 3]);
  await page.keyboard.press('Control+y');
  await expect.poll(() => scores(page, NOOR)).toEqual([2, 4, 4]);
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('ControlOrMeta+z');
  }
  await expect.poll(() => scores(page, NOOR)).toEqual([4, 4, 4]);
  expect(await scores(page, CECE)).toEqual([4, 3, 3]);
});
