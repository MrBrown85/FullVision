// The way back: for a month after the switch today's tables get everything made on the new side, and what a device still sends
// to them is brought over, by the clock (fv_move.keep_all). Going back then loses no mark, comment or work.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
const MINUTE = 60_000;
let [stop, classes, classId] = [() => {}, [], ''];
/** Students with a returned score on one piece out of points. */
let cells = [];

before(async () => {
  stop = makeBoth();
  classes = await makeClasses();
  [, classId] = classes;
  for (const id of classes) await ask(`select fv_move.move('${id}')`);
  await ask('call fv_move.keep_all()');
  cells = JSON.parse(
    await ask(`select jsonb_agg(x) from (select s.enrollment_id as student, s.assessment_id as work, s.value::float as points from public.score s
      join public.assessment a on a.id = s.assessment_id and a.score_mode = 'points' and not a.is_draft
      join public.grade_return g on (g.enrollment_id, g.assessment_id) = (s.enrollment_id, s.assessment_id) and not g.is_draft
      where a.course_id = '${classId}' and s.value is not null and s.status is null order by s.assessment_id, s.enrollment_id limit 4) x`),
  );
});
after(() => stop());

/** What the new app sends. */
async function onNew(edits, inClass = classId) {
  const change = quoted(JSON.stringify([{ id: randomUUID(), age: 0, edits }]));
  const said = JSON.parse(
    await askAs(TEACHER, `select public.exchange('${randomUUID()}', '${inClass}', null, ${change}::jsonb)`),
  );
  assert.equal(said.outcomes[0].is, 'done', JSON.stringify(said.outcomes));
}
/** What a device with today's app sends. */
const onToday = ({ student, work }, points, minutesAgo = 0) =>
  askAs(
    TEACHER,
    `select public.upsert_score('${student}', '${work}', ${points}, null, p_made_ms_ago => ${Math.round(minutesAgo * MINUTE)})`,
  );
const points = (put, cell) => ({
  student: cell.student,
  work: cell.work,
  part: 'score',
  put: { points: put, outOf: null },
});
const comment = (put, cell) => ({ student: cell.student, work: cell.work, part: 'comment', put });

/** By the clock. Whatever went wrong fails the test. */
async function keep() {
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
}
/** Whether it is over by now. */
const isDone = work => Promise.race([work.then(() => true), new Promise(done => setTimeout(done, 50, false))]);
const today = async ({ student, work }) =>
  JSON.parse(
    await ask(`select jsonb_build_object('points', s.value, 'comment', s.comment, 'isDraft', g.is_draft, 'had', g.returned_copy->'value') from public.score s
      join public.grade_return g on (g.enrollment_id, g.assessment_id) = (s.enrollment_id, s.assessment_id)
      where (s.enrollment_id, s.assessment_id) = ('${student}', '${work}')`),
  );
const standing = async ({ student, work }) =>
  Number(
    await ask(
      `select points from fv.mark_part where part = 'score' and (student_id, assessment_id) = ('${student}', '${work}')`,
    ),
  );

test('a class wiped from today’s side comes back whole from the new one', async () => {
  // Each mark, word, page and thing by what it is: a time a mark was emptied, and names wiped with their rows, are apart.
  const is = () =>
    ask(`select x.t || ' ' || count(*) || ' ' || md5(string_agg(x.r::text, '' order by x.r::text)) from (
      select 'mark' as t, to_jsonb(m) - array['number', 'change_id', 'made_at'] as r from fv.mark_part m where class_id = any (${ids}) and fv.mark_put(m) is not null
      union all select 'given', to_jsonb(m) - array['number', 'change_id'] from fv.mark_return m where class_id = any (${ids})
      union all select 'student', to_jsonb(m) - 'number' from fv.student m where class_id = any (${ids})
      union all select 'work', to_jsonb(m) - 'number' from fv.assessment m where class_id = any (${ids})
      union all select 'hand-in', to_jsonb(m) - 'number' from fv.handin m where class_id = any (${ids})
      union all select 'page', to_jsonb(m) - array['number', 'arrived_at'] from fv.file m where class_id = any (${ids}) and handin_id is not null
      union all select 'note', to_jsonb(m) - 'number' from fv.observation m where class_id = any (${ids})
      union all select 'report', to_jsonb(m) - 'number' from fv.report m where class_id = any (${ids})
      union all select 'answer', to_jsonb(m) - 'number' from fv.try m where class_id = any (${ids})
      union all select 'competency', to_jsonb(m) - 'number' from fv.competency m where class_id = any (${ids})
      union all select 'criterion', to_jsonb(m) - 'number' from fv.criterion m where class_id = any (${ids})) x group by x.t order by x.t`);
  const ids = `array[${classes.map(id => `'${id}'::uuid`).join()}]`;
  const first = await is();
  const [left, again] = (
    await ask(`begin; set local session_replication_role = replica;
      delete from public.course where id = any (${ids}); select fv_move.settle() \\g /dev/null
      set local session_replication_role = origin;
      select count(*) from public.score where course_id = any (${ids});
      select fv_move.back(id) from unnest(${ids}) id \\g /dev/null
      delete from fv.class where id = any (${ids}); select fv_move.move(id) from unnest(${ids}) id \\g /dev/null
      select 'again'; commit;`)
  ).split('\n');
  assert.deepEqual([left, again], ['0', 'again']);
  assert.equal(await is(), first);
  assert.match(first, /^mark \d{4} /m);
  await ask('delete from fv_move.watch');
  await keep();
});

