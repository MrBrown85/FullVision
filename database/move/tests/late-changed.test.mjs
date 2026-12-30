// The clock is stopped. An old app sends a mark's whole row, with what that device holds of the rest of it; and some of what it sends
// has no time of its own. Only what a teacher changed there is brought. Where nobody can tell which is newer, what the new side has
// stands, and it is noted. A student is given nothing that was not returned.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { begin, classes, full, keep, TEACHER, wide } from './deleting.mjs';

const HOUR = 3600000;
const key = () => randomUUID();
let stop = () => {};
/** In the bigger class: its students, its work by kind, and a row of each kind. */
let [students, points, rows] = [[], [], []];

const list = async sql => JSON.parse(await ask(`select coalesce(jsonb_agg(x), '[]') from (${sql}) x`));
const late = async () => {
  await ask('call fv_move.late_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
};
const there = call => askAs(TEACHER, `select public.${call}`);
/** Typed in the new app, so long ago. */
async function here(edits, age = 0, inClass = wide) {
  const sent = quoted(JSON.stringify([{ id: key(), age, edits: [edits].flat() }]));
  const said = JSON.parse(
    await askAs(TEACHER, `select public.exchange('${key()}', '${inClass}', null, ${sent}::jsonb)`),
  );
  assert.deepEqual([said.outcomes[0].is, said.outcomes[0].passedOver], ['done', []], JSON.stringify(said.outcomes));
}
/** A part of a mark, as the new side has it. */
const has = async (student, work, part, about = {}) => {
  const said =
    await ask(`select fv.mark_put(m) from fv.mark_part m where student_id = '${student}' and assessment_id = '${work}'
    and part = '${part}' and fv.mark_about(m) = '${JSON.stringify(about)}'`);
  return said === '' ? null : JSON.parse(said);
};
/** What is noted about a student's marks: which part, and why. */
const noted = async (student, work) =>
  (
    await list(`select split_part(split_part(part, '/', 2), ':', 1) || ': ' || why as said from fv_move.left_there
      where thing = 'mark' and id = '${student}' and part like '${work}/%' and done_at is null order by 1`)
  ).map(row => row.said);
const score = (student, work, n) => ({ student, work, part: 'score', put: { points: n, outOf: null } });

before(async () => {
  stop = await begin();
  students = (
    await list(`select id from fv.student where class_id = '${wide}' and gone_at is null order by position, id`)
  ).map(row => row.id);
  const work =
    await list(`select id, scoring, rubric_id, competencies from fv.assessment where class_id = '${wide}' and gone_at is null
    and not is_draft and quiz is null order by position, id`);
  points = work.filter(each => each.scoring === 'points').map(each => each.id);
  const rubric = work.find(each => each.rubric_id);
  const skill = work.find(each => each.scoring === 'levels' && !each.rubric_id && each.competencies?.length);
  const criterion = await ask(
    `select id from fv.criterion where rubric_id = '${rubric.rubric_id}' and gone_at is null order by position limit 1`,
  );
  const [competency] = skill.competencies;
  rows = [
    {
      name: 'a row of a rubric',
      work: rubric.id,
      about: { criterion },
      old: (student, level, words, age) =>
        there(
          `upsert_rubric_score('${student}', '${rubric.id}', '${criterion}', ${level}, 0::smallint, ${words && quoted(words)}, null, p_made_ms_ago => ${age})`,
        ),
    },
    {
      name: 'a competency',
      work: skill.id,
      about: { competency },
      old: (student, level, words, age) =>
        there(
          `upsert_tag_score('${student}', '${skill.id}', '${competency}', ${level}, 0::smallint, ${words && quoted(words)}, p_made_ms_ago => ${age})`,
        ),
    },
  ];
  // What was typed in the new app before the stop, and copied to today's side.
  for (const { work, about } of rows) {
    for (const [n, level] of [2, 2, 4, 4, null, 2, 2, 2].entries())
      await here(
        ['level', 'line'].map(part => ({
          student: students[n],
          work,
          part,
          ...about,
          put: level && (part === 'level' ? { level, sign: 0 } : 'As it was'),
        })),
        48 * HOUR,
      );
  }
  for (const student of students.slice(0, 3))
    await here({ student, work: points[0], part: 'note', put: 'Typed before the stop' }, 48 * HOUR);
  for (const student of students.slice(0, 6)) await here(score(student, points[1], 3), 48 * HOUR);
  await keep();
  await late();
});
after(() => stop());

test('words saved on a row leave the level the new side has, whatever level the old device sent with them', async () => {
  const wrong = [];
  const is = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push([name, got, want]);
  };
  for (const { name, work, about, old } of rows) {
    const [same, none, stale, blank, empty, only, words] = students;
    const level = student => has(student, work, 'level', about).then(put => put?.level ?? null);
    const line = student => has(student, work, 'line', about);
    const put = n => ({ student: same, work, part: 'level', ...about, put: { level: n, sign: 0 } });
    // The level is 2 on both sides, and then 4 here. There, only the words are typed.
    await here(put(4), 2 * HOUR);
    await here({ ...put(4), student: none }, 2 * HOUR);
    await old(same, 2, 'Only words', HOUR);
    await old(none, 'null', 'Only words', HOUR);
    // The level is 4 on both sides. The old device still holds 2, or no level at all. With two things new in one row, nobody can tell
    // which of them was typed: what was given here stands.
    await old(stale, 2, 'Only words', HOUR);
    await old(blank, 'null', 'Only words', HOUR);
    // A new mark there, with its words.
    await old(empty, 3, 'New there', HOUR);
    // Only the level is changed there, after it was here.
    await here({ ...put(1), student: only }, 2 * HOUR);
    await old(only, 3, 'As it was', HOUR);
    // Only the words are changed here, and then the level there, with the words that device holds.
    await here({ student: words, work, part: 'line', ...about, put: 'Words here' }, 2 * HOUR);
    await old(words, 3, 'As it was', HOUR);
    await late();
    is(
      `${name}: levels`,
      await Promise.all([same, none, stale, blank, empty, only, words].map(level)),
      [4, 4, 4, 4, 3, 3, 3],
    );
    is(`${name}: words`, await Promise.all([same, none, stale, blank, empty, only, words].map(line)), [
      'Only words',
      ...Array(3).fill('As it was'),
      'New there',
      'As it was',
      'Words here',
    ]);
    is(`${name}: noted`, await Promise.all([same, none, stale, blank, empty, only].map(each => noted(each, work))), [
      ['level: changed here since'],
      ['level: changed here since', 'line: may not have been meant'],
      ['level: may not have been meant', 'line: may not have been meant'],
      ['level: may not have been meant', 'line: may not have been meant'],
      [],
      [],
    ]);
  }
  assert.deepEqual(wrong, []);
});

