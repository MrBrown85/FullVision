// A teacher's comments on a recording that its student then sent again: they are in the new recording once it is graded, and
// the first one keeps its own (docs/plans/grader-parity.md, J37).
import { randomUUID } from 'node:crypto';
import { grader, level, openGrader } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';

const TALK = 'Recorded Talk';

/** The student's two sendings of a talk in two parts of a minute, its second part done over, with the teacher's comments on
    the first. Only a student's own page can send one, so these are written straight in. */
async function sentTwice(database, comments, title = TALK, first = 'Cleo') {
  const { rubric_id } = await database.only('assessment', { id: await database.work('Rubric Lab') });
  const made = await ask(`
    begin;
    with class as (select id from course where id = ${quoted(database.course)}),
      talk as (
        insert into assessment (course_id, title, rubric_id, date_assigned, takes_recording)
        select id, ${quoted(title)}, ${quoted(rubric_id)}, current_date - 5, true from class returning id, course_id),
      sent as (
        insert into submission (course_id, assessment_id, enrollment_id, version, state, sent_by, sent_at, created_at)
        select course_id, id, ${quoted(await database.student(first))}, n, 'sent', 'student', day, day
          from talk, (values (1, now() - interval '3 days'), (2, now() - interval '1 day')) v(n, day)
        returning id, version, course_id, assessment_id, enrollment_id, sent_at),
      parts as (
        insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime,
                                    declared_bytes, bytes, status, path, request_id, ready_at, created_at)
        select x, course_id, assessment_id, enrollment_id, p, 60000, '[[0,60000]]', array[enrollment_id], 'audio/webm',
               100, 100, 'ready', concat_ws('/', course_id, assessment_id, enrollment_id, x), gen_random_uuid(), now(), sent_at
          from sent, generate_series(1, 3) p, lateral (select md5(id::text || p)::uuid as x) made
         where version = case when p = 3 then 2 else 1 end
        returning id, position, enrollment_id),
      recordings as (
        insert into submission_recording (submission_id, course_id, parts, ms, sent_by, request_id, sent_at)
        select s.id, s.course_id,
               (select jsonb_agg(jsonb_build_object('id', p.id, 'by', p.enrollment_id, 'ms', 60000, 'keep', '[[0,60000]]'::jsonb,
                                                    'speakers', jsonb_build_array(p.enrollment_id)) order by p.position)
                  from parts p where p.position in (1, 1 + s.version)),
               120000, s.enrollment_id, gen_random_uuid(), s.sent_at
          from sent s returning submission_id),
      request as (
        insert into revision_request (course_id, assessment_id, enrollment_id, what_to_fix, first_submission_id)
        select course_id, assessment_id, enrollment_id, 'Name the source.', id from sent where version = 1 returning id)
    select json_object_agg('v' || version, id) from sent;
    commit;`);
  const { v1, v2 } = JSON.parse(made);
  await database.call('set_course_send_work', { p_course_id: database.course, p_patch: { send_work: true } });
  await database.call('save_recording_comments', { p_submission_id: v1, p_comments: comments });
  return { v1, v2 };
}

const kept = async id => {
  const rows = await ask(`select comments from recording_comments where submission_id = ${quoted(id)}`);
  return JSON.parse(rows || '[]').map(({ at, text }) => [at, text]);
};

test('comments on a recording sent again', async ({ page, database }) => {
  const [early, late] = ['Slow down', 'Which source'].map(words => `${words}, ${Date.now().toString(36)}`);
  const said = [
    { id: 'c1', at: 5000, crit: null, text: early },
    { id: 'c2', at: 70_000, crit: null, text: late },
  ];
  const { v1, v2 } = await sentTwice(database, said);
  await page.reload();
  await openGrader(page, 'Cleo Dale', TALK);
  // Its part was done over: at that part's start.
  await expect(grader(page).getByRole('textbox', { name: 'Comment at 1:00' })).toHaveValue(late);
  await level(page, 'Method', 'Proficient').click();
  await expect
    .poll(() => kept(v2))
    .toEqual([
      [5000, early],
      [60_000, late],
    ]);
  expect(await kept(v1)).toEqual([
    [5000, early],
    [70_000, late],
  ]);
});

test('comments on a recording sent again come over when its writing was commented on first', async ({
  page,
  database,
}) => {
  const early = `Slow down, ${Date.now().toString(36)}`;
  const { v2 } = await sentTwice(database, [{ id: 'c1', at: 5000, crit: null, text: early }], 'Talk and Notes', 'Ada');
  const body = quoted('{"v":1,"blocks":[{"t":"p","c":[{"x":"We saw it bend."}]}]}');
  await ask(`insert into submission_writing (submission_id, body, plain, chars)
             values (${quoted(v2)}, ${body}::jsonb, 'We saw it bend.', 15)`);
  const said = [{ id: 'w1', start: 0, end: 2, text: 'Who?' }];
  await database.call('save_writing_comments', {
    p_submission_id: v2,
    p_comments: said,
    p_base_rev: 0,
    p_idempotency_key: randomUUID(),
  });
  await page.reload();
  await openGrader(page, 'Ada Birch', 'Talk and Notes');
  await level(page, 'Method', 'Proficient').click();
  await expect.poll(() => kept(v2)).toEqual([[5000, early]]);
});

test('at the most a recording holds, a comment changed since still saves', async ({ page, database }) => {
  const full = Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, at: i * 100, crit: null, text: `Comment ${i}` }));
  const { v2 } = await sentTwice(database, full, 'Long Talk', 'Dev');
  await database.call('save_recording_comments', { p_submission_id: v2, p_comments: full });
  await page.reload();
  await openGrader(page, 'Dev Elm', 'Long Talk');
  const long = `${Date.now().toString(36)} `.padEnd(2010, 'x');
  await grader(page).getByRole('textbox', { name: 'Comment at 0:00' }).first().fill(long);
  await expect.poll(async () => (await kept(v2))[0]?.[1]).toBe(long.slice(0, 2000));
  expect(await kept(v2)).toHaveLength(300);
});
