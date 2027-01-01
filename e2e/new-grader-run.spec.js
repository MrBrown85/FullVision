// Grading the Inbox's stacks one after another in the new Grader, from the Dashboard's To Grade. Demo Mode.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  HANNAH,
  NOOR,
  RUBRIC,
  SINGLE_POINT,
  comment,
  foot,
  grader,
  nameShown,
  openGradebook,
  openGrader,
} from './new-grader.js';

/** Every grade not returned in the class, by piece, counted here from what is stored: the page's own count keeps what it read
    first. Missing and Excused work has no grade to return. */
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

test('a pile opens the Grader on the grades waiting, goes on to the next pile, and returns only those pressed', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page);
  const wanted = [
    [HANNAH, RUBRIC],
    [NOOR, RUBRIC],
    [CECE, SINGLE_POINT],
  ];
  for (const [who, work] of wanted) {
    await openGrader(page, who, work);
    await comment(page).fill(`For ${work}`);
    await page.keyboard.press('Tab');
    await expect(foot(page)).toContainText('Saved. Not returned yet.');
    await grader(page).getByRole('button', { name: 'Done' }).click();
    await expect(grader(page)).toHaveCount(0);
  }
  const before = await drafts(page);
  await page.goto(NEW_APP + '/dashboard');
  const pile = page.getByRole('button', { name: `${RUBRIC}, 2 graded, to return. Review them.` });
  await pile.click();
  const title = grader(page).locator('header').getByRole('heading');
  const names = [];
  for (let i = 0; i < 2; i++) {
    await expect(title).toHaveText(RUBRIC);
    names.push(await nameShown(page).innerText());
    await foot(page).getByRole('button', { name: 'Return & Next' }).click();
    await expect(nameShown(page)).not.toHaveText(names[i]);
  }
  expect(names.sort()).toEqual([HANNAH, NOOR]);
  // On to another pile, and nothing of it has gone.
  await expect(title).not.toHaveText(RUBRIC);
  await expect(foot(page)).toContainText('Not returned yet.');
  await expect.poll(() => drafts(page)).toEqual({ ...before, [RUBRIC]: 0 });
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(pile).toHaveCount(0);
});

test('a pile’s title opens the Work Wall on the grades waiting, which opens them alone or returns them once asked', async ({
  page,
}) => {
  await openDemo(page);
  const before = await drafts(page);
  const [lab] = Object.keys(before).filter(each => before[each] > 1);
  await page.setViewportSize({ width: 2560, height: 1100 });
  const inbox = page.getByRole('region', { name: 'Inbox' });
  const pile = inbox.getByRole('button', { name: `${lab}, ${before[lab]} graded, to return. Review them.` });
  await pile.locator('xpath=following-sibling::a').click();
  const wall = page.getByRole('dialog', { name: 'Work Wall' });
  await expect(wall.getByRole('button', { name: `To Return ${before[lab]}` })).toHaveAttribute('aria-pressed', 'true');
  await wall.getByRole('button', { name: 'Grade in This Order' }).click();
  await expect(grader(page).locator('header')).toContainText(`1 of ${before[lab]}`);
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await wall.getByRole('button', { name: `Return ${before[lab]} Graded` }).click();
  const question = page.getByRole('alertdialog', { name: `Return ${before[lab]} Grades Now?` });
  await expect(question).toContainText(lab);
  await question.getByRole('button', { name: `Return ${before[lab]} Graded` }).click();
  await expect.poll(() => drafts(page)).toEqual({ ...before, [lab]: 0 });
  await expect(wall.getByRole('button', { name: 'To Return 0' })).toBeVisible();
  await expect(wall.getByRole('button', { name: /^Return / })).toHaveCount(0);
});
