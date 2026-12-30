// The clock is stopped. An old app sends a mark's whole row, with what that device holds of the rest of it; and some of what it sends
// has no time of its own. Only what a teacher changed there is brought. Where nobody can tell which is newer, what the new side has
// stands, and it is noted. A student is given nothing that was not returned.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { begin, full, keep, TEACHER, wide } from './deleting.mjs';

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

test('a student is given what was returned there, and nothing typed after it on either side', async () => {
  const work = points[2];
  assert.equal(await ask(`select fv.class_holds('${wide}')`), 't');
  const [here1, there1, words] = students.slice(6, 9);
  const given = async student => {
    const said = JSON.parse(
      (await ask(
        `select given from fv.mark_return where student_id = '${student}' and assessment_id = '${work}' and given is not null`,
      )) || '[]',
    );
    return Object.fromEntries(said.map(each => [each.part, each.put.points ?? each.put]));
  };
  for (const student of [here1, there1, words]) {
    await there(`upsert_score('${student}', '${work}', 3, null, p_made_ms_ago => ${5 * HOUR})`);
    await there(`save_score_comment('${student}', '${work}', 'For the student', p_made_ms_ago => ${5 * HOUR})`);
  }
  await late();
  const them = [here1, there1, words].map(id => `'${id}'`).join();
  await there(`return_work('${work}', array[${them}]::uuid[], '${key()}', ${2 * HOUR})`);
  await here([score(here1, work, 2), { student: here1, work, part: 'comment', put: 'Not yet' }], HOUR);
  await there(`upsert_score('${there1}', '${work}', 2, null, p_made_ms_ago => ${HOUR})`);
  await there(`save_score_comment('${words}', '${work}', 'Not yet', p_made_ms_ago => ${HOUR})`);
  await late();
  assert.deepEqual(await Promise.all([here1, there1, words].map(given)), [
    ...Array(3).fill({ score: 3, comment: 'For the student' }),
  ]);
  // Pressed there while the new side had another mark: the student is given the one whoever pressed it was looking at.
  const mark = student => has(student, work, 'score').then(put => put.points);
  assert.deepEqual(await Promise.all([here1, there1, words].map(mark)), [2, 2, 3]);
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

test('what is taken off there stays here, and is noted', async () => {
  const [its] = await list(`select v.id as request, v.enrollment_id as student, v.assessment_id as work,
      (select id from public.assessment where course_id = '${full}' and title = 'Alpha Quiz') as quiz
    from public.revision_request v where v.course_id = '${full}' and v.state <> 'cancelled' limit 1`);
  const day = day => there(`set_quiz_write_later('${its.quiz}', '${its.student}', ${day}, '${key()}')`);
  await day(`'2027-02-02'`);
  await late();
  assert.equal(await has(its.student, its.quiz, 'writeOn'), '2027-02-02');
  await day('null');
  await there(`cancel_revision('${its.request}', '${key()}')`);
  await late();
  await late();
  assert.equal(await has(its.student, its.quiz, 'writeOn'), '2027-02-02');
  assert.notEqual(await has(its.student, its.work, 'revision'), null);
  assert.deepEqual(await noted(its.student, its.quiz), ['writeOn: taken off there']);
  assert.deepEqual(await noted(its.student, its.work), ['revision: taken off there']);
});
