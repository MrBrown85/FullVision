// What the tests of deleting share (deletes.test.mjs, deletes-alone.test.mjs).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

export const TEACHER = '00000000-0000-4000-8000-00000000000a';
/** `full`: a class with something of everything. `wide`: a bigger one. */
export let [classes, full, wide] = [[], '', ''];

/** Both databases, with the classes moved and their files stored. Answers with how to stop. */
export async function begin() {
  const stop = makeBoth();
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
  return stop;
}

/** What the new app sends. */
export async function onNew(edits, inClass = full) {
  const change = quoted(JSON.stringify([{ id: randomUUID(), age: 0, edits }]));
  const said = JSON.parse(
    await askAs(TEACHER, `select public.exchange('${randomUUID()}', '${inClass}', null, ${change}::jsonb)`),
  );
  assert.deepEqual([said.outcomes[0].is, said.outcomes[0].passedOver], ['done', []], JSON.stringify(said.outcomes));
}
export const here = (thing, id, put, inClass) => onNew([{ thing, id, part: 'here', put }], inClass);
export const forever = (thing, id, inClass) => onNew([{ thing, id, part: 'forever', put: true }], inClass);

/** The clock, as it runs, and as it looks through every class whole. Whatever went wrong fails the test. */
export async function keep(isWhole = false) {
  if (isWhole) await ask('update fv_move.watch set looked_at = null');
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
}

/** Every table, old and new, with any of these in it. Apart are the lists of what was or is to be taken away, which hold only
    ids, and what today's app keeps for 30 days of each save it was sent. */
export const tablesWith = async (...said) =>
  ask(`select string_agg(c.oid::regclass::text, ', ' order by c.oid::regclass::text) from pg_class c
    where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('fv', 'public', 'fv_private', 'student_submit', 'fv_move')
      and c.relname not in ('file_to_remove', 'submission_file_removal', 'forgotten', 'to_send', 'stored', 'fv_idempotency')
      and (xpath('count(//row)', query_to_xml(format('select 1 from %s t where t::text ~ %L', c.oid::regclass, ${quoted(said.join('|'))}), false, false, '')))[1]::text <> '0'`);

/** A student of the class with work handed in, given a last name nobody else has. */
export async function someone(inClass = full) {
  const name = `Zz${randomUUID().slice(0, 8)}`;
  const [id, person] = (
    await ask(`select s.id || ' ' || s.person_id from fv.student s where s.class_id = '${inClass}' and s.gone_at is null
      order by (select count(*) from fv.file f join fv.handin h on h.id = f.handin_id where h.student_id = s.id) desc, s.id limit 1`)
  ).split(' ');
  await onNew([{ thing: 'person', id: person, part: 'lastName', put: name }], inClass);
  return { id, person, name };
}

/** What is stored, in every bucket, old and new. */
export const stored = async () =>
  (await ask(`select bucket_id || '/' || name from storage.objects order by 1`)).split('\n').filter(Boolean);
/** The job of its own, by the clock, and then what takes the files away, on both sides, as the page's server does it. */
export async function forgetAll() {
  await ask('call fv_move.forget_all()');
  await sweep();
}
export async function sweep() {
  for (const side of ['student_submit', 'student_new']) {
    const { items } = JSON.parse(await ask(`select ${side}.removal_batch(1000)`));
    if (!items.length) continue;
    await ask(`delete from storage.objects o using jsonb_to_recordset(${quoted(JSON.stringify(items))}) x (bucket text, path text)
      where (o.bucket_id, o.name) = (x.bucket, x.path)`);
    await ask(`select ${side}.removal_done('{${items.map(item => item.id).join()}}')`);
  }
}
/** The stored files of what was handed in, by today's rows and the new ones. `which`: of today's submission as s, the new hand-in as h. */
export const filesOf = async (submissions, handins) =>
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
export const without = (all, gone) => all.filter(each => !gone.includes(each));

/** The days go by for something deleted, on the new side: today's hears only of what the clock or the job brings it. */
export const goneFor = (thing, id, days) =>
  ask(`update fv.${thing} set gone_at = now() - interval '${days} days' where id = '${id}'`);
