// Marks made with no internet. Each test has a class of its own, works the app's own screens, and reads the database once
// the connection is back. The rule for two devices is docs/decisions/2026-12-18-newer-mark-wins.md.
import { cell, chooseCell, comment, grader, openGrader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const QUIZ = 'First Quiz';
const saved = page => page.getByRole('button', { name: 'All changes saved' });

/** A class with a quiz out of 20 and these students, [first, last, score or null], open at its Gradebook. */
async function classOf(page, database, name, students) {
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const work = { p_course_id: course, p_title: QUIZ, p_score_mode: 'points', p_max_points: 20 };
  const quiz = await database.call('create_assessment', work);
  const places = {};
  for (const [p_first_name, p_last_name, p_value] of students) {
    const who = { p_course_id: course, p_first_name, p_last_name };
    const { enrollment_id } = await database.call('create_student_and_enroll', who);
    if (p_value !== null)
      await database.call('upsert_score', { p_enrollment_id: enrollment_id, p_assessment_id: quiz, p_value });
    places[p_first_name] = enrollment_id;
  }
  /** Every mark on the quiz as the database has it: [score, status, comment]. */
  const marks = async () => {
    const found = {};
    for (const [first, enrollment_id] of Object.entries(places)) {
      const [score] = await database.rows('score', { enrollment_id, assessment_id: quiz });
      found[first] = [score?.value ?? null, score?.status ?? null, score?.comment ?? null];
    }
    return found;
  };
  await open(page, course);
  return { course, marks };
}

async function open(page, course) {
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await expect(page.getByRole('button', { name: /^First Quiz/ })).toBeVisible();
}

async function type(page, who, score) {
  await chooseCell(await cell(page, who, QUIZ));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

test('marks made with no internet all land, though the app was closed before it came back', async ({
  page,
  database,
}) => {
  const words = `Kept offline ${Date.now().toString(36)}`;
  const before = { Alma: [null, null, null], Boyd: [5, null, null], Cass: [6, null, null], Dina: [7, null, null] };
  const { marks } = await classOf(page, database, 'Offline Marks', [
    ['Alma', 'Ashe', null],
    ['Boyd', 'Beck', 5],
    ['Cass', 'Cole', 6],
    ['Dina', 'Drew', 7],
  ]);
  const context = page.context();
  await context.setOffline(true);
  await type(page, 'Alma Ashe', 11);
  // Changed twice: the last one counts.
  await type(page, 'Boyd Beck', 12);
  await type(page, 'Boyd Beck', 13);
  await (await cell(page, 'Cass Cole', QUIZ)).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Mark Missing' }).click();
  await openGrader(page, 'Dina Drew', QUIZ);
  await comment(page).fill(words);
  await grader(page).getByRole('button', { name: 'Done' }).click();
  expect(await marks()).toEqual(before);
  await page.close();

  await context.setOffline(false);
  const later = await context.newPage();
  await later.goto('/dashboard');
  // NS is Missing, as the database keeps it.
  const after = { Alma: [11, null, null], Boyd: [13, null, null], Cass: [6, 'NS', null], Dina: [7, null, words] };
  await expect.poll(marks, { timeout: 45_000 }).toEqual(after);
});

test('a mark typed just as the app closes is kept', async ({ page, database }) => {
  const { marks } = await classOf(page, database, 'Closed at Once', [['Gwen', 'Hale', 4]]);
  const context = page.context();
  await context.setOffline(true);
  // The app is gone before the browser has finished writing: from here on, no write of a new row ends.
  await page.evaluate(() => {
    const { add } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.add = function (...row) {
      const hold = () => (this.count().onsuccess = hold);
      const written = add.apply(this, row);
      hold();
      return written;
    };
  });
  await type(page, 'Gwen Hale', 17);
  await page.close();

  await context.setOffline(false);
  const later = await context.newPage();
  await later.goto('/dashboard');
  await expect.poll(marks, { timeout: 45_000 }).toEqual({ Gwen: [17, null, null] });
});

test('a mark made offline replaces an older one from another device, and never a newer one', async ({
  page,
  database,
  otherDevice,
}) => {
  await page.clock.install();
  const { course, marks } = await classOf(page, database, 'Offline Two Devices', [
    ['Enzo', 'Ford', null],
    ['Faye', 'Gray', null],
  ]);
  const laptop = await otherDevice();
  await open(laptop, course);
  await type(laptop, 'Enzo Ford', 8);
  await expect.poll(async () => (await marks()).Enzo[0]).toBe(8);
  await page.context().setOffline(true);
  await type(page, 'Faye Gray', 9);
  await page.clock.fastForward('01:00'); // the marks below are plainly later: a save never takes that long to arrive
  await type(page, 'Enzo Ford', 14);
  await type(laptop, 'Faye Gray', 17);
  await expect.poll(async () => (await marks()).Faye[0]).toBe(17);

  await page.context().setOffline(false);
  await expect.poll(async () => (await marks()).Enzo[0], { timeout: 45_000 }).toBe(14);
  await expect(saved(page)).toBeAttached({ timeout: 45_000 });
  expect(await marks()).toEqual({ Enzo: [14, null, null], Faye: [17, null, null] });
});

test('an assignment made with no internet lands with the scores typed on it', async ({ page, database }) => {
  const { course } = await classOf(page, database, 'Offline Assignment', [
    ['Gwen', 'Gale', null],
    ['Hugo', 'Hart', null],
  ]);
  const title = `Made Offline ${Date.now().toString(36)}`;
  // The form's own code is on the device from the first visit.
  await page.getByRole('link', { name: 'Assignments', exact: true }).click();
  await page.getByRole('link', { name: 'New Assessment', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Assignment Title' })).toBeVisible();
  const context = page.context();
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Assignment Title' }).fill(title);
  await page.getByRole('button', { name: '25', exact: true }).click();
  await page.getByRole('button', { name: 'Create Assessment', exact: true }).click();
  await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
  await chooseCell(await cell(page, 'Gwen Gale', title));
  await page.keyboard.type('17');
  await page.keyboard.press('Enter');
  await page.keyboard.type('9');
  await page.keyboard.press('Enter');
  expect(await database.rows('assessment', { course_id: course, title })).toEqual([]);
  await page.close();

  await context.setOffline(false);
  const later = await context.newPage();
  await later.goto('/dashboard');
  const scores = async () => {
    const made = await database.rows('assessment', { course_id: course, title });
    if (made.length !== 1) return made.length;
    return (await database.rows('score', { assessment_id: made[0].id })).map(({ value }) => value).sort();
  };
  await expect.poll(scores, { timeout: 45_000 }).toEqual([17, 9]);
});
