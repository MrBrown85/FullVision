// The rebuilt Dashboard (features/dashboard/) signed in: when it asks for quiz answers, and what it says of them.
import { expect, test } from '@playwright/test';
import { card, cards, openWithQuiz } from './dashboard-quizzes.js';
import { CID, id } from './work-stand-in.js';

test('left open, it counts a quiz answered since as the class changes (C8)', async ({ page }) => {
  const { answer, change } = await openWithQuiz(page);
  await answer();
  // Not asked for yet, so not counted.
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
  await page.clock.fastForward(125_000);
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^5 to grade, /);
});

test('left open, it asks about quizzes no more often than today’s, however often the class changes', async ({
  page,
}) => {
  const { change, asked } = await openWithQuiz(page);
  const quiz = ['list_quiz quiz', 'list_quiz_tries quiz'];
  // Opening asks about each once.
  expect(await asked()).toEqual(['list_quiz plain', ...quiz]);
  const changes = async () => {
    for (let i = 0; i < 8; i++) await change();
    return asked();
  };
  expect(await changes()).toEqual([]);
  // A quiz every two minutes, and a piece with none every three.
  await page.clock.fastForward(125_000);
  expect(await changes()).toEqual(quiz);
  await page.clock.fastForward(60_000);
  expect(await changes()).toEqual(['list_quiz plain']);
  // Left, it asks nothing.
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  // A slow machine is still on the Dashboard for a moment.
  await expect(cards(page)).toHaveCount(0);
  await page.clock.fastForward(400_000);
  expect(await changes()).toEqual([]);
});

test('a quiz answer waiting on its own is asked for and counted, never All Caught Up (C8 C9)', async ({ page }) => {
  const { asked } = await openWithQuiz(page, { isWaiting: true, hasWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.some(words => words.includes('Loading the work…'))).toBe(true);
  expect(seen.filter(words => words.includes('All Caught Up'))).toEqual([]);
});

const titles = page => cards(page).getByRole('link');
const NO_TO_GRADE = [/^Class Average/, /^Missing and Late/, /^Next Report/];

test('with Send Work off a quiz answer waiting is counted, alone, and nothing shows before it', async ({ page }) => {
  // Work is in as well, from when Send Work was on.
  const { asked } = await openWithQuiz(page, { isWaiting: true, sendWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade10 Not Returned$/);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(words => /Loading the work|All Caught Up|To Grade\s*[^1\s]/.test(words))).toEqual([]);
});

test('with Send Work off, To Grade still says how many grades in the class are not returned', async ({ page }) => {
  // On another piece than the quiz.
  await page.addInitScript(
    ([piece, student]) => (window.__grades = { [piece]: { [student]: { is_draft: true } } }),
    [id(1000), id(11)],
  );
  await openWithQuiz(page, { isWaiting: true, sendWork: false });
  await page.evaluate(() => window.__reply());
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade11 Not Returned$/);
});

test('with Send Work off and no quiz answer waiting there is no To Grade, until one comes', async ({ page }) => {
  const { answer, change, asked } = await openWithQuiz(page, { sendWork: false });
  await expect.poll(asked).toContain('list_quiz_tries quiz');
  await change();
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(words => /To Grade|Loading the work|All Caught Up/.test(words))).toEqual([]);
  await answer();
  await page.clock.fastForward(125_000);
  await change();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
});

test('with Send Work off, quizzes that don’t load say so and can be tried again', async ({ page }) => {
  await page.addInitScript(() => (window.__isDown = true));
  await openWithQuiz(page, { sendWork: false });
  await expect(cards(page).getByText('The Work Didn’t Load')).toBeVisible();
  await page.evaluate(() => {
    window.__isDown = false;
    window.__answer();
  });
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^1 to grade, /);
});

test('with Send Work off, a class known to have no quizzes says nothing when they don’t load', async ({ page }) => {
  await page.addInitScript(() => (window.__isDown = true));
  const { change } = await openWithQuiz(page, { sendWork: false, isKnown: true });
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  // Four minutes on it asks again, and that is lost too.
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await page.clock.fastForward(240_000);
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await expect.poll(() => page.evaluate(() => window.__downs)).toBeGreaterThan(1);
  await change();
  await expect(titles(page)).toHaveText(NO_TO_GRADE);
  // The card that says so is no link.
  await expect(cards(page).getByText('To Grade')).toHaveCount(0);
});
