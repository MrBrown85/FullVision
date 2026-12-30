// Marking blank cells Missing or Excused all at once, on work done in pairs. A blank cell is one with no grade (Colin,
// Nov 25, 2026), and a student whose pair was graded has one. Both menus that do it, and taking it back, course grades too.
import { cell, chooseCell, comment, grader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

const PAIRS = 'Bridge in Pairs';
const ALONE = 'Reading Check';
const item = (page, name) => page.getByRole('menuitem', { name });
const saved = page => expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();

// Names no other class here has: the other tests find a student by first name.
const NAMES = {
  Pax: 'Pax Ash', // graded with Quin
  Quin: 'Quin Birch',
  Rae: 'Rae Cedar', // a pair with no grade yet
  Sol: 'Sol Dogwood',
  Tess: 'Tess Elm', // graded, and Uma separately with the grade she had
  Uma: 'Uma Fir',
  Vera: 'Vera Gum', // graded, and Wyn separately with nothing
  Wyn: 'Wyn Hazel',
  Xan: 'Xan Ivory', // graded, then cleared
  Yara: 'Yara Juniper',
  Zed: 'Zed Koa', // a comment to the pair and no grade
  Orla: 'Orla Larch',
  Nell: 'Nell Maple', // on her own, a comment and no grade
  Otis: 'Otis Nutmeg', // on his own, nothing
};
const FIRST = Object.keys(NAMES);
const GRADED = { Pax: 15, Quin: 15, Tess: 12, Uma: 12, Vera: 9 };
/** Nell's comment is hers, so one click never takes it off her screen. */
const BLANK = ['Rae', 'Sol', 'Wyn', 'Xan', 'Yara', 'Zed', 'Orla', 'Otis'];

async function type(page, who, score) {
  await chooseCell(await cell(page, NAMES[who], PAIRS));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

async function clear(page, who) {
  await (await cell(page, NAMES[who], PAIRS)).click({ button: 'right' });
  await item(page, 'Clear Score').click();
  await expect(await cell(page, NAMES[who], PAIRS)).toHaveAccessibleName(/no score/i);
}

/** The Grader names a pair, not the student it was opened from. */
async function openGrader(page, who) {
  await (await cell(page, NAMES[who], PAIRS)).click();
  await expect(grader(page)).toBeVisible();
}

async function write(page, who, words) {
  await openGrader(page, who);
  await comment(page).fill(words);
  await grader(page).getByRole('button', { name: 'Done' }).click();
}

async function gradeSeparately(page, first, member) {
  await openGrader(page, first);
  await grader(page)
    .getByRole('button', { name: new RegExp(`: ${NAMES[member]}`) })
    .click();
  await item(page, 'Grade Separately').click();
  await grader(page).getByRole('button', { name: 'Done' }).click();
}

/** A class of its own with work in pairs, graded as NAMES says in the app's own screens, and work with no grades yet. */
async function classOf(page, database) {
  const course = await database.call('create_course', {
    p_name: `Pairs ${Date.now().toString(36)}`,
    p_grade_level: '8',
    p_grading_system: 'both', // a percent, which points alone make
  });
  const about = { p_course_id: course, p_score_mode: 'points', p_max_points: 20 };
  const works = {
    [PAIRS]: await database.call('create_assessment', { ...about, p_title: PAIRS }),
    [ALONE]: await database.call('create_assessment', { ...about, p_title: ALONE }),
  };
  const places = {};
  for (const first of FIRST) {
    const who = { p_course_id: course, p_first_name: first, p_last_name: NAMES[first].split(' ')[1] };
    places[first] = (await database.call('create_student_and_enroll', who)).enrollment_id;
  }
  const pairs = [0, 2, 4, 6, 8, 10].map(at => [places[FIRST[at]], places[FIRST[at + 1]]]);
  await database.call('save_collab', { p_id: works[PAIRS], p_mode: 'pairs', p_config: { pairs } });

  /** Everyone's [score, status, comment] on a piece, as the database has it. */
  const marks = async (work = PAIRS) => {
    const found = {};
    for (const first of FIRST) {
      const holds = { enrollment_id: places[first], assessment_id: works[work] };
      const [mark] = await database.rows('score', holds);
      found[first] = [mark?.value == null ? null : Number(mark.value), mark?.status ?? null, mark?.comment || null];
    }
    return found;
  };
  await open(page, course);
  await type(page, 'Pax', 15);
  await type(page, 'Tess', 12);
  await gradeSeparately(page, 'Tess', 'Uma');
  await type(page, 'Vera', 9);
  await gradeSeparately(page, 'Vera', 'Wyn');
  await clear(page, 'Wyn');
  await type(page, 'Xan', 10);
  await clear(page, 'Xan');
  await write(page, 'Zed', 'Start with the deck.');
  await write(page, 'Nell', 'See me about your plan.');
  const start = Object.fromEntries(FIRST.map(first => [first, [GRADED[first] ?? null, null, null]]));
  start.Zed[2] = start.Orla[2] = 'Start with the deck.';
  start.Nell[2] = 'See me about your plan.';
  await expect.poll(marks).toEqual(start);
  await saved(page);
  return { course, marks, start };
}

async function open(page, course) {
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await expect(page.getByRole('button', { name: new RegExp(`^${PAIRS}`) })).toBeVisible();
}

/** Every student's name with their course grade beside it. */
async function courseGrades(page) {
  const shown = {};
  for (const first of FIRST)
    shown[first] = await page.getByRole('rowheader').filter({ hasText: NAMES[first] }).innerText();
  for (const first of Object.keys(GRADED)) expect(shown[first], first).toMatch(/\d/);
  return shown;
}

const statuses = async marks =>
  Object.fromEntries(Object.entries(await marks()).map(([who, [, status]]) => [who, status]));

async function onTitle(page, line) {
  await page.getByRole('button', { name: new RegExp(`^${PAIRS}`) }).click();
  await item(page, line).click();
}

for (const [name, code] of [
  ['Missing', 'NS'],
  ['Excused', 'EXC'],
])
  test(`Mark Blank Cells ${name} passes over a pair’s grade, and taking it back puts every mark and course grade back`, async ({
    page,
    database,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1600, height: 1400 });
    const { course, marks, start } = await classOf(page, database);
    const grades = await courseGrades(page);
    const expected = Object.fromEntries(FIRST.map(first => [first, BLANK.includes(first) ? code : null]));
    const isMarked = async () => {
      await expect.poll(() => statuses(marks)).toEqual(expected);
      await saved(page);
      const now = await marks();
      // Every grade is as it was, a mate's too, and so is each of those students' course grades.
      for (const first of [...Object.keys(GRADED), 'Nell']) expect(now[first], first).toEqual(start[first]);
      const after = await courseGrades(page);
      for (const first of Object.keys(GRADED)) expect(after[first], first).toBe(grades[first]);
    };
    const isBack = async () => {
      await expect.poll(marks).toEqual(start);
      await expect.poll(() => courseGrades(page)).toEqual(grades);
      await saved(page);
    };

    await onTitle(page, `Mark Blank Cells ${name}`);
    await isMarked();
    await onTitle(page, 'Undo Marking Blank Cells');
    await isBack();
    // And from another visit, when all there is to go by is what this device remembers.
    await onTitle(page, `Mark Blank Cells ${name}`);
    await isMarked();
    await open(page, course);
    await onTitle(page, 'Undo Marking Blank Cells');
    await isBack();
  });

test('Undo Last Marking gives a student the grade their pair was given while they were Missing', async ({
  page,
  database,
}) => {
  const { marks, start } = await classOf(page, database);
  const choose = async line => {
    await page.getByRole('rowheader').getByRole('link', { name: NAMES.Rae }).click();
    if (line !== 'Undo Last Marking') await item(page, 'Mark Missing').hover();
    await item(page, line).click();
  };
  await choose(/^All Blank Cells/);
  await expect.poll(async () => (await marks()).Rae[1]).toBe('NS');
  await type(page, 'Sol', 14);
  await expect.poll(async () => (await marks()).Sol[0]).toBe(14);
  expect((await marks()).Rae).toEqual([null, 'NS', null]);
  await choose('Undo Last Marking');
  await expect.poll(marks).toEqual({ ...start, Rae: [14, null, null], Sol: [14, null, null] });
});

test('the menu on a student’s name marks only what has no grade, and Undo Last Marking puts it back', async ({
  page,
  database,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1400 });
  const { marks, start } = await classOf(page, database);
  const grades = await courseGrades(page);
  const none = await marks(ALONE);
  const choose = async (who, list, line) => {
    await page.getByRole('rowheader').getByRole('link', { name: NAMES[who] }).click();
    if (list) await item(page, list).hover();
    await item(page, line).click();
  };
  for (const [list, line, code] of [
    ['Mark Missing', /^All Blank Cells/, 'NS'],
    ['Excuse', /^Blank Cells/, 'EXC'],
  ]) {
    // Pax's pair has a grade, so only the other work is blank; Rae's has none, so both are.
    for (const [who, isPairBlank] of [
      ['Pax', false],
      ['Rae', true],
    ]) {
      await choose(who, list, line);
      await expect.poll(async () => (await marks(ALONE))[who][1]).toBe(code);
      await saved(page);
      expect(await marks()).toEqual(isPairBlank ? { ...start, [who]: [null, code, null] } : start);
      await choose(who, null, 'Undo Last Marking');
      await expect.poll(() => marks(ALONE)).toEqual(none);
      await expect.poll(marks).toEqual(start);
      await expect.poll(() => courseGrades(page)).toEqual(grades);
      await saved(page);
    }
  }
});

