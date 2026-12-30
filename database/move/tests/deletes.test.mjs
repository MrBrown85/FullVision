// Who can see what: what a teacher deletes for good is gone from both databases and both file stores by the day the privacy
// page gives (privacy.html, "How long it is kept"), with the clock running or stopped, and nothing brings it back. The rest stays.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import {
  TEACHER,
  begin,
  classes,
  filesOf,
  forever,
  forgetAll,
  full,
  goneFor,
  here,
  keep,
  onNew,
  someone,
  stored,
  sweep,
  tablesWith,
  wide,
  without,
} from './deleting.mjs';

let stop = () => {};
before(async () => {
  stop = await begin();
});
after(() => stop());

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
  assert.equal(await tablesWith(person, name), '');
  await ask('call fv_move.forget_all()');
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
const HISTORY = /^((mark|score)_audit(, )?)*$/;
/** A new thing of the class's, on both sides, without the clock. */
async function make(thing, inClass) {
  const id = randomUUID();
  const student = await ask(
    `select id from fv.student where class_id = '${inClass}' and gone_at is null order by id desc limit 1`,
  );
  const puts = {
    observation: { student, words: `Seen ${id}` },
    bulletin: { words: `Said ${id}` },
    form: { title: `Form ${id}` },
    rubric: { name: `Rubric ${id}` },
  }[thing];
  await onNew(
    Object.entries({ here: true, ...puts }).map(([part, put]) => ({ thing, id, part, put })),
    inClass,
  );
  return id;
}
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
        assert.match(await tablesWith(id), HISTORY, `${thing}, at once: ${isAtOnce}`);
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
  assert.match(await tablesWith(work), HISTORY);
});

/** What there is of each kind on each side, by its id. */
const rows = async () =>
  (
    await ask(
      [
        'class course',
        'person student',
        'student enrollment',
        'assessment assessment',
        'rubric rubric',
        'handin submission',
      ]
        .map(pair => pair.split(' '))
        .map(
          ([thing, table]) =>
            `select 'new ' || id as x from fv.${thing} union all select 'today ' || id from public.${table}`,
        )
        .join(' union all ') + ' order by x',
    )
  ).split('\n');

