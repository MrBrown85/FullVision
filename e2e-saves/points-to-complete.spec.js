// Work scored in points, changed to Complete/Incomplete on the Edit form: a score above 0 is Complete and a 0 is
// Incomplete. Changed the other way there is no grade until the teacher gives one. Undo, and changing it back, show every
// first score again (docs/decisions/2026-12-29-scores-when-the-scoring-changes.md).
import { cell, chooseCell, grader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

const TITLE = 'Kite in Pairs';
const item = (page, name) => page.getByRole('menuitem', { name });
const button = (page, name) => page.getByRole('button', { name, exact: true });

// Names no other class here has.
const NAMES = {
  Ada: 'Ada Ash', // scored with Bly
  Bly: 'Bly Birch',
  Cas: 'Cas Cedar', // scored with Dov, who is then graded separately with a 0
  Dov: 'Dov Dogwood',
  Eli: 'Eli Elm', // half a point, on his own
  Fay: 'Fay Fir', // scored, and Late
  Gil: 'Gil Gum', // no score
  Hal: 'Hal Hazel', // no score, and Missing
};
const FIRST = Object.keys(NAMES);
const POINTS = { Ada: 15, Bly: 15, Cas: 12, Dov: 0, Eli: 0.5, Fay: 18, Gil: null, Hal: null };
const STATUS = { Fay: 'LATE', Hal: 'NS' };
/** Worked by hand: a score above 0 is Complete, all of the one point it is out of. Missing counts as 0. (Today's app shows
    Complete for half a point too, and counts half of it.) */
const MARKS = { Ada: '✓', Bly: '✓', Cas: '✓', Dov: '✗', Eli: '✓', Fay: '✓' };
const PERCENTS = { Ada: 100, Bly: 100, Cas: 100, Dov: 0, Eli: IS_NEW ? 100 : 50, Fay: 100, Hal: 0 };

async function type(page, who, score) {
  await chooseCell(await cell(page, NAMES[who], TITLE));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

async function setStatus(page, who, name) {
  await (await cell(page, NAMES[who], TITLE)).click({ button: 'right' });
  await item(page, name).click();
}

async function openClass(page, course) {
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await expect(page.getByRole('button', { name: new RegExp(`^${TITLE}`) })).toBeVisible();
}

/** Everyone's [mark in the cell, course grade] as the Gradebook shows them. */
async function shown(page) {
  const found = {};
  for (const first of FIRST) {
    const mark = await (await cell(page, NAMES[first], TITLE)).innerText();
    const name = await page.getByRole('rowheader').filter({ hasText: NAMES[first] }).innerText();
    found[first] = [mark.replace(/\s+/g, ' ').trim(), name.match(/(\d+)%/)?.[1] ?? null];
  }
  return found;
}

/** Changes the scoring on the Edit form, which asks as it is chosen and as it is saved. */
async function change(page, course, work, scoring) {
  await page.goto(`/assignments/new?course=${course}&edit=${work}`);
  await expect(page.getByLabel('Assignment Title')).toHaveValue(TITLE);
  await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: scoring }).click();
  await button(page.getByRole('alertdialog'), 'Change the Scoring').click();
  if (scoring === 'Points') await page.getByLabel('Max Points').fill('20');
  await button(page, 'Save Changes').click();
  await button(page.getByRole('alertdialog'), 'Save Changes').click();
  await expect(button(page, 'Undo')).toBeVisible();
}

/** A class of its own with everyone in NAMES, and one piece of work for two pairs and four alone. */
async function classWith(database, scoring) {
  const course = await database.call('create_course', {
    p_name: `Kites ${Date.now().toString(36)}`,
    p_grade_level: '8',
    p_grading_system: 'both', // a percent beside each name
  });
  const about = { p_course_id: course, p_title: TITLE, ...scoring };
  const work = await database.call('create_assessment', about);
  const places = {};
  for (const first of FIRST) {
    const who = { p_course_id: course, p_first_name: first, p_last_name: NAMES[first].split(' ')[1] };
    places[first] = (await database.call('create_student_and_enroll', who)).enrollment_id;
  }
  const pairs = [
    [places.Ada, places.Bly],
    [places.Cas, places.Dov],
  ];
  await database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs } });
  /** Everyone's [score, status] as the database has it. */
  const stored = async () => {
    const found = {};
    for (const first of FIRST) {
      const [mark] = await database.rows('score', { enrollment_id: places[first], assessment_id: work });
      found[first] = [mark?.value == null ? null : Number(mark.value), mark?.status ?? null];
    }
    return found;
  };
  return { course, work, stored };
}

