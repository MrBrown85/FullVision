// The Overall Comment and the statuses in the rebuilt Grader, in Demo Mode. What counts is what was saved, and for whom.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  HANNAH,
  NOOR,
  RUBRIC,
  card,
  cell,
  comment,
  foot,
  grader,
  grid,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  status,
  step,
} from './new-grader.js';

const PLATES = 'Plate Boundaries Explainer';
const note = async (page, who, work = RUBRIC) => (await saved(page, who, work)).note;

test.beforeEach(({ page }) => openDemo(page));

test('a comment saves when typing stops and when left, for the student it was typed for (C11 N9 N10)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await comment(page).pressSequentially('Clear plan ');
  await expect.poll(() => note(page, CECE)).toBe('Clear plan');
  // Saved, and still being typed in: the space is there to go on from.
  await expect(comment(page)).toHaveValue('Clear plan ');
  await comment(page).pressSequentially('and data');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect(comment(page)).toHaveValue('');
  expect([await note(page, CECE), await note(page, NOOR)]).toEqual(['Clear plan and data', '']);
  // A key taken on to the next student types there, and Undo can't bring the last one's words with it.
  await comment(page).pressSequentially('Good');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await comment(page).inputValue()).not.toContain('Clear plan');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  expect(await note(page, CECE)).toBe('Clear plan and data');
});

test('Back, Done, a press beside it and a reload each save a comment half typed (A14 A16)', async ({ page }) => {
  await openGradebook(page);
  for (const [text, leave] of [
    ['By Back', () => page.goBack()],
    ['By Done', () => grader(page).getByRole('button', { name: 'Done' }).click()],
    ['By a press', () => page.mouse.click(10, 1400)],
  ]) {
    await openGrader(page, CECE, RUBRIC);
    await step(page, 'Next').click();
    await comment(page).fill(text);
    await leave();
    await expect(grader(page)).toHaveCount(0);
    expect([await note(page, CECE), await note(page, NOOR)]).toEqual(['', text]);
    await expect(await cell(page, NOOR, RUBRIC)).toHaveAttribute('aria-selected', 'true');
    await expect(grid(page)).toBeFocused();
  }
  await openGrader(page, HANNAH, RUBRIC);
  await comment(page).fill('By a reload');
  await page.reload();
  await expect.poll(() => note(page, HANNAH)).toBe('By a reload');
});

test('Escape keeps the words and leaves the box, and a second one closes the Grader (T10)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await comment(page).fill('Kept');
  await page.keyboard.press('Escape');
  await expect(comment(page)).not.toBeFocused();
  await expect(comment(page)).toHaveValue('Kept');
  expect(await note(page, CECE)).toBe('Kept');
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
});

test('a change that comes in while a comment is typed takes no word of it (U6)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await comment(page).pressSequentially('Half a');
  // Made in the page with the keyboard still in the box, as another device's is.
  await level(page, 'Variable Identification', 'Emerging').evaluate(button => button.click());
  await expect(foot(page)).toContainText('2.3');
  await expect(comment(page)).toBeFocused();
  await comment(page).pressSequentially(' thought');
  await page.keyboard.press('Escape');
  expect(await saved(page, CECE, RUBRIC)).toMatchObject({ scores: [1, 3, 3], note: 'Half a thought' });
});

test('the comment is one line at rest, grows to 72 px, then scrolls, and moves no card (N8 N11 N12)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await page.setViewportSize({ width: 1024, height: 768 });
  const height = async () => Math.round((await comment(page).boundingBox()).height);
  const top = async () => (await card(page, 'Procedure & Safety').boundingBox()).y;
  const [line, was] = [await height(), await top()];
  expect(line).toBeLessThanOrEqual(36);
  await comment(page).fill('One\nTwo');
  expect(await height()).toBe(line + 20);
  await comment(page).fill('A long comment about the plan. '.repeat(30));
  expect(await height()).toBe(72);
  expect(await top()).toBe(was);
  await step(page, 'Next').click();
  expect(await height()).toBe(line);
  await step(page, 'Previous').click();
  expect(await height()).toBe(72);
});

test('one status at a time, and Missing or Excused takes no level by key or click (M1 M4 M5 M6)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await status(page, 'Excused').click();
  await expect(foot(page)).toContainText('Excused · Proficient (3.0)');
  await level(page, 'Variable Identification', 'Emerging').click({ force: true });
  await expect(page.getByRole('alert')).toContainText('Take off Missing or Excused');
  await expect(card(page, 'Variable Identification').locator('../..')).toHaveCSS('opacity', '0.45');
  await card(page, 'Variable Identification').focus();
  await page.keyboard.press('1');
  expect(await saved(page, CECE, RUBRIC)).toMatchObject({ scores: [3, 3, 3], status: 'EXC' });
  await status(page, 'Late').click();
  await expect(status(page, 'Excused')).toHaveAttribute('aria-pressed', 'false');
  await level(page, 'Variable Identification', 'Emerging').click();
  expect(await saved(page, CECE, RUBRIC)).toMatchObject({ scores: [1, 3, 3], status: 'LATE' });
  // A double press would count once, so not at once.
  await page.waitForTimeout(400);
  await status(page, 'Late').click();
  expect((await saved(page, CECE, RUBRIC)).status).toBeNull();
  await page.keyboard.press('Escape');
  // Nothing on it at all: each criterion takes a 0.
  await openGrader(page, 'Mateo Cruz', PLATES);
  await status(page, 'Missing').click();
  const { scores, status: is } = await saved(page, 'Mateo Cruz', PLATES);
  expect(is).toBe('NS');
  expect(scores.length).toBeGreaterThan(0);
  expect(scores.every(each => each === 0)).toBe(true);
});
