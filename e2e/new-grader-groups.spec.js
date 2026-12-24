// Group work graded two ways, in the new Grader: what goes to the group, and what is one student's alone. Demo Mode.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { card, cell, grader, GROUP, level, nameShown, openGradebook } from './new-grader.js';

const [MATEO, NOOR] = ['Mateo Cruz', 'Noor Al-Rashid'];
const line = (page, row, name) => card(page, row).getByRole('row').filter({ hasText: name });
const pick = (page, row, name, to) => line(page, row, name).getByRole('button', { name: `${name}, ${to}` });
/** What a student has on each row, 0 for nothing. */
const scores = (page, who) =>
  page.evaluate(name => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const { id } = read('gb-students-sci8').find(each => `${each.firstName} ${each.lastName}` === name);
    const work = read('gb-assessments-sci8').find(each => each.title === 'The Conscription Crisis');
    const { criteria } = read('gb-rubrics-sci8').find(each => each.id === work.rubricId);
    const mine = (read('gb-scores-sci8')[id] ?? []).filter(each => each.assessmentId === work.id);
    return criteria.map(row => mine.find(each => each.tagId === row.id)?.score ?? 0);
  }, who);

/** Has the second row of the piece graded for each student. */
function withEach() {
  const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
  const work = works.find(each => each.title === 'The Conscription Crisis');
  const rubric = JSON.parse(localStorage.getItem('gb-rubrics-sci8')).find(each => each.id === work.rubricId);
  work.eachStudent = [rubric.criteria[1].id];
  localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
  localStorage.setItem('rows', JSON.stringify(rubric.criteria.map(each => each.name)));
}

test('a level on a line is that student’s alone, a group’s goes to all still with it, and each can go back with an Undo (P13 P14 P23 P25 P26 P7 P10 P11)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, withEach);
  const [first, second, third] = await page.evaluate(() => JSON.parse(localStorage.getItem('rows')));
  await (await cell(page, NOOR, GROUP)).click();
  await expect(nameShown(page)).toHaveText(/^Group/);
  await page.setViewportSize({ width: 1440, height: 900 });

  await pick(page, second, MATEO, 'Emerging').click();
  await pick(page, second, NOOR, 'Extending').click();
  expect([(await scores(page, MATEO))[1], (await scores(page, NOOR))[1]]).toEqual([1, 4]);
  await level(page, first, 'Proficient').first().click();
  expect([(await scores(page, MATEO))[0], (await scores(page, NOOR))[0]]).toEqual([3, 3]);

  // Apart on the group's row, he keeps what he had there, and the group's next level isn't his.
  await card(page, first)
    .getByRole('button', { name: `More: ${first}` })
    .click();
  await page.getByRole('menuitem', { name: `Grade ${MATEO} Separately on ${first}` }).click();
  await card(page, first)
    .getByRole('group', { name: 'Level' })
    .getByRole('button', { name: /^Developing/ })
    .click();
  expect([(await scores(page, MATEO))[0], (await scores(page, NOOR))[0]]).toEqual([3, 2]);
  await line(page, first, MATEO)
    .getByRole('button', { name: `More: ${MATEO}` })
    .click();
  await page.getByRole('menuitem', { name: `Back to Group Grade on ${first}` }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(`Mateo’s Proficient on ${first} becomes`);
  await ask.getByRole('button', { name: 'Back to Group Grade' }).click();
  await expect.poll(async () => (await scores(page, MATEO))[0]).toBe(2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await scores(page, MATEO))[0]).toBe(3);
  expect((await scores(page, NOOR))[0]).toBe(2);

  // On the whole piece. The first row stays his own, so this looks at the third, which is the group's.
  const members = grader(page).getByRole('region', { name: /^Students in This/ });
  await members.getByRole('button', { name: 'Change One Student' }).click();
  await page.getByRole('menuitem', { name: MATEO }).click();
  await expect(nameShown(page)).toHaveText(MATEO);
  await level(page, third, 'Emerging').click();
  expect([(await scores(page, MATEO))[2], (await scores(page, NOOR))[2]]).toEqual([1, 0]);
  await grader(page).getByRole('button', { name: 'Back to Group Grade' }).click();
  await ask.getByRole('button', { name: 'Back to Group Grade' }).click();
  await expect.poll(async () => (await scores(page, MATEO))[2]).not.toBe(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await scores(page, MATEO))[2]).toBe(1);
});