test('new work comes with its marks, in the one run', async () => {
  const [byWhole, byRow] = students;
  const { competency } = rows[1].about;
  await there(
    `create_assessment('${wide}', 'Made there', p_tag_ids => array['${competency}']::uuid[], p_idempotency_key => '${key()}')`,
  );
  const id = await ask(`select id from public.assessment where course_id = '${wide}' and title = 'Made there'`);
  await there(`upsert_score('${byWhole}', '${id}', 3, 1::smallint, p_made_ms_ago => 0)`);
  await there(
    `upsert_tag_score('${byRow}', '${id}', '${competency}', 2, 0::smallint, 'With words', p_made_ms_ago => 0)`,
  );
  await late();
  assert.deepEqual(await has(byWhole, id, 'level', { competency }), { level: 3, sign: 1 });
  assert.deepEqual(await has(byRow, id, 'level', { competency }), { level: 2, sign: 0 });
  assert.equal(await has(byRow, id, 'line', { competency }), 'With words');
  assert.deepEqual([await noted(byWhole, id), await noted(byRow, id)], [[], []]);
});

test('a Note for the Report changed only there is brought, and one changed on both sides is left and noted', async () => {
  const work = points[0];
  const [changed, both, back] = students;
  const say = (student, words) => there(`save_score_report_note('${student}', '${work}', '${words}', '${key()}')`);
  const notes = () => Promise.all([changed, both, back].map(student => has(student, work, 'note')));
  await say(changed, 'Put right there');
  await here({ student: both, work, part: 'note', put: 'Typed here since' }, HOUR);
  await say(both, 'Typed there since');
  await say(back, 'Something else');
  await late();
  assert.deepEqual(await notes(), ['Put right there', 'Typed here since', 'Something else']);
  await say(back, 'Typed before the stop');
  await late();
  await late();
  assert.deepEqual(await notes(), ['Put right there', 'Typed here since', 'Typed before the stop']);
  assert.deepEqual(await Promise.all([changed, both, back].map(student => noted(student, work))), [
    [],
    ['note: changed here since'],
    [],
  ]);
});

