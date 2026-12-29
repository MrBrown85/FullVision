// The storage key asks as a class's teacher, to compare both sides: it is told what that teacher would be, can change nothing,
// and no one signed in can use it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
const OTHER = '00000000-0000-4000-8000-00000000000b';
let [stop, classId, cell] = [() => {}, '', null];

/** As the server's web door does it with the storage key: its own login, then the key's role. */
const byKey = (teacher, call, args) =>
  ask(
    `begin; set local role service_role;
    select public.move_read('${teacher}', ${quoted(call)}, ${quoted(JSON.stringify(args))}); commit;`,
    'authenticator',
  );
const score = () =>
  ask(`select value from public.score where (enrollment_id, assessment_id) = ('${cell.student}', '${cell.work}')`);

before(async () => {
  stop = makeBoth();
  [, classId] = await makeClasses();
  await ask(`do $$ begin create role authenticator login noinherit; exception when duplicate_object then null; end $$;
    alter role authenticator login;
    grant anon, authenticated, service_role to authenticator`);
  await ask(`select rls_test.seed('${OTHER}', 'other@example.test', 'Beta')`);
  await ask(`select fv_move.move('${classId}');`);
  cell = JSON.parse(
    await ask(`select jsonb_build_object('student', s.enrollment_id, 'work', s.assessment_id) from public.score s
      join public.assessment a on a.id = s.assessment_id where a.course_id = '${classId}' and s.value is not null limit 1`),
  );
});
after(() => stop());

test('both sides answer it as they answer the teacher, and a save through it is refused', async () => {
  const whole = { p_device: TEACHER, p_class: classId, p_since: null, p_changes: [] };
  const asTeacher = await askAs(TEACHER, `select public.exchange('${TEACHER}', '${classId}', null, '[]')`);
  assert.deepEqual(JSON.parse(await byKey(TEACHER, 'exchange', whole)), JSON.parse(asTeacher));
  assert.ok(JSON.parse(asTeacher).marks.length > 0);
  assert.equal(JSON.parse(await byKey(TEACHER, 'my_classes', {})).length, 1);

  const first = await score();
  const save = { p_enrollment_id: cell.student, p_assessment_id: cell.work, p_value: Number(first) + 1 };
  await assert.rejects(byKey(TEACHER, 'upsert_score', save), /read-only transaction/);
  assert.equal(await score(), first);
});

test("it sees no other teacher's class, and only the storage key can ask", async () => {
  const theirs = { p_device: OTHER, p_class: classId, p_since: null, p_changes: [] };
  await assert.rejects(byKey(OTHER, 'exchange', theirs), /not your class/);
  const rows = { from: 'assessment', where: 'course_id', in: [classId] };
  assert.ok(JSON.parse(await byKey(TEACHER, 'rows', rows)).length > 0);
  assert.deepEqual(JSON.parse(await byKey(OTHER, 'rows', rows)), []);
  for (const person of [TEACHER, null])
    await assert.rejects(
      askAs(person, `select public.move_read('${TEACHER}', 'my_classes', '{}')`),
      /permission denied/,
    );
});
