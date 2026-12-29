// Who can see what: what a teacher deletes for good is gone from both databases and both file stores by the day the privacy
// page gives (privacy.html, "How long it is kept"), with the clock running or stopped, and nothing brings it back. The rest stays.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
let [stop, classes, full, wide] = [() => {}, [], '', ''];

before(async () => {
  stop = makeBoth();
  classes = await makeClasses();
  [full, wide] = classes;
  // Each file is stored in its old place, and copied to its new one.
  await ask(`insert into storage.buckets (id, name) select b, b from unnest(array['student-photos', 'work-originals', 'student-audio',
      'handout-files', 'quiz-pictures', 'bulletin-files']) b on conflict do nothing;
    insert into storage.objects (bucket_id, name, metadata, created_at)
    select distinct x.bucket, x.name, '{"size": 100}'::jsonb, now() - interval '2 days' from rls_test.classes k cross join lateral (
      select bucket, path as name from fv_move.to_copy(k.id) union all select 'work', name from fv_move.to_copy(k.id)) x`);
  await ask(`insert into storage.objects (bucket_id, name) select 'student-takes', concat_ws('/', course_id, assessment_id, enrollment_id, id, 0)
    from public.recording_take`);
  for (const id of classes) await ask(`select fv_move.move('${id}')`);
  await keep();
});
after(() => stop());

/** What the new app sends. */
async function onNew(edits, inClass = full) {
  const change = quoted(JSON.stringify([{ id: randomUUID(), age: 0, edits }]));
  const said = JSON.parse(
    await askAs(TEACHER, `select public.exchange('${randomUUID()}', '${inClass}', null, ${change}::jsonb)`),
  );
  assert.deepEqual([said.outcomes[0].is, said.outcomes[0].passedOver], ['done', []]);
}
const here = (thing, id, put, inClass) => onNew([{ thing, id, part: 'here', put }], inClass);
const forever = (thing, id, inClass) => onNew([{ thing, id, part: 'forever', put: true }], inClass);

/** The clock, as it runs, and as it looks through every class whole. Whatever went wrong fails the test. */
async function keep(isWhole = false) {
  if (isWhole) await ask('update fv_move.watch set looked_at = null');
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
}

/** Every table, old and new, with any of these in it. Apart are the lists of what was or is to be taken away, which hold only
    ids, and what today's app keeps for 30 days of each save it was sent. */
const tablesWith = async (...said) =>
  ask(`select string_agg(c.oid::regclass::text, ', ' order by c.oid::regclass::text) from pg_class c
    where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('fv', 'public', 'fv_private', 'student_submit', 'fv_move')
      and c.relname not in ('file_to_remove', 'submission_file_removal', 'forgotten', 'to_send', 'stored', 'fv_idempotency')
      and (xpath('count(//row)', query_to_xml(format('select 1 from %s t where t::text ~ %L', c.oid::regclass, ${quoted(said.join('|'))}), false, false, '')))[1]::text <> '0'`);

/** A student of the class with work handed in, given a last name nobody else has. */
async function someone(inClass = full) {
  const name = `Zz${randomUUID().slice(0, 8)}`;
  const [id, person] = (
    await ask(`select s.id || ' ' || s.person_id from fv.student s where s.class_id = '${inClass}' and s.gone_at is null
      order by (select count(*) from fv.file f join fv.handin h on h.id = f.handin_id where h.student_id = s.id) desc, s.id limit 1`)
  ).split(' ');
  await onNew([{ thing: 'person', id: person, part: 'lastName', put: name }], inClass);
  return { id, person, name };
}

/** What is stored, in every bucket, old and new. */
const stored = async () =>
  (await ask(`select bucket_id || '/' || name from storage.objects order by 1`)).split('\n').filter(Boolean);
