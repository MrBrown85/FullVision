// Who can see what, and saves: what one student shared with another is still the other's once the first is deleted for good, on
// both sides, and the class goes on being kept.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import { TEACHER, begin, forever, forgetAll, goneFor, here, keep, tablesWith, wide } from './deleting.mjs';

let stop = () => {};
before(async () => {
  stop = await begin();
});
after(() => stop());

const used = [];
/** Two students of the class nobody has used yet. */
async function pair() {
  const ids = await ask(`select string_agg(id || ' ' || person_id, ',') from (select id, person_id from fv.student
    where class_id = '${wide}' and gone_at is null and id <> all ('{${used.join()}}') order by id limit 2) x`);
  const two = ids.split(',').map(each => each.split(' '));
  used.push(...two.map(([id]) => id));
  return two.map(([id, person]) => ({ id, person }));
}
const goForGood = async ({ id }) => {
  await here('student', id, false, wide);
  await forever('student', id, wide);
};

test('a group stays its members’ when the student who started it is deleted for good, with the clock running or stopped', async () => {
  const works = (
    await ask(`select id from fv.assessment a where class_id = '${wide}' and gone_at is null
      and not exists (select 1 from fv.team t where t.assessment_id = a.id) order by id limit 4`)
  ).split('\n');
  let code = 0;
  const team = async (...members) => {
    const id = randomUUID();
    const joined = members.map(each => ({ student: each.id, joined: new Date().toISOString() }));
    code += 1;
    await ask(`insert into fv.team (id, class_id, assessment_id, code, started_by, members, needs_ok)
        values ('${id}', '${wide}', '${works.shift()}', 'ZZZ${'BCDFG'[code]}', '${members[0].id}', '${JSON.stringify(joined)}', false);
      update fv.class_log set number = number + 1 where class_id = '${wide}'`);
    await keep();
    return id;
  };
  const inOld = id =>
    ask(`select t.started_by || ': ' || string_agg(m.enrollment_id::text, ' ') from public.assessment_team t
      join public.assessment_team_member m on m.team_id = t.id where t.id = '${id}' group by t.id, t.started_by`);
  for (const byTheClock of [true, false]) {
    const [starter, mate] = await pair();
    const shared = await team(starter, mate);
    assert.match(await inOld(shared), new RegExp(`^${starter.id}: `));
    await goForGood(starter);
    await (byTheClock ? keep() : forgetAll());
    assert.equal(await inOld(shared), `${mate.id}: ${mate.id}`);
    assert.equal(await tablesWith(starter.id, starter.person), '');
    // Looked at whole again and again, nobody is said to have started it on the new side, and the class has no trouble.
    for (let pass = 0; pass < 3; pass += 1) await keep(true);
    assert.equal(
      await ask(
        `select started_by is null and members->0->>'student' = '${mate.id}' from fv.team where id = '${shared}'`,
      ),
      't',
    );
    // As it was left on today's side before this: gone, with their places in it.
    await ask(`delete from public.assessment_team where id = '${shared}'`);
    await keep(true);
    assert.equal(await inOld(shared), `${mate.id}: ${mate.id}`);
    // Nobody else in it: it goes.
    const alone = await team(mate);
    await ask(`delete from fv.team where id = '${shared}'`);
    await goForGood(mate);
    await (byTheClock ? keep() : forgetAll());
    assert.equal(await ask(`select count(*) from public.assessment_team where id in ('${alone}', '${shared}')`), '0');
    assert.equal(await tablesWith(mate.id, mate.person), '');
  }
});

test('an observation of two students stays the other’s when one’s is deleted, or they are', async () => {
  for (const isStudent of [false, true]) {
    const words = `Both led the lab ${randomUUID()}`;
    const [one, two] = await pair();
    const old = await askAs(
      TEACHER,
      `select public.create_observation('${wide}', '${words}', null, null, null, array['${one.id}', '${two.id}']::uuid[], null, null, gen_random_uuid())`,
    );
    await askAs(TEACHER, `select public.create_observation_follow_up('${old}', 'Rang home ${words}')`);
    await keep();
    const [first, other] = JSON.parse(
      await ask(
        `select jsonb_agg(jsonb_build_object('note', id, 'student', student_id) order by id <> '${old}') from fv.observation where words = '${words}'`,
      ),
    );
    assert.equal(first.note, old);
    // Still one row on today's side for both, as before the first copy back.
    await ask(`delete from public.observation where id = '${other.note}'; delete from public.observation where follow_up_of = '${other.note}';
      insert into public.observation_student (observation_id, enrollment_id) values ('${old}', '${other.student}')`);
    if (isStudent) await goForGood([one, two].find(({ id }) => id === first.student));
    else {
      await here('observation', first.note, false, wide);
      await goneFor('observation', first.note, 2);
      await ask('call fv.clear_out()');
    }
    await forgetAll();
    const inOld = () =>
      ask(`select string_agg(concat_ws(' ', o.id, s.enrollment_id, o.body), '; ') from public.observation o
        left join public.observation_student s on s.observation_id = o.id where o.body = '${words}'`);
    const inNew = () =>
      ask(`select string_agg(concat_ws(' ', o.id, o.student_id, o.words, f.words), '; ') from fv.observation o
        join fv.followup f on f.observation_id = o.id and f.gone_at is null where o.words = '${words}' and o.gone_at is null`);
    const its = [
      `${other.note} ${other.student} ${words}`,
      `${other.note} ${other.student} ${words} Rang home ${words}`,
    ];
    assert.deepEqual([await inOld(), await inNew()], its);
    assert.equal(await ask(`select count(*) from public.observation where follow_up_of = '${other.note}'`), '1');
    for (let pass = 0; pass < 3; pass += 1) await keep(true);
    assert.deepEqual([await inOld(), await inNew()], its);
  }
});

test('a class is not taken out to be moved afresh once the job is there, which would delete its files', async () => {
  const count = () => ask(`select count(*) from fv.class where id = '${wide}'`);
  await ask("select cron.schedule('fv-forget', '5-55/10 * * * *', 'call fv_move.forget_all()')");
  await assert.rejects(ask(`select fv_move.take_out('${wide}')`), /not taken out/);
  assert.equal(await count(), '1');
  await ask("select cron.unschedule('fv-forget')");
});
