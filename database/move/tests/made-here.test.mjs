// A save: what is made on the new side is there once, however often the clock looks at its copy on today's side.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { slotId } from '../../../layer/slot.ts';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
let [stop, room] = [() => {}, ''];

/** The clock, looking through the whole class. */
async function keep() {
  await ask('update fv_move.watch set looked_at = null');
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
}
before(async () => {
  stop = makeBoth();
  [room] = await makeClasses();
  await ask(`select fv_move.move('${room}')`);
  await keep();
});
after(() => stop());

/** How many of each kind the class has. */
const counts = async () =>
  JSON.parse(
    await ask(`select jsonb_object_agg(t.thing, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from fv.%I where class_id = %L', t.thing, '${room}'), false, true, '')))[1]::text::integer)
      from (select distinct thing from fv.field where thing not in ('class', 'person', 'preference', 'starter', 'sentence', 'wording')) t`),
  );

test('one of each thing made on the new side is still one after four looks by the clock', async () => {
  const [student, work] = (
    await ask(`select concat_ws(' ', (select id from fv.student where class_id = '${room}' and gone_at is null order by id limit 1),
      (select a.id from fv.assessment a where a.class_id = '${room}' and a.gone_at is null and not a.is_draft
          and not exists (select 1 from fv.handin h where h.assessment_id = a.id) order by a.id limit 1))`)
  ).split(' ');
  const ids = Object.fromEntries(
    'handin page original sound part handout handoutPage picture bulletin bulletinPage onPage onWriting onSound reminder all printed rubricPrint copy competency observation followup form ask'
      .split(' ')
      .map(name => [name, randomUUID()]),
  );
  const stored = { bytes: 100, sha256: 'ab'.repeat(32) };
  const image = { type: 'image/jpeg', width: 10, height: 10, ...stored };
  // Work a student sent: a page, the Word file it came from, its writing and a recording, as the page's server puts them in.
  await ask(`insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, writing, recording, created_at)
      select '${ids.handin}', '${room}', '${student}', '${work}', 1, true, (select writing from fv.handin where writing is not null limit 1),
             jsonb_build_object('ms', 9000, 'by', '${student}', 'at', now(), 'isLate', false, 'request', gen_random_uuid()), now();
    insert into fv.file (id, class_id, handin_id, position, kind, type, bytes, small_bytes, sha256, width, height, by_student, arrived_at)
      values ('${ids.page}', '${room}', '${ids.handin}', 1, 'page', 'image/jpeg', 100, 50, repeat('ab', 32), 10, 10, true, now());
    insert into fv.file (id, class_id, handin_id, kind, type, bytes, sha256, by_student, arrived_at)
      values ('${ids.original}', '${room}', '${ids.handin}', 'original', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 100, repeat('ab', 32), true, now());
    insert into fv.recording_part (id, class_id, student_id, assessment_id, request_id, position, ms, keep, speakers, type, bytes, arrived_at)
      values ('${ids.part}', '${room}', '${student}', '${work}', gen_random_uuid(), 1, 9000, '[[0, 9000]]', array['${student}'::uuid], 'audio/wav', 100, now());
    insert into fv.file (id, class_id, handin_id, position, kind, type, bytes, by_student, arrived_at, stored_as, audio)
      values ('${ids.sound}', '${room}', '${ids.handin}', 1, 'audio', 'audio/wav', 100, true, now(), '${ids.part}',
              jsonb_build_object('part', '${ids.part}', 'by', '${student}', 'speakers', array['${student}'], 'ms', 9000, 'keep', '[[0, 9000]]'::jsonb, 'peaks', '[]'::jsonb))`);
  const { onWriting: comment, onSound: moment } = ids;
  const made = {
    competency: { [ids.competency]: { name: 'Listening' } },
    file: {
      [ids.handout]: { work, kind: 'handout', title: 'Checklist', type: 'application/pdf', ...stored },
      [ids.handoutPage]: { work, partOf: ids.handout, kind: 'page', position: 1, ...image },
      [ids.picture]: { work, kind: 'picture', title: 'A map', ...image },
      [ids.bulletinPage]: { bulletin: ids.bulletin, kind: 'page', ...image },
    },
    bulletin: {
      [ids.bulletin]: { words: 'Bring a map.', files: [{ name: 'Map', kind: 'photo', pages: [ids.bulletinPage] }] },
    },
    reminder: { [ids.reminder]: { bulletin: ids.bulletin, student }, [ids.all]: { bulletin: ids.bulletin } },
    markup: {
      [ids.onPage]: { handin: ids.handin, file: ids.page, put: { type: 'tick', x: 0.5, y: 0.5, place: 1 } },
      [comment]: { handin: ids.handin, put: { start: 0, end: 2, text: 'Clear opening', place: 1 } },
      [moment]: { handin: ids.handin, put: { at: 1000, text: 'Slow down here', place: 2 } },
    },
    printed: {
      [ids.printed]: {
        student,
        report: 1,
        copy: ids.copy,
        paper: 'letter',
        sheets: 1,
        hash: 'h1',
        printedAt: '2026-12-29T17:00:00Z',
        pages: '<p>Report</p>',
      },
      [ids.rubricPrint]: { student, work, hash: 'h2', printedAt: '2026-12-29T17:00:00Z' },
    },
    observation: { [ids.observation]: { student, words: 'Asked good questions' } },
    followup: { [ids.followup]: { observation: ids.observation, kind: 'called_home', words: 'Still does' } },
    form: { [ids.form]: { title: 'How It Went' } },
    ask: { [ids.ask]: { form: ids.form, words: 'What went well?', kind: 'text' } },
    noschool: { [slotId('noschool', room, '2027-02-15')]: { day: '2027-02-15', moves: [] } },
    selfassessment: {
      [slotId('self', student, 5)]: {
        student,
        term: 5,
        COM: { step: 2, words: 'I listen', goal: '', at: '2026-12-29T17:00:00Z' },
      },
    },
    progress: {
      [slotId('progress', student, ids.competency)]: {
        student,
        competency: ids.competency,
        goal: { words: 'Read more', at: '2026-12-29T17:00:00Z' },
      },
    },
  };
  const order = [
    'competency',
    'bulletin',
    ...Object.keys(made).filter(thing => !['competency', 'bulletin'].includes(thing)),
  ];
  for (const thing of order) {
    const edits = Object.entries(made[thing]).flatMap(([id, puts]) =>
      Object.entries({ here: true, ...puts }).map(([part, put]) => ({ thing, id, part, put })),
    );
    const change = quoted(JSON.stringify([{ id: randomUUID(), age: 0, edits }]));
    const said = JSON.parse(
      await askAs(TEACHER, `select public.exchange('${randomUUID()}', '${room}', null, ${change}::jsonb)`),
    );
    assert.equal(said.outcomes[0].is, 'done', thing + JSON.stringify(said.outcomes));
  }
  await ask(
    `update fv.file set arrived_at = now() where class_id = '${room}' and arrived_at is null and type is not null`,
  );

  const first = await counts();
  for (let look = 0; look < 4; look++) await keep();
  assert.deepEqual(await counts(), first);
});
