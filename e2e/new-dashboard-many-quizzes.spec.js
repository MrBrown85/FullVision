// The rebuilt Dashboard in a class with more pieces than it may ask about at once: 20 a minute, as today's Inbox does.
import { expect, test } from '@playwright/test';
import { NO_PAGE_OFFLINE } from './new-app.js';
import { card, cards, openWithQuiz } from './dashboard-quizzes.js';
import { CID } from './work-stand-in.js';

const MINUTE = 62_000;
const goTo = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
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

test('it asks about 20 pieces in the first minute, whatever happens', async ({ page, context, browserName }) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  const { asked, change } = await openWithQuiz(page, { sendWork: false, others: 43 });
  const asks = countAsks(asked);
  await expect.poll(asks).toBe(20);
  for (let i = 0; i < 3; i++) await change();
  await goTo(page, 'Reporting');
  await goTo(page, 'Dashboard');
  await change();
  await context.setOffline(true);
  await change();
  await context.setOffline(false);
  await change();
  await page.clock.runFor(20_000);
  expect(await asks()).toBe(20);
});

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

test('once the page is left it asks about no more', async ({ page }) => {
  const { asked } = await openWithQuiz(page, { others: 43 });
  const asks = countAsks(asked);
  await expect.poll(asks).toBe(20);
  // "So far": the answers have come, and it goes on asking by itself. It is left with five pieces still to ask about.
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade so far, /);
  await page.clock.runFor(MINUTE);
  await expect.poll(asks).toBe(40);
  await goTo(page, 'Reporting');
  // The Dashboard is the page, and goes on asking, until Reporting's file has come.
  await expect(page).toHaveTitle('FullVision — Reporting');
  await page.clock.runFor(3 * MINUTE);
  expect(await asks()).toBe(40);
});

for (const sendWork of [false, true])
  test(`with pieces left to ask about it never says All Caught Up, Send Work ${sendWork ? 'on' : 'off'}`, async ({
    page,
  }) => {
    const { asked, change } = await openWithQuiz(page, { sendWork, hasWork: false, others: 19 });
    const asks = countAsks(asked);
    await expect.poll(asks).toBe(20);
    await firstAnswersAreIn(page);
    await change();
    await expect(cards(page).getByRole('link')).toHaveCount(sendWork ? 4 : 3);
    if (sendWork) {
      await expect(card(page, 'To Grade')).toHaveAccessibleName('0 to grade so far, 0 not returned: go to the Inbox');
      await expect(cards(page).getByRole('status')).toHaveText('Loading the work…');
      await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
    }
    const seen = await page.evaluate(() => window.__seen);
    expect(seen.filter(words => /All Caught Up|Didn’t Load|didn’t load/.test(words))).toEqual([]);
    await page.clock.runFor(MINUTE);
    await expect.poll(asks).toBe(21);
    // Now it can say so.
    await expect(cards(page).getByText('All Caught Up')).toHaveCount(sendWork ? 1 : 0);
    await expect(cards(page).getByRole('status')).toHaveCount(0);
  });

test('a quiz found waiting shows with Send Work off while other pieces are left to ask about', async ({ page }) => {
  await openWithQuiz(page, { isWaiting: true, sendWork: false, others: 23, quizDay: '2026-11-20' });
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade so far, /);
  const status = cards(page).getByRole('status');
  await expect(status).toHaveText('Loading the work…');
  // Not in amber, as nothing is wrong.
  const [colour, plain] = await status.evaluate(el => {
    const other = Object.assign(document.createElement('i'), { style: 'color: var(--text-2)' });
    el.append(other);
    const colours = [el, other].map(each => getComputedStyle(each).color);
    other.remove();
    return colours;
  });
  expect(colour).toBe(plain);
  await page.clock.runFor(MINUTE);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
  await expect(cards(page).getByRole('status')).toHaveCount(0);
});

test('Try Again waits for the next minute when 20 have been asked about already', async ({ page }) => {
  await page.addInitScript(() => (window.__isLost = true));
  const { asked } = await openWithQuiz(page, { others: 23 });
  const asks = countAsks(asked);
  const status = cards(page).getByRole('status');
  await expect(status).toHaveText('Some quiz answers didn’t load. Try Again');
  expect(await asks()).toBe(20);
  await page.evaluate(() => (window.__isLost = false));
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(status).toHaveText('Loading the work…');
  expect(await asks()).toBe(20);
  await page.clock.runFor(MINUTE);
  await expect.poll(asks).toBe(40);
  await page.clock.runFor(MINUTE);
  await expect.poll(asks).toBe(45);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
});