test('a mark and a comment made after the switch are in today’s tables, as a Draft over what the student has', async () => {
  const [cell] = cells;
  await onNew([points(cell.points + 1, cell), comment('Said after the switch', cell)]);
  await keep();
  const { points: had } = cell;
  assert.deepEqual(await today(cell), { points: had + 1, comment: 'Said after the switch', isDraft: true, had });
  // Today's app has it as newer than a save that waited on a device since before.
  await onToday(cell, had + 2, 30);
  assert.equal((await today(cell)).points, had + 1);
});

test('a mark on work never graded is a Draft in today’s tables, not returned', async () => {
  const [student, work, competency] = (
    await ask(`select concat_ws(' ', s.id, a.id, a.competencies[1]) from fv.student s cross join fv.assessment a where s.class_id = '${classId}' and a.class_id = s.class_id
      and a.scoring = 'levels' and a.rubric_id is null and not a.is_draft and s.gone_at is null and a.competencies <> '{}'
      and not exists (select 1 from fv.mark_part m where (m.student_id, m.assessment_id) = (s.id, a.id)) limit 1`)
  ).split(' ');
  await onNew([{ student, work, part: 'level', competency, put: { level: 3, sign: 1 } }]);
  await keep();
  const row = `(enrollment_id, assessment_id) = ('${student}', '${work}')`;
  assert.equal(await ask(`select value || ' ' || modifier from public.tag_score where ${row}`), '3 1');
  assert.equal(await ask(`select is_draft and returned_at is null from public.grade_return where ${row}`), 't');
});

test('a device’s late save comes over by itself, and nothing goes round after', async () => {
  const [, cell] = cells;
  await onToday(cell, cell.points + 3, 1);
  await keep();
  assert.equal(await standing(cell), cell.points + 3);
  // One made on the new side goes back, and is not taken for a late one on the next look.
  await onNew([points(cell.points + 5, cell), comment('Goes back once', cell)]);
  await keep();
  const numbers = () => ask(`select string_agg(number::text, ' ' order by class_id) from fv.class_log`);
  const first = await numbers();
  await ask('update fv_move.watch set looked_at = null');
  await keep();
  assert.equal(await numbers(), first);
});

test('what is deleted on the new side goes from today’s, with only what hung on it', async () => {
  const id = await ask(`select id from fv.observation where class_id = '${classes[0]}' and gone_at is null limit 1`);
  const others = () =>
    ask(
      `select count(*) from public.observation where course_id = '${classes[0]}' and id <> '${id}' and follow_up_of is distinct from '${id}'`,
    );
  const first = await others();
  await onNew([{ thing: 'observation', id, part: 'here', put: false }], classes[0]);
  await keep();
  assert.equal(await ask(`select count(*) from public.observation_student where observation_id = '${id}'`), '0');
  assert.equal(await others(), first);
});

test('a group students made is theirs on the new side, not the teacher’s too, and today lists both again on going back', async () => {
  const [work, ...students] = (
    await ask(`select concat_ws(' ', (select id from public.assessment where course_id = '${classId}' and not is_draft order by id limit 1),
      (select string_agg(id::text, ' ') from (select id from public.enrollment where course_id = '${classId}' and withdrawn_at is null order by id limit 4) x))`)
  ).split(' ');
  const [mine, theirs] = [students.slice(0, 2), students.slice(2)].map(each => JSON.stringify(each));
  const said = await ask(`begin; set local session_replication_role = replica;
    update public.assessment set collab_mode = 'groups', collab_config = '{"groups": [${mine}, ${theirs}]}' where id = '${work}';
    with t as (insert into public.assessment_team (assessment_id, course_id, code, state, started_by, synced)
      values ('${work}', '${classId}', 'BCDF', 'ok', '${students[2]}', '${theirs}') returning id)
    insert into public.assessment_team_member (team_id, assessment_id, course_id, enrollment_id, joined_at)
      select t.id, '${work}', '${classId}', e::uuid, now() + n * interval '1 second' from t, jsonb_array_elements_text('${theirs}') with ordinality x (e, n);
    set local session_replication_role = origin;
    select fv_move.take_out('${classId}') \\g /dev/null
    select fv_move.move('${classId}') \\g /dev/null
    select groups from fv.assessment where id = '${work}';
    select fv_move.back('${classId}') \\g /dev/null
    select collab_config->'groups' || jsonb_build_array(t.synced) from public.assessment a join public.assessment_team t on t.assessment_id = a.id where a.id = '${work}';
    rollback;`);
  assert.deepEqual(
    said.split('\n').map(each => JSON.parse(each)),
    [[JSON.parse(mine)], [JSON.parse(mine), JSON.parse(theirs), JSON.parse(theirs)]],
  );
});