test('nothing goes too soon, or that was not asked: undone, restored, in two classes, moved afresh, or another teacher’s', async () => {
  const [student, person] = (
    await ask(
      `select id || ' ' || person_id from fv.student where class_id = '${wide}' and gone_at is null order by id desc limit 1`,
    )
  ).split(' ');
  const [, , other, theirs] = classes;
  // Another teacher has the last class from now on, on both sides.
  const colleague = randomUUID();
  await ask(`insert into auth.users (id) values ('${colleague}');
    insert into public.teacher (id, email, display_name) values ('${colleague}', 'colleague@example.test', 'A Colleague') on conflict (id) do nothing;
    update public.course set teacher_id = '${colleague}' where id = '${theirs}';
    update public.student set teacher_id = '${colleague}' where id in (select student_id from public.enrollment where course_id = '${theirs}');
    insert into fv.teacher (id, name) values ('${colleague}', 'A Colleague') on conflict do nothing;
    update fv.class_adult set teacher_id = '${colleague}' where class_id = '${theirs}';
    update fv.person set teacher_id = '${colleague}' where id in (select person_id from fv.student where class_id = '${theirs}')`);
  // The same person in a second class of the teacher's, and gone for good from the first.
  const second = randomUUID();
  await onNew(
    [
      { thing: 'student', id: second, part: 'here', put: true },
      { thing: 'student', id: second, part: 'person', put: person },
    ],
    other,
  );
  await keep();
  await here('student', student, false, wide);
  await forever('student', student, wide);

  // Deleted, but not for as long as the page says; and deleted and put back.
  const [late, back, rubric, seen] = [
    await one('assessment', wide),
    await one('assessment', other),
    await one('rubric', other),
    await make('observation', other),
  ];
  await here('assessment', late, false, wide);
  await here('class', other, false, other);
  await keep();
  await ask(
    `update fv.assessment set gone_at = now() - interval '29 days' where id = '${late}'; update fv.class set gone_at = now() - interval '29 days' where id = '${other}'`,
  );
  await keep(true);
  const all = async () =>
    ask(`select concat_ws(' ', (select count(*) from fv.class where id not in (select id from fv.teacher)), (select count(*) from public.course),
      (select count(*) from fv.assessment), (select count(*) from public.assessment), (select count(*) from fv.student), (select count(*) from public.enrollment),
      (select count(*) from fv.person where teacher_id = '${colleague}'), (select count(*) from public.student where teacher_id = '${colleague}'),
      (select count(*) from fv.mark_part m where class_id = '${theirs}' and fv.mark_put(m) is not null), (select count(*) from public.score where course_id = '${theirs}'))`);
  const [first, files] = [await all(), await stored()];
  const nights = async () => {
    for (const each of ['select public.fv_retention_cleanup()', 'call fv.clear_out()', 'call fv_move.forget_all()'])
      await ask(each);
    await sweep();
    await keep(true);
  };
  await nights();
  assert.deepEqual([await all(), await stored()], [first, files]);
  for (const [thing, table, id] of [
    ['student', 'enrollment', second],
    ['person', 'student', person],
    ['assessment', 'assessment', late],
    ['class', 'course', other],
  ])
    assert.deepEqual(
      [await count(`fv.${thing}`, `id = '${id}'`), await count(`public.${table}`, `id = '${id}'`)],
      [1, 1],
      thing,
    );

  // Put back on the last day, each stays, on both sides, however long ago it was first deleted.
  await here('class', other, true, other);
  for (const [thing, id] of [
    ['assessment', back],
    ['rubric', rubric],
    ['observation', seen],
  ]) {
    await here(thing, id, false, other);
    await keep();
    await here(thing, id, true, other);
    await keep();
  }
  await nights();
  assert.deepEqual([await all(), await stored()], [first, files]);
  assert.equal(await count('public.course', `id = '${other}' and deleted_at is null`), 1);
  for (const [table, id] of [
    ['assessment', back],
    ['rubric', rubric],
    ['observation', seen],
  ])
    assert.equal(await count(`public.${table}`, `id = '${id}'`), 1, table);

  // Taken out by hand to be moved afresh: nobody deleted it.
  await ask(`select fv_move.take_out('${theirs}')`);
  await forgetAll();
  await ask(`select fv_move.move('${theirs}')`);
  await keep(true);
  assert.deepEqual([await all(), await stored()], [first, files]);
});

test('what today’s side can’t delete is kept and tried again, says so in the job’s record, and holds up no other class', async () => {
  const [stuck, free] = [await make('bulletin', full), await make('observation', wide)];
  await keep();
  await ask(`create function public.not_yet() returns trigger language plpgsql as 'begin raise exception ''not yet''; end';
    create trigger not_yet before delete on public.bulletin for each row when (old.id = '${stuck}') execute function public.not_yet()`);
  for (const [thing, id, inClass] of [
    ['bulletin', stuck, full],
    ['observation', free, wide],
  ]) {
    await here(thing, id, false, inClass);
    await goneFor(thing, id, 2);
  }
  await ask('call fv.clear_out()');
  for (let run = 0; run < 2; run++)
    await assert.rejects(
      ask('call fv_move.forget_all()'),
      new RegExp(`still on today.s side: ${full} P0001, 1 bulletin`),
    );
  assert.deepEqual(
    [await count('public.bulletin', `id = '${stuck}'`), await count('public.observation', `id = '${free}'`)],
    [1, 0],
  );
  // Nor does the clock bring it back meanwhile: it says there is trouble.
  await ask('update fv_move.watch set looked_at = null; call fv_move.keep_all()');
  assert.equal(await count('fv.bulletin', `id = '${stuck}'`), 0);
  assert.equal(await ask('select class_id from fv_move.watch where trouble is not null'), full);
  await ask('drop trigger not_yet on public.bulletin');
  await forgetAll();
  await keep(true);
  assert.equal(await tablesWith(stuck), '');
});