test('work changed from Points to Complete/Incomplete keeps who had a score', async ({ page, database }) => {
  test.slow();
  const { course, work, stored } = await classWith(database, { p_score_mode: 'points', p_max_points: 20 });
  await openClass(page, course);
  await type(page, 'Ada', 15);
  await type(page, 'Cas', 12);
  await (await cell(page, NAMES.Cas, TITLE)).click();
  await grader(page)
    .getByRole('button', { name: new RegExp(`: ${NAMES.Dov}`) })
    .click();
  await item(page, 'Grade Separately').click();
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await type(page, 'Dov', 0);
  await type(page, 'Eli', 0.5);
  await type(page, 'Fay', 18);
  await setStatus(page, 'Fay', 'Mark Late');
  await setStatus(page, 'Hal', 'Mark Missing');
  const start = Object.fromEntries(FIRST.map(first => [first, [POINTS[first], STATUS[first] ?? null]]));
  await expect.poll(stored).toEqual(start);
  await openClass(page, course);
  const before = await shown(page);
  expect(before.Ada[1]).toBe('75');

  await change(page, course, work, 'Complete/Incomplete');
  const after = async () => {
    await openClass(page, course);
    const now = await shown(page);
    for (const [first, mark] of Object.entries(MARKS)) expect(now[first][0], first).toContain(mark);
    for (const [first, percent] of Object.entries(PERCENTS)) expect(now[first][1], first).toBe(String(percent));
    expect(now.Gil[1], 'Gil').toBe(null);
  };
  await after();
  await change(page, course, work, 'Points');
  await openClass(page, course);
  expect(await shown(page)).toEqual(before);

  await change(page, course, work, 'Complete/Incomplete');
  await button(page, 'Undo').click();
  await expect(button(page, 'Undo')).toHaveCount(0);
  await openClass(page, course);
  expect(await shown(page)).toEqual(before);
  expect(await stored()).toEqual(start);
});

test('work changed from Complete/Incomplete to Points has no grade until a score is given', async ({
  page,
  database,
}) => {
  // Colin, Dec 29, 2026. Today's app made a Complete 1 point.
  test.skip(!IS_NEW, 'today’s app gives 1 point for a Complete');
  test.slow();
  const { course, work, stored } = await classWith(database, { p_score_mode: 'complete' });
  const marked = { Ada: 'Complete', Cas: 'Complete', Eli: 'Incomplete', Fay: 'Complete' };
  await openClass(page, course);
  for (const [first, name] of Object.entries(marked)) {
    await (await cell(page, NAMES[first], TITLE)).click();
    await button(grader(page), name).click();
    await button(grader(page), 'Done').click();
  }
  await setStatus(page, 'Fay', 'Mark Late');
  await expect.poll(async () => (await stored()).Fay[1]).toBe('LATE');
  const first = await shown(page);
  expect(first.Bly).toEqual(['✓', '100']);
  expect(first.Eli).toEqual(['✗', '0']);

  await change(page, course, work, 'Points');
  await openClass(page, course);
  const bare = await shown(page);
  for (const name of FIRST) {
    expect(bare[name][0], name).not.toMatch(/[\d✓✗]/);
    expect(bare[name][1], name).toBe(null);
  }
  // No grade shows, so the cells are blank ones: all but Fay, who is Late.
  await page.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click();
  await item(page, 'Mark Blank Cells Missing').click();
  const statuses = async () => Object.values(await stored()).map(([, status]) => status);
  await expect.poll(statuses).toEqual(['NS', 'NS', 'NS', 'NS', 'NS', 'LATE', 'NS', 'NS']);
  await page.getByRole('button', { name: new RegExp(`^${TITLE}`) }).click();
  await item(page, 'Undo Marking Blank Cells').click();
  await expect.poll(statuses).toEqual([null, null, null, null, null, 'LATE', null, null]);

  // The score given since then is the one that counts.
  await type(page, 'Eli', 7);
  await expect.poll(async () => (await stored()).Eli[0]).toBe(7);
  await openClass(page, course);
  expect((await shown(page)).Eli[1]).toBe('35');
  await change(page, course, work, 'Complete/Incomplete');
  await openClass(page, course);
  expect(await shown(page)).toEqual({ ...first, Eli: ['✓', '100'] });
});
