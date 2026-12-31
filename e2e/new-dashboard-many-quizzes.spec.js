// The rebuilt Dashboard in a class with more pieces than it may ask about at once: 20 a minute, as today's Inbox does.
import { expect, test } from '@playwright/test';
import { card, openWithQuiz } from './dashboard-quizzes.js';
import { CID } from './work-stand-in.js';

const MINUTE = 62_000;
/** How many pieces have been asked about since the page opened. */
function countAsks(asked) {
  let total = 0;
  return async () => (total += (await asked()).filter(each => each.startsWith('list_quiz ')).length);
}
/** Waits until the first 20 answers are in and drawn: the page counts its minute from then. On a slow computer some come
 * after the 20th ask. Were they to come while the clock is moved on, the minute would start part way and not be over. */
async function firstAnswersAreIn(page) {
  const known = () =>
    page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key) ?? '{}')).length, `fv-quiz-seen-${CID}`);
  await expect.poll(known).toBe(20);
  await page.clock.runFor(1000);
}

test('left alone it asks about the next 20 each minute, and stops when none are left @flaky', async ({ page }) => {
  const { answer, asked } = await openWithQuiz(page, { sendWork: false, others: 43 });
  const asks = countAsks(asked);
  await expect.poll(asks).toBe(20);
  await firstAnswersAreIn(page);
  await answer();
  await page.clock.runFor(MINUTE);
  await expect.poll(asks).toBe(40);
  // The quiz is the oldest of the 45.
  await expect(card(page, 'To Grade')).toHaveCount(0);
  await page.clock.runFor(MINUTE);
  await expect.poll(asks).toBe(45);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
  // Not two minutes: known quizzes are read again then.
  await page.clock.runFor(1.5 * MINUTE);
  expect(await asks()).toBe(45);
});
