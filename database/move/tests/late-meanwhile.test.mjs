// The clock is stopped, and teachers go on saving while the job looks: on the new side, and from an old app. No save is lost, each
// lands once, and what was typed on the new side stands.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ask, askAs } from '../../throwaway.mjs';
import { begin, onNew, TEACHER, wide } from './deleting.mjs';

let stop = () => {};
let [students, work] = [[], []];
const list = async sql => (await ask(sql)).split('\n').filter(Boolean);
const late = () => ask('call fv_move.late_all()');
const onToday = call => askAs(TEACHER, `select public.${call}`);

before(async () => {
  stop = await begin();
  await late();
  students = await list(
    `select id from fv.student where class_id = '${wide}' and gone_at is null order by position, id`,
  );
  work = await list(
    `select id from fv.assessment where class_id = '${wide}' and scoring = 'points' and gone_at is null and not is_draft order by position, id`,
  );
});
after(() => stop());

const points = async where =>
  JSON.parse(
    await ask(
      `select coalesce(jsonb_object_agg(student_id, points), '{}') from fv.mark_part where part = 'score' and assessment_id = '${where}'`,
    ),
  );

test('a save that lands while the job is at work in its class is brought by the next run', async () => {
  const [first, second] = students;
  await onToday(`upsert_score('${first}', '${work[0]}', 7.5, null)`);
  // A teacher's save here holds the class, so the job waits in the middle; an old app saves; then the class is let go.
  const holding = ask(
    `begin; select 1 from fv.class_log where class_id = '${wide}' for update; select pg_sleep(2); commit`,
  );
  await new Promise(done => setTimeout(done, 400));
  const running = late();
  await new Promise(done => setTimeout(done, 400));
  await onToday(`upsert_score('${second}', '${work[0]}', 8.5, null)`);
  await holding;
  await running;
  // One whose transaction was open all through the run, and began before it.
  const slow = askAs(
    TEACHER,
    `select public.upsert_score('${students[2]}', '${work[0]}', 9.5, null); select pg_sleep(3)`,
  );
  await new Promise(done => setTimeout(done, 400));
  await late();
  await slow;
  await late();
  const said = await points(work[0]);
  assert.deepEqual(
    [first, second, students[2]].map(id => said[id]),
    [7.5, 8.5, 9.5],
  );
});

test('with teachers saving on both sides all the while, each mark is there once and the newer stands', async () => {
  const [mine, theirs] = [students.slice(4, 12), students.slice(12, 20)];
  let isOver = false;
  const job = (async () => {
    while (!isOver) await late();
  })();
  const waits = [];
  const here = (async () => {
    for (const [n, student] of mine.entries()) {
      const from = Date.now();
      await onNew(
        [
          { student, work: work[1], part: 'score', put: { points: n + 1.25, outOf: null } },
          { thing: 'assessment', id: work[1], part: 'title', put: `Here ${n}` },
        ],
        wide,
      );
      waits.push(Date.now() - from);
    }
  })();
  const there = (async () => {
    for (const [n, student] of theirs.entries()) {
      await onToday(`upsert_score('${student}', '${work[1]}', ${n + 1.5}, null)`);
      await onToday(`update_assessment('${work[1]}', '{"title": "There ${n}"}', null)`);
      // The same student too, made an hour ago on a device that was offline: what was typed here is newer.
      await onToday(`upsert_score('${mine[n]}', '${work[1]}', 0.5, null, p_made_ms_ago => 3600000)`);
    }
  })();
  await Promise.all([here, there]);
  isOver = true;
  await job;
  await late();
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
  const said = await points(work[1]);
  assert.deepEqual(
    mine.map(id => said[id]),
    mine.map((_, n) => n + 1.25),
  );
  assert.deepEqual(
    theirs.map(id => said[id]),
    theirs.map((_, n) => n + 1.5),
  );
  assert.equal(await ask(`select title from fv.assessment where id = '${work[1]}'`), 'Here 7');
  console.log('a save here waited, at most (ms):', Math.max(...waits));
  assert.equal(
    await ask(
      `select count(*) from (select 1 from fv.mark_line where assessment_id = '${work[1]}' and part = 'score' group by student_id, points, made_at having count(*) > 1) x`,
    ),
    '0',
  );
});
