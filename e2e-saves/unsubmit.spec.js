// Unsubmit on a student's typed writing (docs/plans/grader-parity.md, B18): the student has it back as their draft, and the
// level and Overall Comment stay. Comments pinned to the writing go for good, and the question says so.
import { comment, grader, level, openGrader } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';

for (const [first, last, pins] of [
  ['Cleo', 'Dale', 1],
  ['Ben', 'Cedar', 0],
])
  test(`writing with ${pins ? 'a comment' : 'no comments'} pinned to it, unsubmitted`, async ({ page, database }) => {
    const title = `Typed Essay ${first}`;
    const [words, said] = ['We saw it bend', 'Name the source'].map(each => `${each}, ${Date.now().toString(36)}`);
    const { rubric_id } = await database.only('assessment', { id: await database.work('Rubric Lab') });
    const enrollment_id = await database.student(first);
    const body = JSON.stringify({ v: 1, blocks: [{ t: 'p', c: [{ x: words }] }] });
    // Only a student's own page can send writing, so it is written straight in.
    const made = await ask(`
    with work as (
        insert into assessment (course_id, title, rubric_id, date_assigned)
        values (${quoted(database.course)}, ${quoted(title)}, ${quoted(rubric_id)}, current_date - 5) returning id, course_id),
      sent as (
        insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at)
        select course_id, id, ${quoted(enrollment_id)}, 'sent', 'student', now() from work returning id, assessment_id),
      writing as (
        insert into submission_writing (submission_id, body, plain, chars)
        select id, ${quoted(body)}::jsonb, ${quoted(words)}, length(${quoted(words)}) from sent)
    select json_build_object('sub', id, 'assessment_id', assessment_id) from sent;`);
    const { sub, assessment_id } = JSON.parse(made);
    await database.call('set_course_send_work', { p_course_id: database.course, p_patch: { send_work: true } });
    const pin = { id: 'p1', start: 0, end: 5, text: said };
    if (pins) await database.call('save_writing_comments', { p_submission_id: sub, p_comments: [pin], p_base_rev: 0 });
    const pinned = async () =>
      Number(await ask(`select count(*) from writing_comments where submission_id = ${quoted(sub)}`));
    expect(await pinned()).toBe(pins);
    const holds = { enrollment_id, assessment_id };
    const mark = async () => [
      (await database.rows('rubric_score', holds)).map(({ value }) => value),
      (await database.rows('score', holds)).map(each => each.comment),
    ];

    await page.reload();
    await openGrader(page, `${first} ${last}`, title);
    await level(page, 'Method', 'Proficient').click();
    await comment(page).fill(said);
    await expect.poll(mark).toEqual([[3], [said]]);
    await grader(page).getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Unsubmit' }).click();
    const box = page.getByRole('alertdialog');
    // What it says stays and goes is what does.
    await expect(box).toContainText(
      `${first}’s writing on ${title} goes back to them as a draft, and they can send it again. Their grade and ` +
        (pins
          ? 'Overall Comment stay. Your comments on the writing are deleted and can’t come back.'
          : 'your comments stay.'),
    );
    await box.getByRole('button', { name: 'Unsubmit' }).click();
    const draft = () =>
      ask(`select plain from writing_draft where enrollment_id = ${quoted(enrollment_id)}
    and assessment_id = ${quoted(assessment_id)}`);
    await expect.poll(draft).toBe(words);
    expect(await mark()).toEqual([[3], [said]]);
    expect(await pinned()).toBe(0);
  });