test('with the clock stopped and today’s tables closed, each thing deleted still goes from both sides, files and all', async () => {
  const [a, b, work] = (
    await ask(`select concat_ws(' ', (select string_agg(id::text, ' ') from (select id from fv.student where class_id = '${wide}' and gone_at is null order by id limit 2) x),
      (select id from fv.assessment where class_id = '${wide}' and gone_at is null and not is_draft order by id desc limit 1))`)
  ).split(' ');
  // Beside them, work deleted a day less long ago and a student only withdrawn, whom nobody asked to delete.
  const [resting, away] = [
    await one('assessment', wide, [work]),
    await ask(
      `select id from fv.student where class_id = '${wide}' and gone_at is null and id not in ('${a}', '${b}') order by id limit 1`,
    ),
  ];
  await here('student', away, false, wide);
  await here('assessment', resting, false, wide);
  await keep();
  await goneFor('assessment', resting, 29);
  // The second handed in a recording they made together.
  const [handin, his, hers] = [randomUUID(), randomUUID(), randomUUID()];
  const part = (
    id,
    by,
    place,
  ) => `(gen_random_uuid(), '${wide}', '${handin}', 'audio', ${place}, 'audio/wav', 100, true, now(), '${id}',
      jsonb_build_object('part', '${id}', 'by', '${by}', 'speakers', array['${a}', '${b}'], 'ms', 9000, 'keep', '[[0, 9000]]'::jsonb, 'peaks', '[]'::jsonb))`;
  await ask(`insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, recording, created_at)
      values ('${handin}', '${wide}', '${b}', '${work}', 1, true, jsonb_build_object('ms', 18000, 'by', '${b}', 'at', now(), 'isLate', false, 'request', gen_random_uuid()), now());
    insert into fv.file (id, class_id, handin_id, kind, position, type, bytes, by_student, arrived_at, stored_as, audio) values ${part(his, a, 0)}, ${part(hers, b, 1)};
    update fv.class_log set number = number + 1 where class_id = '${wide}'`);
  const things = {};
  things.assessment = await one('assessment', wide, [work]);
  for (const thing of ['rubric', 'observation', 'bulletin', 'form']) things[thing] = await make(thing, wide);
  await keep(true);
  await ask(`insert into storage.objects (bucket_id, name) select t.bucket, t.path from fv_move.to_send t where t.class_id = '${wide}' and t.bucket = 'student-audio'
      union all select 'work', t.name from fv_move.to_send t where t.class_id = '${wide}' and t.bucket = 'student-audio'`);

  const person = await ask(`select person_id from fv.student where id = '${a}'`);
  const files = (await stored()).filter(each => each.includes(his) || each.includes(full));
  const before_ = await stored();
  await ask('revoke all on all tables in schema public from anon, authenticated, service_role');
  const [there, handins] = [
    await rows(),
    await ask(`select id from fv.handin where student_id = '${a}' or assessment_id = '${things.assessment}'`),
  ];
  const lasts = { assessment: 31, rubric: 31, observation: 2, bulletin: 2, form: 2, class: 31 };
  for (const [thing, id] of Object.entries(things)) {
    await here(thing, id, false, wide);
    await goneFor(thing, id, lasts[thing]);
  }
  await here('student', a, false, wide);
  await forever('student', a, wide);
  await ask('call fv.clear_out()');
  await ask('call fv_move.forget_all()');
  assert.equal(await tablesWith(a, person, things.observation, things.bulletin, things.form, things.rubric), '');
  assert.match(await tablesWith(things.assessment), HISTORY);
  assert.equal(
    await count('public.submission_recording', `submission_id = '${handin}' and jsonb_array_length(parts) = 1`),
    1,
  );

  const asked = [a, person, things.assessment, things.rubric, ...handins.split('\n')];
  assert.deepEqual(
    await rows(),
    there.filter(each => !asked.includes(each.split(' ')[1])),
  );

  // Then the class with a file of every kind.
  const inIt = (
    await ask(`select id from fv.student where class_id = '${full}' union select person_id from fv.student where class_id = '${full}'
      ${['assessment', 'handin', 'observation', 'bulletin', 'form', 'rubric', 'report'].map(thing => `union select id from fv.${thing} where class_id = '${full}'`).join(' ')}`)
  ).split('\n');
  assert.match(await tablesWith(...inIt), /bulletin.*fv\.bulletin/);
  await here('class', full, false, full);
  await goneFor('class', full, 31);
  await ask('call fv.clear_out()');
  await forgetAll();
  assert.equal(await tablesWith(...inIt), '');
  assert.deepEqual([await count('fv.class', `id = '${full}'`), await count('public.course', `id = '${full}'`)], [0, 0]);
  assert.equal(
    await count('public.student', 'not exists (select 1 from public.enrollment e where e.student_id = student.id)'),
    0,
  );
  assert.deepEqual(await stored(), without(before_, files));
});
