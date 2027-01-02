// Who can see what: an account closed, reopened or signed in to is known on the new side by itself, with the clock on or off,
// and with today's tables closed to teachers. 30 days after it closes all of it is gone, and nothing of anyone else's, or of
// one reopened (privacy.html, "Deleting your account").
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import { makeBoth } from './both.mjs';
import { closeToday, putInStays } from './stays.mjs';

let stop = () => {};
/** Teachers, each with a class. */
let [ada, ben, cy, dot, gus] = [];

before(async () => {
  stop = makeBoth();
  await putInStays();
  const teachers = [];
  for (const name of ['Ada', 'Ben', 'Cy', 'Dot', 'Gus']) teachers.push(await addTeacher(name));
  [ada, ben, cy, dot, gus] = teachers;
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
/** The nightly jobs that go on after the clock has stopped, in their order. */
async function night() {
  await ask('select public.fv_retention_cleanup()');
  await ask('call fv.clear_out()');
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
const goBy = ({ id }, days, and = '0') =>
  ask(`update public.teacher set deleted_at = deleted_at - interval '${days} days' - interval '${and}' where id = '${id}';
    update fv.teacher set gone_at = (select deleted_at from public.teacher where id = '${id}') where id = '${id}'`);
/** Every table, old and new, with this teacher or their class in it. Apart are the lists of files to be taken away, and logs that
    hold only a class's id. */
const tablesWith = ({ id, room }) =>
  ask(`select string_agg(c.oid::regclass::text, ', ' order by c.oid::regclass::text) from pg_class c
    where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('fv', 'public', 'fv_private', 'student_submit', 'fv_move')
      and c.relname not in ('file_to_remove', 'submission_file_removal', 'forgotten', 'to_send', 'stored',
        'watch', 'grade_return_repair_log', 'photo_check_log', 'photo_keep_check', 'attempt')
      and (xpath('count(//row)', query_to_xml(format('select 1 from %s t where t::text ~ %L', c.oid::regclass, '${id}|${room}'), false, false, '')))[1]::text <> '0'`);
/** A new card for a student of theirs. Answers with its code's tag. */
async function cardOf({ room }) {
  const tag = randomUUID().replaceAll('-', '').repeat(2);
  await ask(`update fv.class set student_page = true where id = '${room}';
    insert into fv.card (id, class_id, student_id, seq, code_tag, key_id, works_until)
      select gen_random_uuid(), '${room}', s.id, 9000, '${tag}', repeat('a', 8), current_date + 90
        from fv.student s where s.class_id = '${room}' and s.gone_at is null and not s.page_paused order by s.position, s.id limit 1`);
  return tag;
}
const everything = async ({ id, room }) =>
  ask(`select concat_ws(' ', (select count(*) from fv.class where id in ('${id}', '${room}')), (select count(*) from fv.student where class_id = '${room}'),
    (select count(*) from fv.mark_line where class_id = '${room}'), (select count(*) from fv.file where class_id = '${room}'),
    (select count(*) from public.course where id = '${room}'), (select count(*) from public.enrollment where course_id = '${room}'), (select count(*) from public.score s join public.assessment a on a.id = s.assessment_id where a.course_id = '${room}'))`);

test('with the clock running, closed and reopened is heard on both sides, and so is one closed by hand', async () => {
  await clock();
  assert.equal((await signIn(ben)).deleted_at, null);
  await close(ben);
  await clock();
  assert.equal(await closed(ben), 't t');
  assert.ok((await signIn(ben)).deleted_at);
  assert.equal(await closed(ben), 't t', 'only signed in: they are asked first');
  await reopen(ben);
  await clock();
  assert.equal(await closed(ben), 'f f');
  // Closed by hand, as the operator does.
  await ask(`update public.teacher set deleted_at = now() where id = '${ben.id}'`);
  await clock();
  assert.equal(await closed(ben), 't t');
  await reopen(ben);
  await clock();
  assert.equal(await closed(ben), 'f f');
});

test('the cards of a closed account open nothing from that moment, and do again once it is kept', async () => {
  const tags = await Promise.all([ben, cy].map(each => cardOf(each)));
  const open = async () =>
    Promise.all(tags.map(async tag => JSON.parse(await ask(`select fv.card_opens('${tag}')`)).why ?? 'opens'));
  assert.deepEqual(await open(), ['opens', 'opens']);
  // No night and no clock between: the teacher presses Delete Account and a student scans.
  await close(ben);
  assert.deepEqual(await open(), ['not found', 'opens']);
  await reopen(ben);
  assert.deepEqual(await open(), ['opens', 'opens']);
});

test('with the clock stopped, an account closed is gone after 30 days, alone, and one closed before and kept after stays', async () => {
  await clock();
  const [was, his] = [await everything(cy), await everything(ben)];
  await close(cy);
  await clock();
  await goBy(cy, 20);
  // The clock stops here.
  assert.ok((await signIn(cy)).deleted_at);
  await reopen(cy);
  await close(dot);
  await goBy(dot, 29);
  const hers = await everything(dot);
  await night();
  assert.equal(await everything(dot), hers);
  await reopen(dot);
  await close(dot);
  await goBy(dot, 31);
  await night();
  await night();
  assert.equal(await tablesWith(dot), '');
  assert.deepEqual([await everything(cy), await everything(ben)], [was, his]);
  assert.equal(await closed(cy), 'f f');
});

test('Keep My Account says yes for 30 days, in which nothing goes, and no from then, before anything does', async () => {
  await clock();
  const fay = { id: randomUUID(), email: 'fay@example.test' };
  await ask(`insert into auth.users (id, email) values ('${fay.id}', '${fay.email}')`);
  await signIn(fay);
  await askAs(fay.id, "select public.me('Fay')");
  const was = await everything(ben);
  for (const each of [ben, fay]) await close(each);
  await night();
  assert.deepEqual([await closed(ben), await closed(fay)], ['t t', 't t']);
  // The last hour of the 30 days, with the night's jobs run in it.
  for (const each of [ben, fay]) await goBy(each, 30, '-1 hour');
  await night();
  assert.equal(await everything(ben), was);
  for (const each of [ben, fay]) await reopen(each);
  await night();
  assert.equal(await everything(ben), was);
  assert.deepEqual([await closed(ben), await closed(fay)], ['f f', 'f f']);
  // Just past it. Nothing has gone yet, and nothing can be kept any more, so no part of it is.
  await close(fay);
  await goBy(fay, 30, '1 minute');
  await ask('call fv.clear_out()');
  await assert.rejects(reopen(fay), /no pending deletion/);
  await goBy(fay, 1);
  await night();
  assert.equal(await tablesWith({ id: fay.id, room: fay.id }), '');
  await assert.rejects(reopen(fay), /no pending deletion/);
});

test('once its 30 days are over an account goes whole: none of it can be kept while the night takes it', async () => {
  const two = await addTeacher('Ivy');
  await clock();
  await close(two);
  await goBy(two, 31);
  await ask('select public.fv_retention_cleanup()');
  // Pressed again and again while the night runs, as from a page left open.
  let kept = 0;
  let on = true;
  const pressing = (async () => {
    while (on)
      await reopen(two).then(
        () => (kept += 1),
        () => {},
      );
  })();
  await ask('call fv.clear_out()');
  on = false;
  await pressing;
  assert.equal(kept, 0);
  assert.equal(await tablesWith(two), '');
  assert.equal(await ask(`select count(*) from auth.users where id = '${two.id}'`), '0');
});

test('an account kept on one device while another signs in stays kept', async () => {
  const jo = { id: randomUUID(), email: 'jo@example.test' };
  await ask(`insert into auth.users (id, email) values ('${jo.id}', '${jo.email}')`);
  await signIn(jo);
  await askAs(jo.id, "select public.me('Jo')");
  await close(jo);
  // Gone from today's side, so signing in makes it there again, while the other device's answer is on its way.
  await ask(`delete from public.teacher where id = '${jo.id}'`);
  const signing = ask(`begin;
    select set_config('request.jwt.claims', '{"sub": "${jo.id}", "role": "authenticated"}', true);
    set local role authenticated;
    select public.bootstrap_teacher('${jo.email}', 'Jo');
    select pg_sleep(1.5);
    commit`);
  await ask('select pg_sleep(0.5)');
  await reopen(jo);
  await signing;
  await night();
  assert.equal(await closed(jo), 'f f');
});

test('an account closed by hand is offered back the same day, and its sign-in goes with it, known to the new side or not', async () => {
  const hal = { id: randomUUID(), email: 'hal@example.test' };
  await ask(`insert into auth.users (id, email) values ('${hal.id}', '${hal.email}')`);
  await signIn(hal);
  assert.equal(await ask(`select count(*) from fv.teacher where id = '${hal.id}'`), '0');
  for (const each of [hal, cy]) {
    await ask(`update public.teacher set deleted_at = now() where id = '${each.id}'`);
    assert.ok((await signIn(each)).deleted_at, 'asked whether to keep it');
    await reopen(each);
    assert.equal((await signIn(each)).deleted_at, null);
  }
  await ask(`update public.teacher set deleted_at = now() where id = '${hal.id}'`);
  await night();
  await goBy(hal, 31);
  await night();
  assert.equal(await ask(`select count(*) from auth.users where id = '${hal.id}'`), '0');
  assert.equal(await closed(cy), 'f f');
});

test('an account whose sign-in is deleted has its 30 days too', async () => {
  await clock();
  const [was, his] = [await everything(gus), await everything(ben)];
  await ask(`delete from auth.users where id = '${gus.id}'`);
  await night();
  assert.deepEqual([await everything(gus), await closed(gus)], [was, 't t']);
  await goBy(gus, 29);
  await night();
  assert.equal(await everything(gus), was);
  await goBy(gus, 2);
  await night();
  assert.equal(await tablesWith(gus), '');
  assert.equal(await everything(ben), his);
});

test('an account whose sign-in went while today’s side still had it open has its 30 days, counted once', async () => {
  const kim = await addTeacher('Kim');
  await clock();
  await ask(
    `delete from auth.users where id = '${kim.id}'; update public.teacher set deleted_at = null where id = '${kim.id}'`,
  );
  await night();
  assert.equal(await closed(kim), 't t');
  await goBy(kim, 20);
  const since = () => ask(`select gone_at from fv.teacher where id = '${kim.id}'`);
  const was = await since();
  await night();
  assert.equal(await since(), was);
  await goBy(kim, 11);
  await night();
  assert.equal(await tablesWith(kim), '');
});

test('an Apple sign-in whose account only today’s side knows stays', async () => {
  const lou = { id: randomUUID(), email: 'lou@example.test' };
  await ask(`insert into auth.users (id, email, last_sign_in_at) values ('${lou.id}', '${lou.email}', now() - interval '9 days');
    insert into auth.identities (user_id, provider) values ('${lou.id}', 'apple')`);
  await signIn(lou);
  assert.equal(await ask(`select count(*) from fv.teacher where id = '${lou.id}'`), '0');
  await night();
  assert.equal(await ask(`select count(*) from auth.users where id = '${lou.id}'`), '1');
});

test('with today’s tables closed too, everyone still signs in, and the same holds', async () => {
  await clock();
  await closeToday();
  const was = await everything(cy);
  assert.equal((await signIn(ada)).deleted_at, null);
  const fresh = { id: randomUUID(), email: 'eve@example.test' };
  await ask(`insert into auth.users (id, email) values ('${fresh.id}', '${fresh.email}')`);
  assert.equal((await signIn(fresh)).id, fresh.id);
  await askAs(fresh.id, "select public.me('Eve')");
  for (const each of [fresh, cy]) {
    await close(each);
    assert.ok((await signIn(each)).deleted_at);
    await goBy(each, 20);
    await reopen(each);
    assert.equal((await signIn(each)).deleted_at, null);
  }
  await close(ada);
  await goBy(ada, 31);
  await night();
  await night();
  assert.equal(await tablesWith(ada), '');
  assert.equal(await everything(cy), was);
});
