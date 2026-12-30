// Grading the Inbox's stacks one after another in the new Grader, from the Dashboard's To Grade. Demo Mode.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { grader, nameShown } from './new-grader.js';

/** Every grade not returned in the class, by piece, counted here from what is stored: the page's own count keeps what it read
    first (shared/data.ts). Missing and Excused work has no grade to return. */
const drafts = page =>
  page.evaluate(() => {
    const stored = part => JSON.parse(localStorage.getItem(`gb-${part}-sci8`) ?? '{}');
    const [returns, statuses] = [stored('grade-returns'), stored('statuses')];
    const isWaiting = (work, [who, { is_draft, taken_back_at }]) =>
      (is_draft || taken_back_at) && !['NS', 'EXC'].includes(statuses[`${who}:${work}`]);
    const count = ({ id, title }) => [
      title,
      Object.entries(returns[id] ?? {}).filter(row => isWaiting(id, row)).length,
    ];
    return Object.fromEntries(window.getAssessments('sci8').map(count));
  });

test('› goes on into the next stack with a grade half typed saved where it was typed, and the end returns only what the run went through (C17–C24)', async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('link', { name: /^\d+ to grade, / }).click();
  const title = grader(page).locator('header').getByRole('heading');
  const forward = grader(page).locator('header [data-way="on"]');
  const back = grader(page).locator('header [data-way="back"]');
  const note = grader(page).getByLabel('Overall Comment');
  const titles = [await title.innerText()];
  for (let i = 0; i < 40; i++) {
    const label = await forward.getAttribute('aria-label');
    if (label === 'Finish') break;
    const next = /^Next: (.+)/.exec(label)?.[1];
    if (next) {
      const [last, words] = [await nameShown(page).innerText(), `For ${titles.at(-1)}`];
      await forward.click();
      await expect(title).toHaveText(next);
      // Back to the last student of the one before, whose comment is theirs and not the next stack's.
      await back.click();
      await expect(nameShown(page)).toHaveText(last);
      await note.fill(words);
      await forward.click();
      await expect(title).toHaveText(next);
      await expect(note).not.toHaveValue(words);
      titles.push(next);
    } else await forward.click();
  }
  expect(titles.length).toBeGreaterThan(1);
  const before = await drafts(page);
  await forward.click();
  const box = page.getByRole('dialog', { name: 'All Caught Up' });
  await expect(box).toBeVisible();
  const said = (await box.innerText()).matchAll(/^(.+)\n(\d+) graded$/gm);
  const inBox = Object.fromEntries([...said].map(([, piece, count]) => [piece, Number(count)]));
  expect(inBox).toEqual(Object.fromEntries(titles.flatMap(each => (before[each] ? [[each, before[each]]] : []))));
  const waiting = titles.reduce((sum, each) => sum + before[each], 0);
  await box.getByRole('button', { name: `Return ${waiting} Graded` }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: `Return ${waiting} Graded` })
    .click();
  await expect(grader(page)).toHaveCount(0);
  // The live app writes a Return to the device a moment after the press.
  const left = Object.fromEntries(
    Object.entries(before).map(([each, count]) => [each, titles.includes(each) ? 0 : count]),
  );
  await expect.poll(() => drafts(page)).toEqual(left);
});
