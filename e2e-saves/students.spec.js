// Taking a student out of a class, putting them back and deleting them for good, each read back from the database. The
// rule is docs/DECISIONS.md's "Students are removed by withdrawal, not deletion". Each test has classes of its own.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const QUIZ = 'First Quiz';
const saved = page => page.getByRole('button', { name: 'All changes saved' });
const question = page => page.getByRole('alertdialog');

/** A class with a quiz out of 20, and `enrol` to put a student in it with a score and a comment. */
async function classOf(database, name) {
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const work = { p_course_id: course, p_title: QUIZ, p_score_mode: 'points', p_max_points: 20 };
  const quiz = await database.call('create_assessment', work);
  const enrol = async (who, p_value, p_comment) => {
    const made = await database.call('create_student_and_enroll', { p_course_id: course, ...who });
    const at = { p_enrollment_id: made.enrollment_id, p_assessment_id: quiz };
    await database.call('upsert_score', { ...at, p_value });
    await database.call('save_score_comment', { ...at, p_comment });
    return made;
  };
  return { course, enrol };
}

const named = (p_first_name, p_last_name) => ({ p_first_name, p_last_name });

/** What the database holds of one place in a class: whether they are in it, their score and its comment. Null when the
    place itself is gone. */
async function placeNow(database, { enrollment_id }) {
  const [place] = await database.rows('enrollment', { id: enrollment_id });
  const [score] = await database.rows('score', { enrollment_id });
  if (!place) return score ? 'a score with no student' : null;
  return [place.withdrawn_at ? 'withdrawn' : 'in class', score?.value ?? null, score?.comment ?? null];
}

async function withdraw(page, who) {
  await page.getByRole('button', { name: `More for ${who}` }).click();
  await page.getByRole('menuitem', { name: 'Withdraw' }).click();
  await question(page).getByRole('button', { name: 'Withdraw' }).click();
}

test('a withdrawn student keeps every mark, one still on its way included, and Re-enrol brings them back with it', async ({
  page,
  database,
  saves,
}) => {
  const { course, enrol } = await classOf(database, 'Withdraw and Return');
  const gwen = await enrol(named('Gwen', 'Holt'), 7, 'Words for Gwen');
  const hank = await enrol(named('Hank', 'Iver'), 8, 'Words for Hank');
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  // Gwen's new score is slow, and she is withdrawn before it is in.
  let go;
  const held = new Promise(resolve => (go = resolve));
  saves.onSave = async ({ name, land }) => {
    if (name === 'upsert_score') await held;
    await (
      await land()
    )();
  };
  await chooseCell(await cell(page, 'Gwen Holt', QUIZ));
  await page.keyboard.type('16');
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.locator('main').getByRole('link', { name: 'Class Settings', exact: true }).click();
  await page.getByRole('tab', { name: /^Students/ }).click();
  await withdraw(page, 'Gwen Holt');
  go();
  await expect.poll(() => placeNow(database, gwen)).toEqual(['withdrawn', 16, 'Words for Gwen']);
  await expect(saved(page)).toBeAttached();

  // The app is opened again, so what it knows of her is what the database says.
  await page.goto(`/class-settings?course=${course}&manage=students`);
  const left = page.getByRole('region', { name: 'Withdrawn (1)' });
  await left.getByRole('button', { name: 'Re-enrol' }).click();
  await expect.poll(async () => (await placeNow(database, gwen))[0]).toBe('in class');
  await expect(saved(page)).toBeAttached();
  expect(await placeNow(database, gwen)).toEqual(['in class', 16, 'Words for Gwen']);
  expect(await placeNow(database, hank)).toEqual(['in class', 8, 'Words for Hank']);
});

test('Delete Permanently takes one student from one class: their other class, and everyone else, keep every mark', async ({
  page,
  database,
}) => {
  const [first, second] = [await classOf(database, 'Delete Here'), await classOf(database, 'Kept There')];
  const ines = await first.enrol(named('Ines', 'Jude'), 9, 'Words for Ines');
  const joel = await first.enrol(named('Joel', 'Kerr'), 10, 'Words for Joel');
  const same = { p_existing_student_id: ines.student_id, ...named('Ines', 'Jude') };
  const elsewhere = await second.enrol(same, 11, 'Other class');
  const seen = { p_course_id: first.course, p_body: 'Both worked well' };
  const both = await database.call('create_observation', {
    ...seen,
    p_enrollment_ids: [ines.enrollment_id, joel.enrollment_id],
  });
  await page.goto(`/class-settings?course=${first.course}&manage=students`);
  await withdraw(page, 'Ines Jude');
  await page.getByRole('button', { name: 'Delete Permanently…', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete Permanently', exact: true }).click();

  await expect.poll(() => placeNow(database, ines)).toBe(null);
  await expect(saved(page)).toBeAttached();
  expect(await placeNow(database, elsewhere)).toEqual(['in class', 11, 'Other class']);
  expect(await placeNow(database, joel)).toEqual(['in class', 10, 'Words for Joel']);
  const about = await database.rows('observation_student', { observation_id: both.id ?? both });
  expect(about.map(({ enrollment_id }) => enrollment_id)).toEqual([joel.enrollment_id]);
});
