// Who can see what: an account closed, reopened or signed in to is known on the new side by itself, with the clock on or off,
// and with today's tables closed to teachers. 30 days after it closes all of it is gone, and nothing of anyone else's, or of
// one reopened (privacy.html, "Deleting your account").
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import { closeToday, makeAsLive } from './as-live.mjs';

let stop = () => {};
/** Three teachers, each with a class of everything. */
let [ada, ben, cy] = [];

before(async () => {
  stop = await makeAsLive();
  [ada, ben, cy] = [await addTeacher('Ada'), await addTeacher('Ben'), await addTeacher('Cy')];
});
after(() => stop());

/** The first has a class with something of everything, the others a bigger one. */
async function addTeacher(name) {
  const [id, email] = [randomUUID(), `${name.toLowerCase()}@example.test`];
  const room = await ask(
    name === 'Ada'
      ? `create temp table made as select rls_test.seed('${id}', '${email}', '${name}') as ids;
         reset role;
         do $$ begin perform rls_test.fill(ids) from made; perform rls_test.store((ids->>'course')::uuid) from made; end $$;
         select ids->>'course' from made`
      : `insert into auth.users (id, email) values ('${id}', '${email}');
         insert into public.teacher (id, email, display_name) values ('${id}', '${email}', '${name}');
         select rls_test.wide('${id}', 1)`,
  );
  await ask(`do $$ begin perform rls_test.store('${room}'); end $$; select fv_move.move('${room}')`);
  return { id, room, email };
}

const clock = async () => {
  await ask('update fv_move.watch set looked_at = null');
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
};
/** The jobs that go on after the clock has stopped, as each night has them. */
async function night() {
  await ask('select public.fv_retention_cleanup()');
  await ask('call fv.clear_out()');
  await ask('call fv_move.forget_all()');
}
const signIn = async ({ id, email }) =>
  JSON.parse(await askAs(id, `select public.bootstrap_teacher('${email}', 'Teacher')`));
const close = ({ id }) => askAs(id, 'select public.soft_delete_teacher()');
const reopen = ({ id }) => askAs(id, 'select public.restore_teacher()');
/** What each side has as the day it was closed. */
const closed = async ({ id }) =>
  ask(
    `select concat_ws(' ', (select gone_at is not null from fv.teacher where id = '${id}'), (select deleted_at is not null from public.teacher where id = '${id}'))`,
  );
/** The days go by, for both sides. */
const goBy = ({ id }, days) =>
  ask(`update public.teacher set deleted_at = deleted_at - interval '${days} days' where id = '${id}';
    update fv.teacher set gone_at = (select deleted_at from public.teacher where id = '${id}') where id = '${id}'`);
/** Every table, old and new, with this teacher or their class in it. Apart are the lists of files to be taken away, and logs that
    hold only a class's id. */
const tablesWith = ({ id, room }) =>
  ask(`select string_agg(c.oid::regclass::text, ', ' order by c.oid::regclass::text) from pg_class c
    where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('fv', 'public', 'fv_private', 'student_submit', 'fv_move')
      and c.relname not in ('file_to_remove', 'submission_file_removal', 'forgotten', 'to_send', 'stored',
        'watch', 'grade_return_repair_log', 'photo_check_log', 'photo_keep_check', 'attempt')
      and (xpath('count(//row)', query_to_xml(format('select 1 from %s t where t::text ~ %L', c.oid::regclass, '${id}|${room}'), false, false, '')))[1]::text <> '0'`);
const everything = async ({ id, room }) =>
  ask(`select concat_ws(' ', (select count(*) from fv.class where id in ('${id}', '${room}')), (select count(*) from fv.student where class_id = '${room}'),
    (select count(*) from fv.mark_line where class_id = '${room}'), (select count(*) from fv.file where class_id = '${room}'),
    (select count(*) from public.course where id = '${room}'), (select count(*) from public.enrollment where course_id = '${room}'), (select count(*) from public.score s join public.assessment a on a.id = s.assessment_id where a.course_id = '${room}'))`);

test('with the clock running, closed and reopened is heard on both sides, and one closed by hand on either', async () => {
  await clock();
  assert.equal((await signIn(ben)).deleted_at, null);
  await close(ben);
  assert.equal(await closed(ben), 't t');
  await clock();
  assert.equal(await closed(ben), 't t');
  assert.ok((await signIn(ben)).deleted_at);
  assert.equal(await closed(ben), 't t', 'only signed in: they are asked first');
  await reopen(ben);
  await clock();
  assert.equal(await closed(ben), 'f f');
  for (const [table, day] of [
    ['public.teacher', 'deleted_at'],
    ['fv.teacher', 'gone_at'],
  ]) {
    await ask(`update ${table} set ${day} = now() where id = '${ben.id}'`);
    await clock();
    assert.equal(await closed(ben), 't t', table);
    await reopen(ben);
    await clock();
    assert.equal(await closed(ben), 'f f', table);
  }
});

test('with the clock stopped and today’s tables closed, everyone still signs in, and an account closed is gone after 30 days, alone', async () => {
  await clock();
  const [was, his] = [await everything(cy), await everything(ben)];
  // Cy closes before the clock stops, and comes back after.
  await close(cy);
  await clock();
  await goBy(cy, 20);
  await closeToday();
  assert.equal((await signIn(ada)).deleted_at, null);
  const fresh = { id: randomUUID(), email: 'dee@example.test' };
  await ask(`insert into auth.users (id, email) values ('${fresh.id}', '${fresh.email}')`);
  assert.equal((await signIn(fresh)).id, fresh.id);
  await askAs(fresh.id, "select public.me('Dee')");
  await close(fresh);
  assert.ok((await signIn(fresh)).deleted_at);
  await reopen(fresh);
  assert.equal((await signIn(fresh)).deleted_at, null);

  assert.ok((await signIn(cy)).deleted_at);
  await reopen(cy);
  await close(ada);
  await goBy(ada, 29);
  const hers = await everything(ada);
  await night();
  assert.equal(await everything(ada), hers);
  await reopen(ada);
  await close(ada);
  await goBy(ada, 31);
  await night();
  await night();
  assert.equal(await tablesWith(ada), '');
  assert.deepEqual([await everything(cy), await everything(ben)], [was, his]);
  assert.equal(await closed(cy), 'f f');
  // Nobody has it any more, so nothing opens for them.
  assert.equal(await ask(`select count(*) from fv.class_adult where teacher_id = '${ada.id}'`), '0');
});
