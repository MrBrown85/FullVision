// Back to Group Grade in an open card on the Assignments page puts the group's grade in place of a student's own score and
// comment, or nothing where the group has none yet. Its message has an Undo, which gives both back.
import { cell, chooseCell, comment, grader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const PAIRS = 'Tower in Pairs';
const [IVO, JUN] = ['Ivo Ash', 'Jun Birch'];
const WORDS = 'Yours leans, and stands.';

/** A class of its own with work for one pair. Answers with where it is, and what each has: a score and a comment. */
async function openClass(page, database) {
  const course = await database.call('create_course', {
    p_name: `Back ${Date.now().toString(36)}`,
    p_grade_level: '8',
  });
  const work = await database.call('create_assessment', {
    ...{ p_course_id: course, p_title: PAIRS, p_score_mode: 'points', p_max_points: 20 },
  });
  const pair = [];
  for (const name of [IVO, JUN]) {
    const [p_first_name, p_last_name] = name.split(' ');
    const who = { p_course_id: course, p_first_name, p_last_name };
    pair.push((await database.call('create_student_and_enroll', who)).enrollment_id);
  }
  await database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs: [pair] } });
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await expect(page.getByRole('button', { name: new RegExp(`^${PAIRS}`) })).toBeVisible();
  const marks = async () => {
    const found = [];
    for (const enrollment_id of pair) {
      const [mark] = await database.rows('score', { enrollment_id, assessment_id: work });
      found.push([mark?.value == null ? null : Number(mark.value), mark?.comment || null]);
    }
    return found;
  };
  return { card: `/assignments?course=${course}&open=${work}`, marks };
}

async function type(page, who, score) {
  await chooseCell(await cell(page, who, PAIRS));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

for (const [state, group] of [
  ['has a grade', 15],
  ['has none yet', null],
])
  test(`Back to Group Grade on the Assignments page can be undone when the group ${state}`, async ({
    page,
    database,
  }) => {
    const { card, marks } = await openClass(page, database);
    if (group) await type(page, IVO, group);
    await (await cell(page, IVO, PAIRS)).click();
    await grader(page)
      .getByRole('button', { name: new RegExp(`: ${JUN}`) })
      .click();
    await page.getByRole('menuitem', { name: 'Grade Separately', exact: true }).click();
    await grader(page).getByRole('button', { name: 'Done' }).click();
    await type(page, JUN, 9);
    await (await cell(page, JUN, PAIRS)).click();
    await comment(page).fill(WORDS);
    await grader(page).getByRole('button', { name: 'Done' }).click();
    const own = [
      [group, null],
      [9, WORDS],
    ];
    await expect.poll(marks).toEqual(own);

    await page.goto(card);
    await page.getByRole('button', { name: 'Back to Group Grade' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Back to Group Grade' }).click();
    await expect.poll(marks).toEqual([
      [group, null],
      [group, null],
    ]);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect.poll(marks).toEqual(own);
  });
