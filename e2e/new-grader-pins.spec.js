// Comments pinned to a student's writing, in the new Grader. Demo Mode's lab report.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { CHECKLISTS, foot, grader, nameShown, openGradebook, openGrader, step } from './new-grader.js';

const FATIMA = 'Fatima Hassan';
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const cards = page => side(page).getByRole('group', { name: 'Comments' });
const box = page => cards(page).getByRole('textbox');
const comment = page => grader(page).getByRole('toolbar').getByRole('button', { name: 'Comment', exact: true });

/** What is kept on her writing, and what she was last given. */
const kept = page =>
  page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-student-writing-sci8') ?? '{}')['demo-sub-st8-sci8a4'] ?? {};
    return [all.comments, all.given].map(list => (list ?? []).map(({ text }) => text));
  });

/** Grades wait for a Return, and her report has no comments yet. */
function withNone() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  keep('gb-courseconfig-sci8', { ...read('gb-courseconfig-sci8'), student_page_enabled: true });
  const work = read('gb-student-work-sci8');
  keep('gb-student-work-sci8', { ...work, course: { ...work.course, send_work: true } });
  localStorage.removeItem('gb-student-writing-sci8');
}

/** Selects words as a drag would. */
const select = (page, words) =>
  page.evaluate(find => {
    const walk = document.createTreeWalker(document.querySelector('[data-sheet="writing"]'), 4);
    for (let text = walk.nextNode(); text; text = walk.nextNode()) {
      const at = text.data.indexOf(find);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(text, at);
      range.setEnd(text, at + find.length);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      return;
    }
    throw new Error(`Not there: ${find}`);
  }, words);

test('a comment is kept on its words, waits for a Return, and one half written is there when the teacher is back (G1–G6a G10–G12)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, withNone);
  await openGrader(page, FATIMA, CHECKLISTS);
  await page.setViewportSize({ width: 1440, height: 900 });
  const sheet = side(page).locator('[data-sheet="writing"]');
  await expect(sheet.locator('h1')).toBeVisible();
  const words = await sheet.locator('p').first().innerText();
  const [first, second] = [words.split(' ').slice(0, 3).join(' '), words.split(' ').slice(5, 7).join(' ')];

  await select(page, second);
  await side(page).getByRole('button', { name: 'Comment on These Words' }).click();
  await expect(box(page)).toBeFocused();
  await page.keyboard.type('Which <b>one</b>?');
  await page.keyboard.press('Enter');
  await expect(sheet.locator('mark')).toHaveText([second]);
  await expect(cards(page)).toContainText('Which <b>one</b>?');

  // On the bar, with words selected. Dropped, it leaves nothing. Escape keeps what was typed (decision 6).
  await select(page, first);
  await comment(page).click();
  await page.keyboard.type('No');
  await cards(page).getByRole('button', { name: 'Close' }).click();
  await expect(box(page)).toHaveCount(0);
  await expect.poll(async () => (await kept(page))[0]).toEqual(['Which <b>one</b>?']);
  await cards(page)
    .getByRole('button', { name: /^Edit Comment/ })
    .click();
  await box(page).fill('Which <b>two</b>?');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  await expect.poll(async () => (await kept(page))[0]).toEqual(['Which <b>two</b>?']);

  // Half written, it is there after another student, and nobody else's.
  await comment(page).click();
  await sheet
    .locator('p')
    .last()
    .click({ position: { x: 20, y: 12 } });
  await expect(box(page)).toBeFocused();
  await page.keyboard.type('Half');
  await step(page, 'Next').click();
  await expect(nameShown(page)).not.toHaveText(FATIMA);
  await expect(cards(page)).toHaveCount(0);
  await step(page, 'Previous').click();
  await expect(box(page)).toHaveValue('Half');
  await box(page).fill('A half');
  await box(page).press('Enter');
  await expect.poll(async () => (await kept(page))[0].toSorted()).toEqual(['A half', 'Which <b>two</b>?']);
  expect((await kept(page))[1]).toEqual([]);

  // Lit from its words, it can go.
  await sheet.locator('mark').first().click();
  await cards(page)
    .getByRole('button', { name: /^Delete Comment/ })
    .click();
  await expect(cards(page).getByRole('button', { name: /^Comment / })).toHaveCount(1);
  await foot(page).getByRole('button', { name: 'More Ways to Return' }).click();
  await page.getByRole('menuitem', { name: 'Return', exact: true }).click();
  await expect.poll(async () => (await kept(page))[1]).toHaveLength(1);
  expect((await kept(page))[1]).toEqual((await kept(page))[0]);
});
