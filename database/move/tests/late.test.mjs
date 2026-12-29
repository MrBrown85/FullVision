// A mark that waited on a device while its class moved: sent to today's tables as ever, it is brought over by the time it was
// really made. The newer stands, whichever side it was given on.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
const MINUTE = 60_000;
let stop = () => {};
let classId = '';
/** Four students with a score on one piece out of points. */
let cells = [];

before(async () => {
  stop = makeBoth();
  [, , classId] = await makeClasses();
  await ask(`select fv_move.move('${classId}')`);
  const rows =
    await ask(`select jsonb_agg(x) from (select m.student_id as student, m.assessment_id as work, m.points from fv.mark_part m
     join fv.assessment a on a.id = m.assessment_id and a.scoring = 'points' and not a.is_draft
     where m.class_id = '${classId}' and m.part = 'score' and m.points is not null
       and not exists (select 1 from fv.mark_part s where s.part = 'status' and (s.student_id, s.assessment_id) = (m.student_id, m.assessment_id))
     order by a.position, m.student_id limit 6) x`);
  cells = JSON.parse(rows);
});
after(() => stop());

/** On today's side, as a device sends a save it had waiting. */
const today = ({ student, work }, points, minutesAgo) =>
  askAs(
    TEACHER,
    `select public.upsert_score('${student}', '${work}', ${points}, null, p_made_ms_ago => ${Math.round(minutesAgo * MINUTE)})`,
  );
/** On the new side, as the new app sends one. */
const onNew = async ({ student, work }, part, put, minutesAgo) => {
  const change = [{ id: randomUUID(), age: Math.round(minutesAgo * MINUTE), edits: [{ student, work, part, put }] }];
  const said = JSON.parse(
    await askAs(
      TEACHER,
      `select public.exchange('${randomUUID()}', '${classId}', null, ${quoted(JSON.stringify(change))}::jsonb)`,
    ),
  );
  assert.equal(said.outcomes[0].is, 'done', JSON.stringify(said.outcomes));
};
const late = async () => JSON.parse(await ask(`select fv_move.late('${classId}')`));
const now = async ({ student, work }, part = 'score') =>
  JSON.parse(
    (await ask(
      `select fv.mark_put(m) from fv.mark_part m where student_id = '${student}' and assessment_id = '${work}' and part = '${part}'`,
    )) || 'null',
  );

test('with nothing late, nothing is brought over and no mark changes', async () => {
  const marks = () =>
    ask(
      `select md5(string_agg(fv.mark_put(m)::text || m.made_at, '' order by m::text)) from fv.mark_part m where class_id = '${classId}'`,
    );
  const first = await marks();
  assert.deepEqual(await late(), { marks: 0, reports: 0, things: 0 });
  assert.equal(await marks(), first);
});

test('a mark made before the switch and sent after it lands, once', async () => {
  const [cell] = cells;
  await today(cell, 3.5, 90);
  assert.equal((await late()).marks, 1);
  assert.equal((await now(cell)).points, 3.5);
  assert.equal((await late()).marks, 0);
});

test('one older than a mark given since in the new app does not cover it, and one newer does', async () => {
  const [, older, newer] = cells;
  await onNew(older, 'score', { points: 6.5, outOf: null }, 30);
  await today(older, 1.5, 60);
  await onNew(newer, 'score', { points: 6.5, outOf: null }, 60);
  await today(newer, 2.5, 30);
  await late();
  assert.equal((await now(older)).points, 6.5);
  assert.equal((await now(newer)).points, 2.5);
});

test('a comment written since in the new app stays when a late score comes for the same work', async () => {
  const [, , , cell] = cells;
  await onNew(cell, 'comment', 'Written after the switch', 5);
  await today(cell, 4.5, 90);
  await late();
  assert.equal(await now(cell, 'comment'), 'Written after the switch');
  assert.equal((await now(cell)).points, 4.5);
});

test('a score cleared before the switch is cleared, and one typed since is not', async () => {
  const [, , , , cleared, kept] = cells;
  const clear = ({ student, work }, minutesAgo) =>
    askAs(TEACHER, `select public.clear_score('${student}', '${work}', p_made_ms_ago => ${minutesAgo * MINUTE})`);
  await clear(cleared, 60);
  await onNew(kept, 'score', { points: 5.5, outOf: null }, 10);
  await clear(kept, 60);
  await late();
  assert.equal(await now(cleared), null);
  assert.equal((await now(kept)).points, 5.5);
});

test('an observation and a report’s words that waited come too, and then nothing of today’s is missing', async () => {
  const [{ student }] = cells;
  await askAs(
    TEACHER,
    `select public.create_observation('${classId}', 'Seen before the switch', null, null, null, array['${student}']::uuid[], null, null, gen_random_uuid())`,
  );
  await askAs(
    TEACHER,
    `select public.save_term_rating('${student}', 1, '{"narrative_html": "Written before the switch"}'::jsonb)`,
  );
  const said = await late();
  assert.equal(said.things, 1);
  assert.equal(said.reports, 1);
  assert.equal(
    await ask(`select words from fv.observation where class_id = '${classId}' and student_id = '${student}'`),
    'Seen before the switch',
  );
  assert.equal(
    await ask(`select words from fv.report where class_id = '${classId}' and student_id = '${student}'`),
    'Written before the switch',
  );
  assert.equal(
    await ask(
      `select string_agg(table_name || '.' || column_name || ' ' || example, ', ') from fv_move.missing('${classId}') where table_name not in ('score')`,
    ),
    '',
  );
});
