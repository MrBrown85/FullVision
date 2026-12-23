// The Score box and a reading benchmark's numbers in the rebuilt Grader, in Demo Mode. What counts is what was saved, and
// for whom. Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  BENCHMARK,
  CECE,
  HANNAH,
  NOOR,
  POINTS,
  RUBRIC,
  cell,
  comment,
  foot,
  grader,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  scoreBox,
  status,
  step,
  withBenchmark,
} from './new-grader.js';

test.beforeEach(({ page }) => openDemo(page));

const WHO = [CECE, NOOR, HANNAH];
const scores = page => Promise.all(WHO.map(async who => (await saved(page, who, POINTS)).scores[0] ?? null));
/** What is selected in the Score box, which is where the next key goes. */
const selected = page =>
  scoreBox(page).evaluate(
    box => box === document.activeElement && box.value.slice(box.selectionStart, box.selectionEnd),
  );

test('it opens with the score selected, and Return saves and goes to the next student’s (C11 C12 C14 L35 L37 L42 T3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  expect(await scores(page)).toEqual([8, 10, 8]);
  await expect.poll(() => selected(page)).toBe('8');
  await expect(grader(page)).toContainText('/ 10');
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect.poll(() => selected(page)).toBe('10');
  expect(await scores(page)).toEqual([5, 10, 8]);
  // Stepping saves what was typed for the student it was typed for, by mouse too.
  await page.keyboard.type('6,55');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await expect(scoreBox(page)).toHaveValue('8');
  expect(await scores(page)).toEqual([5, 6.55, 8]);
  await page.keyboard.press('ArrowLeft');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect(foot(page)).toContainText('6.55 of 10');
  // Blank clears it, and 0 is a score.
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(HANNAH);
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await expect(comment(page)).toBeFocused();
  await expect(grader(page)).toContainText('0%');
  expect(await scores(page)).toEqual([5, null, 0]);
});

test('a slip saves nothing, extra credit stops at twice the total, and the words name the student (L39 L40 L41 T2 T4)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect(page.getByRole('alert')).toContainText('Cece: 45 was not saved');
  await page.keyboard.type('abc');
  // Typed in, the arrows move the cursor.
  await page.keyboard.press('ArrowLeft');
  await expect(nameShown(page)).toHaveText(NOOR);
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(HANNAH);
  expect(await scores(page)).toEqual([8, 10, 8]);
  await page.keyboard.type('3');
  await page.keyboard.press('Escape');
  await expect(scoreBox(page)).toHaveValue('8');
  expect(await scores(page)).toEqual([8, 10, 8]);
  await scoreBox(page).fill('20');
  await scoreBox(page).press('Tab');
  await expect(foot(page)).toContainText('20 of 10');
  expect(await scores(page)).toEqual([8, 10, 20]);
});

test('a score refused as the Grader closes is still said, over the Gradebook (A14 L39)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Cece: 45 was not saved');
  expect(await scores(page)).toEqual([8, 10, 8]);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('4');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(await cell(page, CECE, POINTS)).toHaveText('4');
  expect(await scores(page)).toEqual([4, 10, 8]);
});

test('a message is said once, whether the Grader is open or not, and the Gradebook’s next one takes its place (L39 U3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await step(page, 'Next').click();
  const message = page.getByRole('alert');
  await expect(message).toContainText('45 was not saved');
  await step(page, 'Previous').click();
  const first = await message.elementHandle();
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  // The same one: not read again, and its time not started again.
  expect(await message.evaluate((now, was) => now === was, first)).toBe(true);
  await (await cell(page, CECE, POINTS)).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Clear Score' }).click();
  await expect(message).toHaveText(/Score cleared for/);
});

test('a click on Late straight after typing saves both, and Missing off gives the box back (M2 M3 M4 M7 M8)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('7');
  await status(page, 'Late').click();
  await expect(status(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: 'LATE' });
  await expect(scoreBox(page)).toBeEnabled();
  await status(page, 'Missing').click();
  await expect(scoreBox(page)).toBeDisabled();
  await expect(foot(page)).toContainText('Missing · 7 of 10');
  await expect(comment(page)).toBeEditable();
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: 'NS' });
  // A double press would count once, so not at once.
  await page.waitForTimeout(400);
  await status(page, 'Missing').click();
  await expect(scoreBox(page)).toBeEnabled();
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: null });
});

test('a reading benchmark keeps each window’s own numbers, and has no comment (L2 L44–L49)', async ({ page }) => {
  await openGradebook(page, withBenchmark);
  await openGrader(page, CECE, BENCHMARK);
  const box = name => grader(page).getByRole('textbox', { name, exact: true });
  const window = name => grader(page).getByRole('button', { name });
  await expect(box('Words correct')).toBeFocused();
  await expect(grader(page)).toContainText('Doesn’t count toward grades');
  await expect(status(page, 'Late')).toHaveCount(0);
  await expect(comment(page)).toHaveCount(0);
  await window('Beginning of Year').click();
  await box('Words correct').fill('140.7');
  await box('Words correct').press('Tab');
  await expect(box('Errors')).toBeFocused();
  await page.keyboard.type('4');
  await window('End of Year').click();
  await expect(box('Words correct')).toHaveValue('');
  await box('Words correct').fill('90');
  await step(page, 'Next').click();
  await expect(box('Words correct')).toHaveValue('');
  await step(page, 'Previous').click();
  // The window picked by hand stays.
  await expect(box('Words correct')).toHaveValue('90');
  await window('Beginning of Year').click();
  await expect(box('Words correct')).toHaveValue('140');
  await expect(box('Errors')).toHaveValue('4');
  await expect(grader(page).getByRole('region', { name: 'Oral Reading Fluency' })).toContainText('Accuracy97.2%');
  await expect(foot(page)).toContainText('ORF');
  await expect(foot(page)).not.toContainText('Grade');
});

test('Tab from a new score saves it and goes to the Overall Comment (T17)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('6');
  await page.keyboard.press('Tab');
  await expect(comment(page)).toBeFocused();
  expect((await saved(page, CECE, POINTS)).scores).toEqual([6]);
});