test('a mark put back there to what it was is noted, and a Clear there empties only what is as it was', async () => {
  const work = points[1];
  const [back, cleared, changed, older, beside, emptied] = students;
  const mark = student => has(student, work, 'score').then(put => put?.points ?? null);
  await here(score(back, work, 4), 2 * HOUR);
  await there(`upsert_score('${back}', '${work}', 5, null, p_made_ms_ago => ${HOUR})`);
  await there(`upsert_score('${back}', '${work}', 3, null, p_made_ms_ago => 0)`);
  await there(`clear_score('${cleared}', '${work}', p_made_ms_ago => 0)`);
  await here(score(changed, work, 4), HOUR);
  await there(`clear_score('${changed}', '${work}', p_made_ms_ago => 0)`);
  await there(`clear_score('${older}', '${work}', p_made_ms_ago => ${2 * HOUR})`);
  await here(score(older, work, 4), HOUR);
  await here({ student: beside, work, part: 'comment', put: 'Typed here since' }, HOUR);
  await there(`clear_score('${beside}', '${work}', p_made_ms_ago => 0)`);
  await here(score(emptied, work, 4), HOUR);
  await there(`upsert_score('${emptied}', '${work}', null, null, p_made_ms_ago => 0)`);
  await late();
  await late();
  assert.deepEqual(await Promise.all(students.slice(0, 6).map(mark)), [4, null, 4, 4, null, 4]);
  assert.deepEqual(await Promise.all(students.slice(0, 6).map(student => noted(student, work))), [
    ['score: changed here since'],
    [],
    ['cleared: changed here since'],
    [],
    [],
    ['score: changed here since'],
  ]);
});

/** What the student has been given of it, by part. */
const given = async (student, work) => {
  const said = await ask(
    `select given from fv.mark_return where student_id = '${student}' and assessment_id = '${work}' and given is not null`,
  );
  return Object.fromEntries(JSON.parse(said || '[]').map(each => [each.part, each.put.points ?? each.put]));
};
const press = (student, work, isGiven) => ({ student, work, part: 'return', put: isGiven });

