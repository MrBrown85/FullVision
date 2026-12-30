// The clock is stopped. Each kind of save an old app can send is brought over once, with what it says, and an old photo waits for
// its file without showing empty to anyone. Sent twice, or looked at again, nothing doubles.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { begin, full, onNew, TEACHER } from './deleting.mjs';

let stop = () => {};
/** The class's things, by what they are. */
let its = {};

const late = async () => {
  await ask('call fv_move.late_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
};
const onToday = call => askAs(TEACHER, `select public.${call}`);
const key = () => randomUUID();
const left = () =>
  ask(
    `select string_agg(thing || ' ' || part || ': ' || why, ', ' order by thing, part, why) from fv_move.left_there where done_at is null`,
  );
/** How many of each thing the class has, with marks and hand-ins. */
const counts = () =>
  ask(`select string_agg(t.thing || ' ' || (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from fv.%I where class_id = %L', t.thing, '${full}'), false, true, '')))[1]::text, chr(10) order by t.thing)
    from (select distinct thing from fv.field where thing <> 'person' union values ('mark_part'), ('mark_line'), ('card'), ('mark_return')) t (thing)`);

before(async () => {
  stop = await begin();
  // A student has asked about more than one piece.
  await ask(`insert into public.feedback_reflection (course_id, assessment_id, enrollment_id, makes_sense, question, sent_at)
    select e.course_id, a.id, e.id, 'yes', 'Why this?', now() from public.enrollment e join public.assessment a on a.course_id = e.course_id
     where e.course_id = '${full}' and e.withdrawn_at is null and a.title in ('Alpha Lab', 'Alpha Quiz')`);
  await late();
  its = JSON.parse(
    await ask(`select jsonb_build_object(
      'student', (select id from public.enrollment where course_id = '${full}' and withdrawn_at is null limit 1),
      'person', (select student_id from public.enrollment where course_id = '${full}' and withdrawn_at is null limit 1),
      'section', (select s.id from public.section s where s.course_id = '${full}' and s.removed_at is null limit 1),
      'subject', (select id from public.subject where course_id = '${full}' limit 1),
      'category', (select id from public.category where course_id = '${full}' limit 1),
      'form', (select id from public.questionnaire where course_id = '${full}' limit 1),
      'bulletin', (select id from public.bulletin where course_id = '${full}' and posted_at is not null limit 1),
      'note', (select o.id from public.observation o where o.course_id = '${full}' and o.follow_up_of is null limit 1),
      'feedback', (select f.id from public.feedback_reflection f join public.assessment a on a.id = f.assessment_id where f.course_id = '${full}' and a.title = 'Alpha Lab'),
      'other', (select f.id from public.feedback_reflection f join public.assessment a on a.id = f.assessment_id where f.course_id = '${full}' and a.title = 'Alpha Quiz'),
      'marks', (select m.working->'marks' from public.markup m where m.course_id = '${full}' limit 1),
      'team', (select id from public.assessment_team where course_id = '${full}' limit 1),
      'request', (select id from public.revision_request where course_id = '${full}' limit 1),
      'page', (select m.file_id from public.markup m where m.course_id = '${full}' limit 1),
      'sent', (select w.submission_id from public.writing_comments w join public.submission s on s.id = w.submission_id where s.course_id = '${full}' limit 1),
      'comments', (select w.working->'comments' from public.writing_comments w join public.submission s on s.id = w.submission_id where s.course_id = '${full}' limit 1),
      'starter', (select id from public.observation_template where teacher_id = '${TEACHER}' limit 1),
      'sentence', (select id from public.comment_template where teacher_id = '${TEACHER}' limit 1),
      'try', (select t.id from public.quiz_attempt t join public.assessment a on a.id = t.assessment_id where a.course_id = '${full}' and t.sent_at is not null limit 1),
      'question', (select q.id from public.quiz_question q join public.assessment a on a.id = q.assessment_id where a.course_id = '${full}' and q.kind = 'text' limit 1),
      'criterion', (select c.id from public.criterion c join public.rubric r on r.id = c.rubric_id where r.course_id = '${full}' and r.deleted_at is null and r.scale is null limit 1),
      'check', (select k.id from public.criterion_check k join public.criterion c on c.id = k.criterion_id join public.rubric r on r.id = c.rubric_id where r.course_id = '${full}' and r.deleted_at is null limit 1),
      'tag', (select x.tag_id from public.assessment_tag x join public.assessment a on a.id = x.assessment_id where a.course_id = '${full}' and a.title = 'Alpha Skill' limit 1))
      || (select jsonb_object_agg(replace(title, 'Alpha ', ''), id) from public.assessment where course_id = '${full}' and deleted_at is null)`),
  );
});
after(() => stop());

/** Each: what it is, what the old app sends, what the new side is asked, and what it should say. */
const saves = () => {
  const { student: s, Quiz: points, Skill: skill, Lab: lab, Reading: reading } = its;
  const mark = (work, part, more = 'true') =>
    `select fv.mark_put(m) from fv.mark_part m where student_id = '${s}' and assessment_id = '${work}' and part = '${part}' and ${more}`;
  const row = (thing, what, where) =>
    `select ${what} from fv.${thing} where class_id = '${full}' and gone_at is null and ${where}`;
  const day = '2027-01-29';
  return [
    ['a score', `upsert_score('${s}', '${points}', 6.5, null)`, mark(points, 'score'), '{"outOf": 12, "points": 6.5}'],
    ['a status', `set_score_status('${s}', '${skill}', 'NS')`, mark(skill, 'status'), '"missing"'],
    ['a comment', `save_score_comment('${s}', '${lab}', 'Said late')`, mark(lab, 'comment'), '"Said late"'],
    [
      'a level on a competency',
      `upsert_tag_score('${s}', '${skill}', '${its.tag}', 2, 1::smallint, null)`,
      mark(skill, 'level', `competency_id = '${its.tag}'`),
      '{"sign": 1, "level": 2}',
    ],
    [
      'a level on a rubric',
      `upsert_rubric_score('${s}', '${lab}', '${its.criterion}', 4, null, 'On the row', null)`,
      mark(lab, 'level', `criterion_id = '${its.criterion}'`),
      '{"sign": 0, "level": 4}',
    ],
    [
      'a tick taken off',
      `set_rubric_check('${s}', '${lab}', '${its.check}', false)`,
      mark(lab, 'tick', `checkbox_id = '${its.check}' and is_on`),
      '',
    ],
    [
      'a note for the report',
      `save_score_report_note('${s}', '${lab}', 'For the report', '${key()}')`,
      mark(lab, 'note'),
      '"For the report"',
    ],
    [
      'a reading score',
      `upsert_dibels_score('${s}', '${reading}', 'boy', 61, 2, 10, 1)`,
      mark(reading, 'reading', `period = 'start'`),
      '[61, 2, 10, 1]',
    ],
    [
      'a quiz answer reviewed',
      `review_quiz_answer('${its.try}', '${its.question}', 'changed', 1, '${key()}')`,
      mark(points, 'review', `question_id = '${its.question}'`),
      '{"points": 1, "reason": "changed"}',
    ],
    [
      'a report’s words',
      `save_term_rating('${s}', 2, '{"narrative_html": "Written late"}'::jsonb)`,
      `select words from fv.report where student_id = '${s}' and report = 2`,
      'Written late',
    ],
    [
      'absences',
      `save_term_attendance('${s}', 3, 4, 5)`,
      `select absences || ' ' || lates from fv.report where student_id = '${s}' and report = 3`,
      '4 5',
    ],
    [
      'a new observation',
      `create_observation('${full}', 'Seen late', null, null, null, array['${s}']::uuid[], null, null, '${key()}')`,
      row('observation', 'words', `words = 'Seen late'`),
      'Seen late',
    ],
    [
      'an observation changed',
      `update_observation('${its.note}', '{"body": "Put another way"}', null, null, null)`,
      row('observation', 'words', `words = 'Put another way'`),
      'Put another way',
    ],
    [
      'what followed it',
      `create_observation_follow_up('${its.note}', 'Phoned home', 'called_home', '${key()}')`,
      row('followup', 'words', `words = 'Phoned home'`),
      'Phoned home',
    ],
    [
      'a goal',
      `upsert_goal('${s}', '${its.section}', 'Read more')`,
      `select goal->>'words' from fv.progress where student_id = '${s}' and goal->>'words' = 'Read more'`,
      'Read more',
    ],
    [
      'a core competency',
      `upsert_core_self_assessment('${s}', 'COM', 'T2', 2, 'I talk', 'Listen')`,
      `select com->>'words' from fv.selfassessment where student_id = '${s}' and term = 2`,
      'I talk',
    ],
    [
      'a note on a student',
      `set_student_note('${s}', 'Sits at the front', '${key()}')`,
      `select note from fv.student where id = '${s}'`,
      'Sits at the front',
    ],
    [
      'a new student',
      `create_student_and_enroll('${full}', 'Cam', 'Late', p_idempotency_key => '${key()}')`,
      `select p.first_name || ' ' || p.last_name from fv.student s join fv.person p on p.id = s.person_id where s.class_id = '${full}' and p.last_name = 'Late'`,
      'Cam Late',
    ],
    [
      'a name',
      `update_student('${its.person}', '{"preferred_name": "Addy"}')`,
      `select preferred_name from fv.person where id = '${its.person}'`,
      'Addy',
    ],
    [
      'new work',
      `create_assessment('${full}', 'Made late', '${its.category}', p_score_mode => 'points', p_max_points => 20, p_due_date => '${day}', p_idempotency_key => '${key()}')`,
      row('assessment', `title || ' ' || max_points || ' ' || due`, `title = 'Made late'`),
      `Made late 20 ${day}`,
    ],
    [
      'work changed',
      `update_assessment('${lab}', '{"title": "Lab, renamed"}', null)`,
      `select title from fv.assessment where id = '${lab}'`,
      'Lab, renamed',
    ],
    [
      'a link on it',
      `add_assessment_link('${lab}', 'https://example.test/late', 'A late link', '${key()}')`,
      row('file', 'url', `title = 'A late link'`),
      'https://example.test/late',
    ],
    [
      'a category',
      `upsert_category('${its.category}', '${full}', 'Tests, renamed', 100, 0, '${key()}')`,
      `select name || ' ' || weight from fv.category where id = '${its.category}'`,
      'Tests, renamed 100',
    ],
    [
      'a unit',
      `upsert_module(null, '${full}', 'A late unit', '#336699', 5, '${key()}')`,
      row('unit', 'name', `name = 'A late unit'`),
      'A late unit',
    ],
    [
      'a competency',
      `upsert_tag(null, '${its.section}', 'A late one', 'L1', 'I can be late', 9, '${key()}')`,
      row('competency', 'name', `code = 'L1'`),
      'A late one',
    ],
    [
      'a rubric',
      `upsert_rubric(null, '${full}', 'A late rubric', '[{"name": "Row", "level_3_descriptor": "Meets"}]', null, '${key()}', 'advanced')`,
      row('rubric', 'name', `name = 'A late rubric'`),
      'A late rubric',
    ],
    [
      'a day with no school',
      `set_no_school_day('${full}', '${day}', true, '{}', '[]', '${key()}')`,
      `select day from fv.noschool where class_id = '${full}' and day = '${day}' and gone_at is null`,
      day,
    ],
    [
      'a bulletin',
      `post_bulletin('${full}', '{"kind": "announcement", "body": "Posted late"}', null, '${key()}')`,
      row('bulletin', 'words', `words = 'Posted late'`),
      'Posted late',
    ],
    [
      'a bulletin changed',
      `edit_bulletin('${its.bulletin}', '{"body": "Room 14"}', '${key()}')`,
      `select words from fv.bulletin where id = '${its.bulletin}'`,
      'Room 14',
    ],
    [
      'a reminder',
      `show_bulletin_again('${its.bulletin}', '${key()}')`,
      `select count(*) from fv.reminder where bulletin_id = '${its.bulletin}' and student_id is null and created_at > now() - interval '5 minutes'`,
      '1',
    ],
    [
      'a form',
      `upsert_questionnaire('${full}', 'custom', 'A late form', p_questions => '[{"prompt": "Why late?", "kind": "text"}]', p_idempotency_key => '${key()}')`,
      `select f.title || ' ' || a.words from fv.form f join fv.ask a on a.form_id = f.id where f.class_id = '${full}' and f.title = 'A late form'`,
      'A late form Why late?',
    ],
    [
      'a form turned off',
      `set_questionnaire_on('${its.form}', false, '${key()}')`,
      `select is_on from fv.form where id = '${its.form}'`,
      'f',
    ],
    [
      'an answer to a student',
      `answer_reflection('${its.feedback}', 'Answered late', '${key()}')`,
      `select answer->>'words' from fv.feedback where id = '${its.feedback}'`,
      'Answered late',
    ],
    [
      'a page turned',
      `rotate_submission_page('${its.page}', 270, '${key()}')`,
      `select rotation from fv.file where id = '${its.page}'`,
      '270',
    ],
    [
      'a mark on a page',
      `save_markup('${its.page}', ${quoted(JSON.stringify({ v: 1, marks: [...its.marks, { id: 'late1', type: 'note', x: 0.2, y: 0.2, text: 'Pinned late' }] }))}, null, '${key()}')`,
      row('markup', `put->>'text'`, `put->>'text' = 'Pinned late'`),
      'Pinned late',
    ],
    [
      'a comment on writing',
      `save_writing_comments('${its.sent}', ${quoted(JSON.stringify([...its.comments, { id: 'late2', start: 0, end: 3, text: 'Reads well' }]))}, null, '${key()}')`,
      row('markup', `put->>'text'`, `put->>'text' = 'Reads well'`),
      'Reads well',
    ],
    [
      'a report printed',
      `create_report_issue('${full}', 2, 'Term 2', 'letter', null, '[{"enrollment_id": "${s}", "html": "Printed late", "hash": "h2"}]', '${key()}')`,
      `select pages from fv.printed where student_id = '${s}' and report = 2`,
      'Printed late',
    ],
    [
      'a class setting',
      `update_course('${full}', '{"description": "Said late"}', '${key()}')`,
      `select description from fv.class where id = '${full}'`,
      'Said late',
    ],
    [
      'a starter',
      `upsert_observation_template(null, '${full}', 'A late starter', 'strength', null, 3, '${key()}')`,
      `select words from fv.starter where class_id = '${TEACHER}' and words = 'A late starter'`,
      'A late starter',
    ],
    [
      'a sentence',
      `save_comment_template('A late sentence', '[]', '{}', '${its.sentence}', 3, '${key()}')`,
      `select words from fv.sentence where id = '${its.sentence}'`,
      'A late sentence',
    ],
    [
      'a wording',
      `save_competency_descriptors('[{"key": "Alpha competency", "level": 3, "text": "In other words"}]')`,
      `select words from fv.wording where class_id = '${TEACHER}' and level = 3`,
      'In other words',
    ],
    [
      'paper handed in',
      `mark_handed_in_paper('${points}', array['${s}']::uuid[], '${key()}')`,
      `select on_paper from fv.handin where student_id = '${s}' and assessment_id = '${points}'`,
      't',
    ],
    [
      'a Return',
      `return_work('${lab}', array['${s}']::uuid[], '${key()}')`,
      `select given::text like '%Said late%' from fv.mark_return where student_id = '${s}' and assessment_id = '${lab}'`,
      't',
    ],
  ];
};

test('each kind of save lands once, with what it says, and once more changes nothing', async t => {
  const wrong = [];
  const all = saves();
  for (const [name, call, asked, says] of all) {
    // Each by itself, so one that shows no sign of itself is found out.
    const failed = await onToday(call).then(
      () => '',
      error => `today’s side refused it: ${error.message.slice(0, 300)}`,
    );
    if (failed) {
      wrong.push(`${name}: ${failed}`);
      continue;
    }
    await late();
    const said = await ask(asked);
    if (said !== says) wrong.push(`${name}: ${said || 'nothing'}, not ${says}`);
  }
  assert.deepEqual(wrong, []);
  const once = await counts();
  await ask('update fv_move.watch set seen = null');
  await late();
  assert.equal(await counts(), once);
  for (const [name, , asked, says] of all) assert.equal(await ask(asked), says, name);
  assert.equal(await left(), '');
  // A student is answered once, here as in the new app. What was said second is noted.
  await onNew([
    { thing: 'feedback', id: its.other, part: 'answer', put: { words: 'Said here', at: new Date().toISOString() } },
  ]);
  await onToday(`answer_reflection('${its.other}', 'Said there', '${key()}')`);
  await late();
  assert.equal(await ask(`select answer->>'words' from fv.feedback where id = '${its.other}'`), 'Said here');
  assert.equal(await left(), 'feedback answer: changed here since');
});
