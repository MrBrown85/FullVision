// Unsubmit on a student's typed writing (docs/plans/grader-parity.md, B18): the student has it back as their draft, and the
// grade and its comments stay.
import { comment, grader, level, openGrader } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';

test('writing unsubmitted is the student’s draft again, and the grade stays', async ({ page, database }) => {
  const [words, said] = ['We saw it bend', 'Name the source'].map(each => `${each}, ${Date.now().toString(36)}`);
  const { rubric_id } = await database.only('assessment', { id: await database.work('Rubric Lab') });
  const enrollment_id = await database.student('Cleo');
  const body = JSON.stringify({ v: 1, blocks: [{ t: 'p', c: [{ x: words }] }] });
  // Only a student's own page can send writing, so it is written straight in.
  const made = await ask(`
    with work as (
        insert into assessment (course_id, title, rubric_id, date_assigned)
        values (${quoted(database.course)}, 'Typed Essay', ${quoted(rubric_id)}, current_date - 5) returning id, course_id),
      sent as (
        insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at)
        select course_id, id, ${quoted(enrollment_id)}, 'sent', 'student', now() from work returning id, assessment_id),
      writing as (
        insert into submission_writing (submission_id, body, plain, chars)
        select id, ${quoted(body)}::jsonb, ${quoted(words)}, length(${quoted(words)}) from sent)
    select json_build_object('sub', id, 'assessment_id', assessment_id) from sent;`);
  const { sub, assessment_id } = JSON.parse(made);
  await database.call('set_course_send_work', { p_course_id: database.course, p_patch: { send_work: true } });
  const holds = { enrollment_id, assessment_id };
  const mark = async () => [
    (await database.rows('rubric_score', holds)).map(({ value }) => value),
    (await database.rows('score', holds)).map(each => each.comment),
  ];

  await page.reload();
  await openGrader(page, 'Cleo Dale', 'Typed Essay');
  await level(page, 'Method', 'Proficient').click();
  await comment(page).fill(said);
  await expect.poll(mark).toEqual([[3], [said]]);
  await grader(page).getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Unsubmit' }).click();
  const box = page.getByRole('alertdialog');
  await box.getByRole('button', { name: 'Unsubmit' }).click();
  const draft = () =>
    ask(`select plain from writing_draft where enrollment_id = ${quoted(enrollment_id)}
    and assessment_id = ${quoted(assessment_id)}`);
  await expect.poll(draft).toBe(words);
  expect(await mark()).toEqual([[3], [said]]);
});
