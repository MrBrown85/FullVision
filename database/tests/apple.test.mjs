// Who can see what, and saves: what Apple needs to be told when an account goes (functions/apple.sql). It is kept for whoever
// signed in, and nobody signed in or out can read it. The account goes on its own day, whether Apple answers or not, and from
// then on nothing here says whose it was.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { addTeacher } from './world.mjs';

let stop = () => {};
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(() => ask('delete from fv.apple_sign_in; delete from fv.apple_to_end'));

const [WEB, APP] = ['ca.fullvision.web', 'ca.fullvision.teacher'];
/** As its server's own login asks. */
const asServer = call => ask(`set role fv_teacher_cards; select student_submit.${call}`);
const keep = (person, client, token) => asServer(`apple_keep('${person}', '${client}', '${token}')`);
const toEnd = async () => JSON.parse(await asServer('apple_batch(50)'));
const clearOut = () => ask('call fv.clear_out()');
const closedFor = (id, days) =>
  ask(`update fv.teacher set gone_at = now() - interval '${days} days' where id = '${id}'`);
const signIns = id => ask(`select count(*) from auth.users where id = '${id}'`);
/** Someone Supabase has a sign-in for, and nothing more: no account. */
async function addSignIn(ways, days) {
  const id = randomUUID();
  await ask(`insert into auth.users (id, email, last_sign_in_at) values ('${id}', '${id}@example.com', now() - interval '${days} days');
    insert into auth.identities (user_id, provider) select '${id}', unnest('{${ways}}'::text[])`);
  return id;
}

test('an account goes after its 30 days whether Apple is told yet or not, and what is left to tell says nobody’s', async () => {
  const [going, staying] = [await addTeacher(), await addTeacher()];
  const [old, web, app, other] = Array.from({ length: 4 }, () => `r.${randomUUID()}`);
  await keep(going, WEB, old);
  await keep(going, WEB, web); // signed in again: the newest is the one that works
  await keep(going, APP, app);
  await keep(staying, WEB, other);
  await closedFor(going, 29);
  await clearOut();
  assert.deepEqual(await toEnd(), []);

  await closedFor(going, 31);
  await clearOut();
  assert.equal(await signIns(going), '0');
  const left = await toEnd();
  assert.deepEqual(left.map(({ client, token }) => [client, token]).sort(), [
    [APP, app],
    [WEB, web],
  ]);
  assert.equal(await ask(`select count(*) from fv.apple_to_end t where t::text ~ '${going}'`), '0');
  assert.equal(await ask(`select count(*) from fv.apple_sign_in where teacher_id = '${going}'`), '0');
  assert.equal(await ask(`select token from fv.apple_sign_in where teacher_id = '${staying}'`), other);

  // Apple was told of one. The other is asked for again.
  await asServer(`apple_done(array[${left.find(({ token }) => token === app).number}])`);
  assert.deepEqual(
    (await toEnd()).map(({ token }) => token),
    [web],
  );
  // Never told in 30 days: it goes all the same.
  await ask(`update fv.apple_to_end set asked_at = now() - interval '31 days'`);
  assert.deepEqual(await toEnd(), []);
  assert.equal(await ask('select count(*) from fv.apple_to_end'), '0');
});

test('an account kept after all keeps its Apple sign-in', async () => {
  const teacher = await addTeacher();
  const token = `r.${randomUUID()}`;
  await keep(teacher, APP, token);
  await closedFor(teacher, 31);
  await ask(`update fv.teacher set gone_at = null where id = '${teacher}'`);
  await clearOut();
  assert.deepEqual(await toEnd(), []);
  assert.equal(await ask(`select token from fv.apple_sign_in where teacher_id = '${teacher}'`), token);
});

test('an Apple sign-in with no account goes a day later, and no other sign-in does', async () => {
  const token = `r.${randomUUID()}`;
  const left = await addSignIn('apple', 2); // I Already Have One
  const asked = await addSignIn('apple', 0); // at the question now
  const unconfirmed = await addSignIn('email', 400);
  const both = await addSignIn('email,apple', 2);
  const teacher = await addTeacher();
  await ask(`insert into auth.identities (user_id, provider) values ('${teacher}', 'apple');
    update auth.users set last_sign_in_at = now() - interval '400 days' where id = '${teacher}'`);
  await keep(left, WEB, token);
  await clearOut();
  assert.equal(await signIns(left), '0');
  for (const id of [asked, unconfirmed, both, teacher]) assert.equal(await signIns(id), '1');
  assert.deepEqual(
    (await toEnd()).map(each => each.token),
    [token],
  );
});

test('nobody signed in or out can read, add or end one, and nothing is kept for nobody', async () => {
  const [teacher, other] = [await addTeacher(), await addTeacher()];
  const token = `r.${randomUUID()}`;
  await keep(teacher, WEB, token);
  for (const person of [teacher, other, null])
    for (const asks of [
      'select token from fv.apple_sign_in',
      'select token from fv.apple_to_end',
      `select student_submit.apple_keep('${teacher}', '${WEB}', 'theirs')`,
      'select student_submit.apple_batch(50)',
      'select student_submit.apple_done(array[1])',
      'select fv.apple_call()',
    ])
      await assert.rejects(askAs(person, asks), /42501/, `${person} ${asks}`);
  await keep(randomUUID(), WEB, 'nobody’s');
  assert.equal(await ask('select string_agg(token, chr(32)) from fv.apple_sign_in'), token);
});

test('the clock calls the server only when there is something to tell Apple', async () => {
  await ask(`delete from vault.decrypted_secrets where name in ('fv_photo_sweep_url', 'fv_photo_sweep_secret');
    insert into vault.decrypted_secrets (name, decrypted_secret) values
      ('fv_photo_sweep_url', 'https://x.test/functions/v1/student-submit?forceFunctionRegion=ca-central-1'),
      ('fv_photo_sweep_secret', '${'5e'.repeat(32)}')`);
  assert.equal(await ask('select fv.apple_call()'), '');
  await ask(`insert into fv.apple_to_end (client, token) values ('${WEB}', 'r.1')`);
  assert.notEqual(await ask('select fv.apple_call()'), '');
});