/** The job of its own, by the clock, and then what takes the files away, on both sides, as the page's server does it. */
async function forgetAll() {
  await ask('call fv_move.forget_all()');
  await sweep();
}
async function sweep() {
  for (const side of ['student_submit', 'student_new']) {
    const { items } = JSON.parse(await ask(`select ${side}.removal_batch(1000)`));
    if (!items.length) continue;
    await ask(`delete from storage.objects o using jsonb_to_recordset(${quoted(JSON.stringify(items))}) x (bucket text, path text)
      where (o.bucket_id, o.name) = (x.bucket, x.path)`);
    await ask(`select ${side}.removal_done('{${items.map(item => item.id).join()}}')`);
  }
}
/** The stored files of what was handed in, by today's rows and the new ones. `which`: of today's submission as s, the new hand-in as h. */
const filesOf = async (submissions, handins) =>
  (
    await ask(`with s as (select * from public.submission s where ${submissions}), h as (select * from fv.handin h where ${handins})
    select distinct o.bucket_id || '/' || o.name from storage.objects o where exists (
      select 1 from public.submission_file f join s on s.id = f.submission_id where o.bucket_id = 'student-photos' and o.name in (f.path, f.thumb_path)
      union all select 1 from public.submission_original f join s on s.id = f.submission_id where o.bucket_id = 'work-originals' and o.name = f.path
      union all select 1 from public.submission_recording r join s on s.id = r.submission_id, jsonb_array_elements(r.parts) p
         where o.bucket_id = 'student-audio' and starts_with(o.name, concat_ws('/', s.course_id, s.assessment_id, p->>'by', ''))
      union all select 1 from fv.file f join h on h.id = f.handin_id
         where o.bucket_id = 'work' and o.name in (f.class_id || '/' || coalesce(f.stored_as, f.id), f.class_id || '/' || f.id || '-small')) order by 1`)
  )
    .split('\n')
    .filter(Boolean);
const without = (all, gone) => all.filter(each => !gone.includes(each));

/** The days go by for something deleted, on the new side: today's hears only of what the clock or the job brings it. */
const goneFor = (thing, id, days) =>
  ask(`update fv.${thing} set gone_at = now() - interval '${days} days' where id = '${id}'`);

test('a photo and a part of a recording are kept a day, for Undo, then gone from both and stay gone, but not the sound handed in', async () => {
  const [photo, part] = (
    await ask(`select concat_ws(' ', (select id from fv.file where class_id = '${full}' and kind = 'page' and handin_id is not null and gone_at is null limit 1),
      (select id from fv.recording_part where class_id = '${full}' and plays is null limit 1))`)
  ).split(' ');
  const old = await ask(`select path || ' ' || thumb_path from public.submission_file where id = '${photo}'`);
  const files = [
    ...old.split(' ').map(path => `student-photos/${path}`),
    `work/${full}/${photo}`,
    `work/${full}/${photo}-small`,
  ];
  // One more part, recorded since the switch and never handed in.
  const loose = randomUUID();
  await ask(`insert into fv.recording_part (id, class_id, student_id, assessment_id, request_id, position, ms, keep, speakers, type, bytes, arrived_at)
      select '${loose}', class_id, student_id, assessment_id, gen_random_uuid(), 9, 9000, '[[0, 9000]]', speakers, 'audio/wav', 100, now()
        from fv.recording_part where id = '${part}';
    update fv.class_log set number = number + 1 where class_id = '${full}'`);
  await keep();
  const path = await ask(`select path from public.recording_part where id = '${loose}'`);
  await ask(
    `insert into storage.objects (bucket_id, name) values ('work', '${full}/${loose}'), ('student-audio', '${path}')`,
  );
  files.push(`work/${full}/${loose}`, `student-audio/${path}`);
  const before_ = await stored();
  for (const each of files) assert.ok(before_.includes(each), each);
  await here('file', photo, false);
  await ask(`update fv.recording_part set gone_at = now() where id in ('${part}', '${loose}')`);
  await keep();
  await ask('call fv.clear_out()');
  await forgetAll();
  assert.deepEqual(await stored(), before_);
  await here('file', photo, true);
  await keep();
  assert.equal(await count('public.submission_file', `id = '${photo}'`), 1);

  await here('file', photo, false);
  await keep();
  await goneFor('file', photo, 2);
  for (const id of [part, loose]) await goneFor('recording_part', id, 2);
  await ask('call fv.clear_out()');
  await keep(true);
  await forgetAll();
  await keep(true);
  assert.deepEqual(
    [
      await tablesWith(photo),
      await count('fv.recording_part', `id in ('${part}', '${loose}')`),
      await count('public.recording_part', `id in ('${part}', '${loose}') and removed_at is null`),
    ],
    ['', 0, 0],
  );
  assert.deepEqual(await stored(), without(before_, files));
});

test('going back copies no file of what was deleted for good, even while it is still in storage', async () => {
  const id = await ask(
    `select id from fv.file where class_id = '${full}' and kind = 'handout' and gone_at is null limit 1`,
  );
  const list = async () => JSON.parse(await ask(`select public.move_files_back('${full}')`)).map(({ name }) => name);
  const name = `${full}/${id}`;
  await ask(
    `delete from storage.objects where bucket_id = 'handout-files' and name = (select path from fv_move.to_send where name = '${name}')`,
  );
  assert.ok((await list()).includes(name));
  await here('file', id, false);
  await goneFor('file', id, 2);
  await ask('call fv.clear_out()');
  assert.ok((await stored()).includes(`work/${name}`));
  assert.ok(!(await list()).includes(name));
  await keep();
  await forgetAll();
});

