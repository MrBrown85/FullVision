// Grading the Inbox's stacks one after another in the new Grader, from the Dashboard's To Grade. Demo Mode.
import { expect, test } from '@playwright/test';
import { ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader, nameShown } from './new-grader.js';

/** On the live layer: the piece of every grade given out so far, one for each student's, by what Demo Mode's server was sent. */
async function givenOut(page) {
  const works = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const asked = indexedDB.open('fullvision demo log');
        asked.onerror = () => reject(asked.error);
        asked.onsuccess = () => {
          const all = asked.result.transaction('entries').objectStore('entries').getAll();
          all.onsuccess = () => {
            asked.result.close();
            const edits = all.result.flatMap(({ sent }) => (sent?.changes ?? []).flatMap(each => each.edits ?? []));
            resolve(edits.filter(({ part, put }) => part === 'return' && put === true).map(({ work }) => work));
          };
        };
      }),
  );
  const pieces = await page.evaluate(() => window.getAssessments('sci8').map(({ id, title }) => [id, title]));
  return works.map(work => new Map(pieces).get(work));
}
/** Every grade not returned in the class, by piece, as the layer before had them. */
const drafts = page =>
  page.evaluate(() => {
    const ids = window.getStudents('sci8').map(({ id }) => id);
    const count = ({ id, title }) => [title, window.GraderWork.draftsIn('sci8', id, ids).length];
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
  const before = ON_LIVE_LAYER ? await givenOut(page) : await drafts(page);
  await forward.click();
  const box = page.getByRole('dialog', { name: 'All Caught Up' });
  await expect(box).toBeVisible();
  const said = (await box.innerText()).matchAll(/^(.+)\n(\d+) graded$/gm);
  const inBox = Object.fromEntries([...said].map(([, piece, count]) => [piece, Number(count)]));
  const waiting = titles.reduce((sum, each) => sum + (ON_LIVE_LAYER ? inBox : before)[each], 0);
  await box.getByRole('button', { name: `Return ${waiting} Graded` }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: `Return ${waiting} Graded` })
    .click();
  await expect(grader(page)).toHaveCount(0);
  if (ON_LIVE_LAYER) {
    // Each piece of the run gives out as many as the box said, and no other piece gives any.
    const given = async () => Object.groupBy((await givenOut(page)).slice(before.length), title_ => title_);
    const counts = async () =>
      Object.fromEntries(Object.entries(await given()).map(([each, all]) => [each, all.length]));
    await expect.poll(counts).toEqual(inBox);
    expect(Object.keys(inBox).toSorted()).toEqual(titles.toSorted());
    return;
  }
  const after = await drafts(page);
  for (const [each, count] of Object.entries(before)) expect(after[each], each).toBe(titles.includes(each) ? 0 : count);
});
