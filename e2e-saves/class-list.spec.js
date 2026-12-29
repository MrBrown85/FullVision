// Importing a class list from Class Settings, each student read back from the database. The rules are docs/plans/
// class-settings-parity.md's, named by their lines. Each test has a class of its own: every other test's has four students.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const HEADINGS = 'Last Name,First Name,Preferred Name,Pronouns,Student Number,Date of Birth,Designations';
const tab = page => page.getByRole('tabpanel');
const button = (page, name) => tab(page).getByRole('button', { name, exact: true });

/** A class with a quiz out of 10 and these students, [first, last, number, score], open at its Students. */
async function classOf(page, database, name, students) {
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const work = { p_course_id: course, p_title: 'First Quiz', p_score_mode: 'points', p_max_points: 10 };
  const quiz = await database.call('create_assessment', work);
  for (const [p_first_name, p_last_name, p_student_number, p_value] of students) {
    const named = {
      p_first_name,
      p_last_name,
      p_student_number,
      p_preferred_name: 'Kept',
      p_date_of_birth: '2012-01-02',
    };
    const { enrollment_id } = await database.call('create_student_and_enroll', { p_course_id: course, ...named });
    await database.call('upsert_score', { p_enrollment_id: enrollment_id, p_assessment_id: quiz, p_value });
  }
  await page.goto(`/class-settings?course=${course}&manage=students`);
  return { course, quiz };
}

async function choose(page, rows) {
  await button(page, 'Import Roster').click();
  const buffer = Buffer.from([HEADINGS, ...rows].join('\n'));
  await tab(page).locator('input[type=file]').setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer });
}

/** Everyone ever put in the class, by student number, with their score on its quiz. */
async function classNow(database, { course, quiz }) {
  const found = {};
  for (const { id, student_id, designations, withdrawn_at } of await database.rows('enrollment', {
    course_id: course,
  })) {
    const who = await database.only('student', { id: student_id });
    const [score] = await database.rows('score', { enrollment_id: id, assessment_id: quiz });
    const { first_name, last_name, preferred_name, pronouns, date_of_birth, student_number } = who;
    const details = [`${first_name} ${last_name}`, preferred_name, pronouns, date_of_birth, designations.join()];
    // One number twice is one student added twice.
    (found[student_number] ??= []).push([...details, withdrawn_at ? 'withdrawn' : 'in class', score?.value ?? null]);
  }
  return found;
}

test('a class list adds, renames and withdraws who is ticked, every score stays with its student, and a save sent twice adds one student (G14-G18)', async ({
  page,
  database,
  saves,
}) => {
  const place = await classOf(page, database, 'Class List', [
    ['Gita', 'Fern', '9100001', 7],
    ['Hugo', 'Gale', '9100002', 5],
    ['Iris', 'Hall', '9100003', 6],
  ]);
  // The new student is added, and the answer is lost on its way back: the app sends it again.
  let tries = 0;
  saves.onSave = async ({ name, route, land }) => {
    const tell = await land();
    if (name === 'create_student_and_enroll' && ++tries === 1) return route.abort('connectionreset');
    await tell();
  };
  // Gita has a new name, pronouns, and two blanks. Hugo and Iris are not in the file.
  await choose(page, ['Fern-Ray,Geeta,,she/her,9100001,,', 'Ives,Jonah,Jo,he/him,9100004,2012-05-15,Q']);
  const withdraw = tab(page).getByRole('checkbox', { name: /· Withdraw from this class/ });
  await withdraw.and(page.getByRole('checkbox', { name: 'Hugo Gale' })).check();
  await button(page, 'Save Changes').click();
  await expect.poll(() => tries, { timeout: 45_000 }).toBeGreaterThan(1);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached({ timeout: 45_000 });
  expect(await classNow(database, place)).toEqual({
    9100001: [['Geeta Fern-Ray', 'Kept', 'she/her', '2012-01-02', '', 'in class', 7]],
    9100002: [['Hugo Gale', 'Kept', null, '2012-01-02', '', 'withdrawn', 5]],
    9100003: [['Iris Hall', 'Kept', null, '2012-01-02', '', 'in class', 6]],
    9100004: [['Jonah Ives', 'Jo', 'he/him', '2012-05-15', 'Q', 'in class', null]],
  });
});

test('a score typed for a student just imported is theirs, before the database has them', async ({
  page,
  database,
  saves,
}) => {
  const place = await classOf(page, database, 'Class List Marks', [['Kaya', 'Lund', '9200001', 4]]);
  const held = [];
  saves.onSave = async ({ name, land }) => {
    if (name === 'create_student_and_enroll') await new Promise(resolve => held.push(resolve));
    await (
      await land()
    )();
  };
  await choose(page, ['Lund,Kaya,,,9200001,,', 'Moss,Liam,,,9200002,2012-05-15,', 'Nash,Mina,,,9200003,2012-05-16,']);
  await button(page, 'Save Changes').click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(place.course);
  for (const [who, score] of [
    ['Mina Nash', '9'],
    ['Liam Moss', '3'],
  ]) {
    await chooseCell(await cell(page, who, 'First Quiz'));
    await page.keyboard.type(score);
    await page.keyboard.press('Enter');
  }
  expect(saves.sent.some(({ name }) => name === 'upsert_score')).toBe(false);
  saves.onSave = null;
  for (const go of held) go();
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached({ timeout: 45_000 });
  const marks = Object.values(await classNow(database, place)).map(rows => rows.map(row => [row[0], row.at(-1)]));
  expect(marks).toEqual([[['Kaya Lund', 4]], [['Liam Moss', 3]], [['Mina Nash', 9]]]);
});