test('a member with only a comment for themselves on a group’s row is passed over, and their mate is marked', async ({
  page,
  database,
}) => {
  // Colin, Dec 29, 2026: a comment of the student's own always keeps them out. Today's app marks this one.
  test.skip(!IS_NEW, 'today’s app counts such a comment only on a row that is graded for each student');
  const course = await database.call('create_course', {
    p_name: `Rows ${Date.now().toString(36)}`,
    p_grade_level: '8',
  });
  const about = { p_course_id: course, p_name: 'Talk Rubric', p_style: 'standard', p_criteria: [{ name: 'Voice' }] };
  const rubric_id = await database.call('upsert_rubric', about);
  const { id: voice } = await database.only('criterion', { rubric_id, name: 'Voice' });
  const work = await database.call('create_assessment', {
    ...{ p_course_id: course, p_title: PAIRS, p_rubric_id: rubric_id },
  });
  const pair = [];
  for (const first of ['Pax', 'Quin']) {
    const who = { p_course_id: course, p_first_name: first, p_last_name: NAMES[first].split(' ')[1] };
    pair.push((await database.call('create_student_and_enroll', who)).enrollment_id);
  }
  // Written while the row was graded for each student, and there still once it is the pair's.
  const inPairs = more =>
    database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs: [pair], ...more } });
  await inPairs({ eachStudent: [voice] });
  await open(page, course);
  await openGrader(page, 'Pax');
  await grader(page).getByRole('button', { name: 'Comment on Voice' }).click();
  await grader(page)
    .getByRole('textbox', { name: `Comment on Voice for ${NAMES.Pax}` })
    .fill('You held the room.');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await saved(page);
  await inPairs({ eachStudent: [] });
  await open(page, course);

  await onTitle(page, 'Mark Blank Cells Missing');
  const status = enrollment_id => async () =>
    (await database.rows('score', { enrollment_id, assessment_id: work }))[0]?.status ?? null;
  await expect.poll(status(pair[1])).toBe('NS');
  await saved(page);
  expect(await status(pair[0])()).toBe(null);
});