test('a Return there counts only where nothing was done here since, and then gives what was returned', async () => {
  const work = points[2];
  assert.equal(await ask(`select fv.class_holds('${wide}')`), 't');
  const [typed, marked, commented, returned, back, tried, plain] = students.slice(6, 13);
  const all = [typed, marked, commented, returned, back, tried, plain];
  for (const student of all) {
    await there(`upsert_score('${student}', '${work}', 3, null, p_made_ms_ago => ${5 * HOUR})`);
    await there(`save_score_comment('${student}', '${work}', 'For the student', p_made_ms_ago => ${5 * HOUR})`);
  }
  await late();
  assert.deepEqual(
    await Promise.all(all.map(student => given(student, work))),
    all.map(() => ({})),
  );
  const pressThere = (them, isGiven, age) =>
    there(
      `${isGiven ? 'return_work' : 'take_back_return'}('${work}', array[${them.map(id => `'${id}'`).join()}]::uuid[], '${key()}', ${age})`,
    );
  await here([score(typed, work, 2), { student: typed, work, part: 'comment', put: 'Not yet' }], 4 * HOUR);
  await here(score(returned, work, 4), 4 * HOUR);
  await here(press(returned, work, true), 3 * HOUR);
  await here(press(back, work, true), 4 * HOUR);
  await here(press(back, work, false), 3 * HOUR);
  // Taken back here, which had not heard that it was returned there.
  await askAs(
    TEACHER,
    `select public.exchange('${key()}', '${wide}', null, ${quoted(JSON.stringify([{ id: key(), age: HOUR, edits: [press(tried, work, false)] }]))}::jsonb)`,
  );
  await pressThere(all, true, 2 * HOUR);
  await there(`upsert_score('${marked}', '${work}', 2, null, p_made_ms_ago => ${HOUR})`);
  await there(`save_score_comment('${commented}', '${work}', 'Not yet', p_made_ms_ago => ${HOUR})`);
  await late();
  await late();
  const was = { score: 3, comment: 'For the student' };
  assert.deepEqual(await Promise.all(all.map(student => given(student, work))), [
    {},
    was,
    was,
    { score: 4, comment: 'For the student' },
    {},
    {},
    was,
  ]);
  const left = ['return: to be pressed here'];
  assert.deepEqual(await Promise.all(all.map(student => noted(student, work))), [left, [], [], left, left, left, []]);
  await pressThere([plain], false, 0);
  await late();
  assert.deepEqual(await given(plain, work), {});
});

test('a class that began to hold grades here since has what is late as a draft, and a setting changed there is only noted', async () => {
  const other = classes[2];
  const [student] = await list(
    `select id from fv.student where class_id = '${other}' and gone_at is null order by position, id limit 1`,
  );
  const [work] =
    await list(`select id from fv.assessment where class_id = '${other}' and scoring = 'points' and gone_at is null and not is_draft
    and quiz is null order by position, id limit 1`);
  const setting = value => [{ thing: 'class', id: other, part: 'returns', put: value }];
  // Both sides give each mark as it is saved.
  await here(setting('on_save'), 0, other);
  await keep();
  await late();
  await there(`upsert_score('${student.id}', '${work.id}', 3, null, p_made_ms_ago => ${3 * HOUR})`);
  await late();
  assert.deepEqual((await given(student.id, work.id)).score, 3);
  await here(setting('on_return'), 0, other);
  await there(`upsert_score('${student.id}', '${work.id}', 1.5, null, p_made_ms_ago => 0)`);
  await late();
  assert.equal((await has(student.id, work.id, 'score')).points, 1.5);
  assert.deepEqual((await given(student.id, work.id)).score, 3);
  await here(score(student.id, work.id, 2), 0, other);
  await there(`update_course('${other}', '{"student_page_enabled": false, "description": "Words come"}', '${key()}')`);
  await there(`update_assessment('${work.id}', '{"max_points": 99, "title": "So do these"}', null)`);
  await late();
  assert.equal(
    await ask(`select student_page || ' ' || returns || ' ' || description from fv.class where id = '${other}'`),
    'true on_return Words come',
  );
  assert.notEqual(await ask(`select max_points || title from fv.assessment where id = '${work.id}'`), '99So do these');
  assert.equal(await ask(`select title from fv.assessment where id = '${work.id}'`), 'So do these');
  assert.deepEqual((await given(student.id, work.id)).score, 3);
  assert.deepEqual(
    (
      await list(
        `select thing || ' ' || part || ': ' || why as said from fv_move.left_there where class_id = '${other}' and why = 'a setting' order by 1`,
      )
    ).map(row => row.said),
    ['assessment outOf: a setting', 'class studentPage: a setting'],
  );
});