test('a class that takes long keeps no other class’s saves waiting', async () => {
  const [slow, cell] = [classes[0], cells[3]];
  await onNew([points(cell.points + 6, cell)]);
  await ask(
    `update fv_move.watch set looked_at = now() - interval '1 hour' * case class_id when '${classId}' then 4 when '${slow}' then 3 else 0 end`,
  );
  let isHeld = true;
  const held = ask(
    `begin; select 1 from fv.class_log where class_id = '${slow}' for update; select pg_sleep(6); rollback;`,
  );
  await new Promise(done => setTimeout(done, 500));
  const kept = keep();
  while (isHeld && (await today(cell)).points !== cell.points + 6) isHeld = !(await isDone(held));
  assert.ok(isHeld, 'the first class waited for the slow one');
  // Its lock is let go too, so a teacher marking in it is not held up.
  await onNew([points(cell.points + 7, cell)]);
  assert.ok(!(await isDone(held)), 'a save waited for the slow class');
  await Promise.all([held, kept]);
});

test('what is due to go for good goes from both sides the same night, and neither brings it back', async () => {
  const [, , , gone] = classes;
  const work = await ask(`select id from fv.assessment where class_id = '${classId}' and gone_at is null
    and id <> all (array[${cells.map(cell => `'${cell.work}'::uuid`).join()}]) limit 1`);
  const days = (id, table, count) =>
    `update fv.${table} set gone_at = now() - interval '${count} days' where id = '${id}'`;
  await onNew([{ thing: 'assessment', id: work, part: 'here', put: false }]);
  await onNew([{ thing: 'class', id: gone, part: 'here', put: false }], gone);
  await ask(`${days(work, 'assessment', 29)}; ${days(gone, 'class', 29)}`);
  await keep();
  const left = async () =>
    JSON.parse(
      await ask(`select jsonb_build_array(
        (select count(*) from fv.assessment where id = '${work}'), (select count(*) from public.assessment where id = '${work}'),
        (select count(*) from fv.class where id = '${gone}'), (select count(*) from public.course where id = '${gone}'))`),
    );
  assert.deepEqual(await left(), [1, 1, 1, 1]);
  await ask(`${days(work, 'assessment', 31)}; ${days(gone, 'class', 31)};
    update public.assessment set deleted_at = now() - interval '31 days' where id = '${work}';
    update public.course set deleted_at = now() - interval '31 days' where id = '${gone}'`);
  const wholeAgain = `update fv_move.watch set looked_at = null`;
  await ask('select public.fv_retention_cleanup()');
  await ask(wholeAgain);
  await keep();
  await ask('call fv.clear_out()');
  await ask(wholeAgain);
  await keep();
  assert.deepEqual(await left(), [0, 0, 0, 0]);
});

test('one class in trouble stops no other', async () => {
  const [, , cell] = cells;
  await ask(
    `update public.assessment set weight = 0 where id = (select id from public.assessment where course_id = '${classes[2]}' limit 1)`,
  );
  await onNew([points(cell.points + 4, cell)]);
  await ask('call fv_move.keep_all()');
  assert.equal((await today(cell)).points, cell.points + 4);
  assert.equal(await ask('select class_id from fv_move.watch where trouble is not null'), classes[2]);
});

test('an account deleted in either app goes for good from both sides, 30 days on and not before', async () => {
  const deleted = days =>
    ask(`update public.teacher set deleted_at = now() - interval '${days} days' where id = '${TEACHER}'`);
  const night = async () => {
    for (const each of ['call fv_move.keep_all()', 'select public.fv_retention_cleanup()', 'call fv_move.keep_all()'])
      await ask(`${each}; update fv_move.watch set looked_at = null`);
    await ask('call fv.clear_out()');
    await ask('call fv_move.keep_all()');
    return ask(`select (select count(*) from fv.class) || ' and ' || (select count(*) from public.course)`);
  };
  await deleted(29);
  assert.notEqual(await night(), '0 and 0');
  await deleted(31);
  assert.equal(await night(), '0 and 0');
});
