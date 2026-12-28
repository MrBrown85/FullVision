// The move of a class from today's tables to the new ones: every mark, file and word arrives, and what doesn't is seen.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import { makeBoth, makeClasses, TODAY_IS, undoBeside } from './both.mjs';

let stop = () => {};
let classes = [];
/** Today's structure before anything was added: its tables, functions, rules and rights. */
let alone = '';
before(async () => {
  stop = makeBoth(read => (alone = read(TODAY_IS)));
  classes = await makeClasses();
  for (const id of classes) await ask(`select fv_move.move('${id}')`);
});
after(() => stop());

const missingFrom = id => ask(`select table_name || '.' || column_name from fv_move.missing('${id}')`);

test('every value in today’s rows is in the new ones, or named as left behind', async () => {
  for (const id of classes) assert.equal(await missingFrom(id), '');
});

test('a comment lost on the way is found missing', async () => {
  const [id] = classes;
  const lost =
    await ask(`begin; update fv.mark_part set words = 'Other words' where class_id = '${id}' and words = 'Went further';
    update fv.mark_line set words = 'Other words' where class_id = '${id}' and words = 'Went further';
    select table_name || '.' || column_name from fv_move.missing('${id}'); rollback;`);
  assert.match(lost, /rubric_score\.beyond/);
});

// A mark's level, sign and points, read from each side by what it is about.
const TODAY = `select 'c' || r.criterion_id as about, r.enrollment_id, r.assessment_id, r.value::numeric as value, r.modifier::integer as sign from public.rubric_score r where r.value is not null
  union all select 't' || t.tag_id, t.enrollment_id, t.assessment_id, t.value, t.modifier from public.tag_score t where t.value is not null
  union all select 'points', s.enrollment_id, s.assessment_id, s.value, 0 from public.score s join public.assessment a on a.id = s.assessment_id
   where a.score_mode in ('points', 'complete') and s.value is not null`;
const NEW = `select case when criterion_id is not null then 'c' || criterion_id else 't' || competency_id end as about, student_id, assessment_id, level::numeric as value, sign::integer from fv.mark_part
   where part = 'level' and level is not null and num_nonnulls(criterion_id, competency_id) = 1
  union all select 'points', student_id, assessment_id, coalesce(points, case when complete then 1 else 0 end), 0 from fv.mark_part where part = 'score' and num_nonnulls(points, complete) = 1`;

test('an Excused that arrived as Late is found', async () => {
  const [, id] = classes;
  const found =
    await ask(`begin; update fv.mark_part set status = 'late' where class_id = '${id}' and status = 'excused';
    select table_name || '.' || column_name || ' ' || example from fv_move.missing('${id}'); rollback;`);
  assert.equal(found, 'score.status EXC');
});

test('each student’s levels and points are the same on both sides, and the time each was given', async () => {
  const marks = Number(await ask(`select count(*) from (${TODAY}) t`));
  assert.ok(marks > 2500, `only ${marks} marks to compare`);
  assert.equal(await ask(`select count(*) from ((${TODAY}) except (${NEW})) x`), '0');
  // Today's level on a whole piece has no competency there; a deleted rubric's marks are kept apart. Both are only here.
  const extra = await ask(
    `select string_agg(distinct a.title, ', ' order by a.title) from ((${NEW}) except (${TODAY})) x join fv.assessment a on a.id = x.assessment_id`,
  );
  assert.equal(extra, 'Alpha Essay');
  const given = `select m.made_at from fv.mark_part m join fv.assessment a on a.id = m.assessment_id where a.title = 'Alpha Quiz' and m.part = 'score' and m.points = 9`;
  assert.equal(await ask(`select (${given}) = timestamptz '2026-12-01 10:00+00'`), 't');
});

test('a student has just what they had been given, and a draft stays a draft', async () => {
  const drafts = `select enrollment_id, assessment_id from public.grade_return where is_draft and returned_at is not null`;
  const has = `select student_id, assessment_id from fv.mark_return where given is not null`;
  assert.equal(
    await ask(
      `select count(*) from ((select enrollment_id, assessment_id from public.grade_return where returned_at is not null) except (${has})) x`,
    ),
    '0',
  );
  assert.equal(
    await ask(
      `select count(*) from ((${has}) except (select enrollment_id, assessment_id from public.grade_return where returned_at is not null)) x`,
    ),
    '0',
  );
  // Under a draft they have the copy, not the mark as it is.
  assert.match(
    await ask(
      `select given from fv.mark_return r where (r.student_id, r.assessment_id) in (${drafts}) and given::text like '%What went home%'`,
    ),
    /What went home/,
  );
  assert.equal(
    await ask(
      `select count(*) from fv.mark_return where given is distinct from fv.mark_copy(student_id, assessment_id) and (student_id, assessment_id) not in (${drafts}) and returned_at is not null`,
    ),
    '0',
  );
});

test('a class whose files are not all copied is not moved', async () => {
  const [id] = classes;
  await assert.rejects(
    ask(
      `begin; select fv_move.take_out('${id}'); delete from fv_move.stored where bucket = 'student-photos'; select fv_move.move('${id}'); rollback;`,
    ),
    /stored files are not copied/,
  );
});

test('a teacher whose choices are a JSON null has their class moved all the same', async () => {
  const [, , id] = classes;
  await ask(`begin; select fv_move.take_out('${id}');
    update public.teacher_preference set dashboard_prefs = 'null'; select fv_move.move('${id}'); rollback;`);
});

test('work never dragged still shares one place, which each page orders its own way', async () => {
  const [id] = classes;
  const places = await ask(`begin; update public.assessment set display_order = 0 where course_id = '${id}';
    select fv_move.take_out('${id}') \\g /dev/null
    select fv_move.move('${id}') \\g /dev/null
    select string_agg(distinct position::text, ',') from fv.assessment where class_id = '${id}'; rollback;`);
  assert.equal(places, '0');
});

test('taken out and moved again, it is the same', async () => {
  const [, id] = classes;
  const marks = `select md5(string_agg(m::text, '' order by m::text)) from (select student_id, assessment_id, part, criterion_id, competency_id, points, level, sign, words, made_at from fv.mark_part where class_id = '${id}') m`;
  const first = await ask(marks);
  await ask(`select fv_move.take_out('${id}'); select fv_move.move('${id}')`);
  assert.equal(await ask(marks), first);
});

test('nobody signed in can run any of it', async () => {
  const [id] = classes;
  for (const who of ['00000000-0000-4000-8000-00000000000a', null])
    await assert.rejects(askAs(who, `select fv_move.move('${id}')`), /permission denied for schema fv_move/);
});

test('today’s own structure is untouched by all this, and by taking it away again', async () => {
  await ask('drop schema rls_test cascade');
  assert.equal((await ask(TODAY_IS)).trimEnd(), alone.trimEnd());
  await undoBeside();
  assert.equal((await ask(TODAY_IS)).trimEnd(), alone.trimEnd());
});