test('what is marked on a page there is a draft in a class that holds grades, though today’s side gave it', async () => {
  const setting = value => [{ thing: 'class', id: full, part: 'returns', put: value }];
  await here(setting('on_save'), 0, full);
  await keep();
  await late();
  await here(setting('on_return'), 0, full);
  const [page] =
    await list(`select m.file_id as id, m.working_rev as rev, m.working->'marks' as marks, f.submission_id as sent from public.markup m
    join public.submission_file f on f.id = m.file_id where m.course_id = '${full}' limit 1`);
  const marks = { v: 1, marks: [...page.marks, { id: 'late1', type: 'note', x: 0.2, y: 0.2, text: 'Pinned late' }] };
  await there(`save_markup('${page.id}', ${quoted(JSON.stringify(marks))}::jsonb, ${page.rev}, '${key()}')`);
  assert.equal(
    await ask(`select given::text like '%Pinned late%' from public.markup where file_id = '${page.id}'`),
    't',
  );
  await late();
  assert.equal(
    await ask(
      `select is_given from fv.markup where handin_id = '${page.sent}' and gone_at is null and put->>'text' = 'Pinned late'`,
    ),
    'f',
  );
  assert.equal(
    await ask(
      `select string_agg(part || ': ' || why, ', ') from fv_move.left_there where class_id = '${full}' and thing = 'markup' and done_at is null`,
    ),
    '',
  );
});

test('a class saved to before the job’s first look at it is judged by what stood when the clock stopped', async () => {
  const student = students[7];
  const all = () =>
    list(`select fv.mark_put(m) || fv.mark_about(m) || jsonb_build_object('m', m.part, 's', m.student_id, 'w', m.assessment_id) as m from fv.mark_part m
      where class_id = '${wide}' and part <> 'line' and not (student_id = '${student}' and part = 'level') order by m.student_id, m.assessment_id, m.part, 1`);
  const was = await all();
  await ask(`delete from fv_move.mark_said; update fv_move.watch set known_at = null, seen = null`);
  for (const { work, about, old } of rows) {
    await here({ student, work, part: 'level', ...about, put: { level: 4, sign: 0 } }, 2 * HOUR);
    await old(student, 2, 'Only words', HOUR);
  }
  await late();
  for (const { work, about } of rows) {
    assert.deepEqual(await has(student, work, 'level', about), { level: 4, sign: 0 });
    assert.equal(await has(student, work, 'line', about), 'Only words');
    assert.deepEqual(await noted(student, work), ['level: changed here since']);
  }
  assert.deepEqual(await all(), was);
});

test('a day to write a quiz, or a revision asked for, is left as the new side has it, and noted', async () => {
  const [its] = await list(`select v.id as request, v.enrollment_id as student, v.assessment_id as work,
      (select id from public.assessment where course_id = '${full}' and title = 'Alpha Quiz') as quiz
    from public.revision_request v where v.course_id = '${full}' and v.state <> 'cancelled' limit 1`);
  const day = day => there(`set_quiz_write_later('${its.quiz}', '${its.student}', ${day}, '${key()}')`);
  const was = await has(its.student, its.quiz, 'writeOn');
  await day(`'2027-02-02'`);
  await late();
  assert.equal(await has(its.student, its.quiz, 'writeOn'), was);
  await day('null');
  await there(`cancel_revision('${its.request}', '${key()}')`);
  await late();
  await late();
  assert.equal(await has(its.student, its.quiz, 'writeOn'), was);
  assert.notEqual(await has(its.student, its.work, 'revision'), null);
  assert.deepEqual(await noted(its.student, its.quiz), ['writeOn: a setting', 'writeOn: taken off there']);
  assert.deepEqual(await noted(its.student, its.work), ['revision: taken off there']);
});
