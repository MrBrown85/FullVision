// ⌘Z takes back the last score, all of it, and nothing given after it that has no Undo of its own: a Missing from the
// cell's menu, or a student graded separately from their pair. Those stay, for this student and for others.
import { cell, chooseCell, grader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const PAIRS = 'Kite in Pairs';
const NAMES = { Ivo: 'Ivo Ash', Jun: 'Jun Birch', Kit: 'Kit Cedar', Lou: 'Lou Dogwood' };
const FIRST = Object.keys(NAMES);
const item = (page, name) => page.getByRole('menuitem', { name, exact: true });

/** A class of its own: Ivo and Jun are a pair, and Kit and Lou work alone. Answers with everyone's [score, status]. */
async function openClass(page, database) {
  const course = await database.call('create_course', {
    p_name: `Undo ${Date.now().toString(36)}`,
    p_grade_level: '8',
  });
  const work = await database.call('create_assessment', {
    ...{ p_course_id: course, p_title: PAIRS, p_score_mode: 'points', p_max_points: 20 },
  });
  const places = {};
  for (const first of FIRST) {
    const who = { p_course_id: course, p_first_name: first, p_last_name: NAMES[first].split(' ')[1] };
    places[first] = (await database.call('create_student_and_enroll', who)).enrollment_id;
  }
  await database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs: [[places.Ivo, places.Jun]] } });
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await expect(page.getByRole('button', { name: new RegExp(`^${PAIRS}`) })).toBeVisible();
  return async () => {
    const found = {};
    for (const first of FIRST) {
      const [mark] = await database.rows('score', { enrollment_id: places[first], assessment_id: work });
      found[first] = [mark?.value == null ? null : Number(mark.value), mark?.status ?? null];
    }
    return found;
  };
}

async function type(page, who, score) {
  await chooseCell(await cell(page, NAMES[who], PAIRS));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

async function press(page, keys) {
  await chooseCell(await cell(page, NAMES.Lou, PAIRS));
  await page.keyboard.press(keys);
}

test('⌘Z takes back a pair’s score and leaves the Missing and the Grade Separately given after it, and ⌘⇧Z puts the score back', async ({
  page,
  database,
}) => {
  const marks = await openClass(page, database);
  const NOTHING = [null, null];
  await type(page, 'Ivo', 15);
  await expect.poll(marks).toEqual({ Ivo: [15, null], Jun: [15, null], Kit: NOTHING, Lou: NOTHING });

  await (await cell(page, NAMES.Kit, PAIRS)).click({ button: 'right' });
  await item(page, 'Mark Missing').click();
  await (await cell(page, NAMES.Ivo, PAIRS)).click();
  await grader(page)
    .getByRole('button', { name: new RegExp(`: ${NAMES.Jun}`) })
    .click();
  await item(page, 'Grade Separately').click();
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect.poll(marks).toEqual({ Ivo: [15, null], Jun: [15, null], Kit: [null, 'NS'], Lou: NOTHING });

  await press(page, 'ControlOrMeta+z');
  // Whether Jun's copy comes off with it once it is theirs differs: today's app leaves it.
  await expect.poll(marks).toMatchObject({ Ivo: NOTHING, Kit: [null, 'NS'], Lou: NOTHING });
  await press(page, 'ControlOrMeta+Shift+z');
  await expect.poll(marks).toEqual({ Ivo: [15, null], Jun: [15, null], Kit: [null, 'NS'], Lou: NOTHING });

  // Jun is still graded separately: a new score for Ivo isn't theirs.
  await type(page, 'Ivo', 12);
  await expect.poll(marks).toEqual({ Ivo: [12, null], Jun: [15, null], Kit: [null, 'NS'], Lou: NOTHING });
});
