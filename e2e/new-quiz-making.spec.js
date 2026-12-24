// Making and changing a quiz on the rebuilt assessment form (features/quizzes/web/making/). Each test names the lines of
// docs/plans/quizzes-parity.md it holds. What is saved for each kind of question is tests/quiz-making.test.js's.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const quiz = page => page.getByRole('region', { name: 'Quiz', exact: true });
const editor = (page, number) => quiz(page).getByRole('group', { name: `Question ${number}`, exact: true });
const kept = page =>
  page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    const { quizzes } = JSON.parse(localStorage.getItem('gb-quizzes-sci8'));
    const { id, scoreMode, maxPoints } = all.find(({ title }) => title === 'Quiz') ?? {};
    return { id, scoreMode, maxPoints, quiz: quizzes[id] };
  });

test.beforeEach(({ page }) => openDemo(page));

test('makes a quiz, and saves nothing while a question isn’t finished (A3 A5 A7 B1 B6 B10 B14 C2 C3 D2 D3 D5 L1)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  const first = editor(page, 1);
  await expect(first.getByRole('textbox', { name: 'Question', exact: true })).toBeFocused();
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Points', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Max Points' })).toHaveValue('1');
  await page.getByRole('button', { name: 'Create Assessment' }).click();
  await expect(first).toContainText('Write the question.');
  await expect(first).toContainText('Choose the right answer.');
  await expect(first.getByRole('textbox', { name: 'Question', exact: true })).toBeFocused();
  expect((await kept(page)).id).toBeUndefined();

  await page.keyboard.type('What takes up water?');
  await first.getByRole('textbox', { name: 'Choice A' }).fill('Roots');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Leaves');
  await page.keyboard.press('Enter');
  await expect(first.getByRole('textbox', { name: 'Choice C' })).toBeFocused();
  await page.keyboard.type('Stem');
  await first.getByRole('radio', { name: 'Right answer: Roots' }).click();
  await first.getByRole('button', { name: 'One point more' }).click();
  await expect(page.getByRole('textbox', { name: 'Max Points' })).toHaveValue('2');
  await page.keyboard.press('Escape');
  await expect(quiz(page).locator('[data-row]')).toBeFocused();
  await expect(quiz(page).locator('[data-row]')).toContainText('2 Points');
  await page.getByRole('button', { name: 'Create Assessment' }).click();
  await expect.poll(async () => (await kept(page)).quiz?.questions[0].prompt).toBe('What takes up water?');
  expect(await kept(page)).toMatchObject({ scoreMode: 'points', maxPoints: 2, quiz: { quiz: { after_due: 'stop' } } });
});

test('says how many scores a new key moves, asks before an answered question goes, and Undo brings it back (B3 K1 K4 K6 K8 C10)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=sci8-quiz-plant-growth`);
  const rows = quiz(page).locator('[data-row]');
  await expect(rows).toHaveCount(10);
  await expect(quiz(page).getByRole('button', { name: 'More for this quiz' })).toHaveCount(0);
  await rows.first().click();
  const first = editor(page, 1);
  await expect(first).toContainText('Type and Choices Locked');
  await first.getByRole('radio', { checked: false }).first().click();
  await first.getByRole('button', { name: 'Done' }).click();
  await expect(quiz(page).getByRole('status')).toContainText(/Question 1 key changed\. \d+ scores change\./);
  await expect(rows.first()).toContainText('Key Changed');
  await quiz(page).getByRole('button', { name: 'Undo' }).click();
  await expect(rows.first()).not.toContainText('Key Changed');
  await quiz(page).getByRole('button', { name: 'More for Question 1', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/\d+ students’ answers to it stop counting/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove Question' }).click();
  await expect(rows).toHaveCount(9);
  await quiz(page).getByRole('button', { name: 'Undo' }).click();
  await expect(rows).toHaveCount(10);
});

test('has every kind of question, a passage and a preview, and passes the accessibility check (C1 H3 J1 J2 Z1)', async ({
  page,
}) => {
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  const add = quiz(page).getByRole('group', { name: 'Add Question' });
  await expect(editor(page, 1)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include('[aria-label="Quiz"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules('color-contrast')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  for (const kind of ['Short Answer', 'True or False', 'Number', 'Text', 'Fill in the Blanks', 'Matching', 'Ordering'])
    await add.getByRole('button', { name: kind }).click();
  await expect(editor(page, 8)).toBeVisible();
  await add.getByRole('button', { name: 'Passage' }).click();
  await quiz(page).getByRole('textbox', { name: 'Title' }).fill('Soil');
  await quiz(page).getByRole('button', { name: 'Add a Question Under This Passage' }).click();
  await expect(editor(page, 9)).toBeVisible();
  await quiz(page).getByRole('button', { name: 'Preview as a Student' }).click();
  await expect(quiz(page).getByRole('button', { name: 'Hide Passage' })).toBeVisible();
  await expect(quiz(page).getByRole('textbox')).toHaveCount(0);
  await quiz(page).getByRole('button', { name: 'Back to Questions' }).click();
  await expect(quiz(page).locator('[data-row]')).toHaveCount(10);
});