test('a student deleted for good is in neither database a minute later, nor their files in storage, and the clock never brings them back', async () => {
  const { id, person, name } = await someone();
  await keep();
  const mine = `student_id = '${id}'`;
  const files = [
    ...(await filesOf(mine.replace('student_id', 'enrollment_id'), mine)),
    ...(await stored()).filter(each => each.includes(id)),
  ];
  const [before_, others] = [await stored(), () => ask(`select count(*) from public.enrollment where id <> '${id}'`)];
  const first = await others();
  assert.ok(new Set(files.map(each => each.split('/')[0])).size >= 4, String(files));
  await here('student', id, false);
  await keep();
  await forgetAll();
  assert.match(await tablesWith(name), /fv\.person.*student/);
  assert.deepEqual(await stored(), before_);

  await forever('student', id);
  await keep();
  for (const isWhole of [false, true]) {
    await keep(isWhole);
    assert.equal(await tablesWith(person, name), '');
    // Who was in a group keeps their place in its list: an id that names nobody now.
    assert.equal(await tablesWith(id), 'assessment, fv.assessment');
  }
  await forgetAll();
  assert.deepEqual(await stored(), without(before_, files));
  assert.equal(await others(), first);
});

/** One of the class's own that nothing deleted leans on, of those not here yet. */
const one = (thing, inClass, apart = []) =>
  ask(`select t.id from fv.${thing} t where t.class_id = '${inClass}' and t.gone_at is null and t.id <> all ('{${apart.join()}}'::uuid[])
    ${thing === 'rubric' ? 'and not fv.rubric_is_needed(t.id)' : ''} order by t.id limit 1`);
/** Change history is kept, "at most 2 years, also for a score or an assessment that was deleted" (privacy.html). */
const HISTORY = 'score_audit';
const count = (table, where) => ask(`select count(*) from ${table} where ${where}`).then(Number);

test('work and rubrics deleted forever, at once or a minute after they were deleted, are in neither database and stay so', async () => {
  const gone = [];
  const others = async () =>
    Promise.all(
      ['fv.assessment', 'public.assessment', 'fv.rubric', 'public.rubric'].map(table =>
        count(table, `id <> all ('{${gone.join()}}'::uuid[])`),
      ),
    );
  for (const thing of ['assessment', 'rubric'])
    for (const isAtOnce of [true, false]) {
      const id = await one(thing, wide);
      gone.push(id);
      const first = await others();
      await here(thing, id, false, wide);
      if (!isAtOnce) await keep();
      await forever(thing, id, wide);
      for (const isWhole of [false, true]) {
        await keep(isWhole);
        assert.match(await tablesWith(id), new RegExp(`^(${HISTORY})?$`), `${thing}, at once: ${isAtOnce}`);
      }
      assert.deepEqual(await others(), first);
    }
});

test('what a device deletes for good in today’s app, late, is in neither database, and a late mark can’t bring a student back', async () => {
  const [work, ...students] = (
    await ask(`select concat_ws(' ', (select id from fv.assessment where class_id = '${wide}' and gone_at is null and scoring = 'points' and not is_draft order by id limit 1),
      (select string_agg(id::text, ' ') from (select id from fv.student where class_id = '${wide}' and gone_at is null order by id limit 3) x))`)
  ).split(' ');
  const [there, onlyHere, stays] = students;
  const theirs = (await ask(`select person_id from fv.student where id in ('${there}', '${onlyHere}')`)).split('\n');
  for (const id of [there, onlyHere]) await here('student', id, false, wide);
  await keep();
  await askAs(TEACHER, `select public.delete_withdrawn_student('${there}')`);
  await forever('student', onlyHere, wide);
  await keep(true);
  assert.equal(await tablesWith(...theirs), '');
  const sent = id => askAs(TEACHER, `select public.upsert_score('${id}', '${work}', 3, null, p_made_ms_ago => 60000)`);
  await assert.rejects(sent(onlyHere));
  await sent(stays);
  await keep(true);
  assert.equal(await tablesWith(...theirs), '');
  assert.equal(
    await count('fv.mark_part', `(student_id, assessment_id, part, points) = ('${stays}', '${work}', 'score', 3)`),
    1,
  );

  await here('assessment', work, false, wide);
  await keep();
  const at = await ask(`select deleted_at from public.assessment where id = '${work}'`);
  await askAs(TEACHER, `select public.delete_assessment_forever('${work}', '${at}')`);
  await keep(true);
  assert.equal(await tablesWith(work), HISTORY);
});
