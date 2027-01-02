// Who can see what, and saves: what is deleted for good, and when. The new database only. Every length of time here is the
// privacy page's (privacy.html, "How long it is kept"): what is due is gone from every table, and nothing else is touched.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { putFile, storedNames, sweep } from './student-app.mjs';
import {
  addAdult,
  addClass,
  addTeacher,
  change,
  deviceFor,
  fields,
  level,
  newStudent,
  stored,
  undoOf,
} from './world.mjs';
import { storedThing, words } from './world.mjs';

let stop = () => {};
let owner, mine, laptop;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  owner = await addTeacher();
  await server.signIn(owner);
  mine = await addClass(owner);
  laptop = deviceFor(owner, mine);
});

const clearOut = () => ask('call fv.clear_out()');
const press = async edits => {
  const each = change(edits);
  const { outcomes } = await laptop.send([each]);
  assert.deepEqual(outcomes, [{ id: each.id, is: 'done', passedOver: [] }]);
  return each.id;
};
/** The tables that still have any of these in them, but for the list of stored files to remove. */
const tablesWith = async (...found) =>
  (
    await ask(`select string_agg(c.relname, ', ' order by c.relname) from pg_class c
      where c.relnamespace = 'fv'::regnamespace and c.relkind = 'r' and c.relname <> 'file_to_remove'
        and (xpath('count(//row)', query_to_xml(format('select 1 from fv.%I t where t::text ~ %L', c.relname, '${found.join('|')}'),
             false, false, '')))[1]::text <> '0'`)
  ).trim();
const toRemove = async room =>
  (await ask(`select file_id from fv.file_to_remove where class_id = '${room.id}' order by 1`)).split('\n').sort();
const goneFor = (table, id, days) =>
  ask(`update fv.${table} set gone_at = now() - interval '${days} days' where id = '${id}'`);

/** Work handed in, with a mark on it, a recording and one cut off: all a student has stored. Answers with its files. */
async function handIn(room, student, said) {
  const [handin, file, sound, take] = Array.from({ length: 4 }, () => randomUUID());
  await server.addHandin(room, { id: handin, file, student });
  const about = `'${room.id}', '${student}', '${room.lab}'`;
  await ask(`insert into fv.recording_part (id, class_id, student_id, assessment_id, request_id, position, ms, keep, speakers, type, bytes, arrived_at)
      values ('${sound}', ${about}, gen_random_uuid(), 1, 9000, '[[0, 9000]]', array['${student}'::uuid], 'audio/wav', 9, now());
    insert into fv.file (id, class_id, handin_id, kind, type, bytes, by_student, arrived_at, audio, stored_as)
      values (gen_random_uuid(), '${room.id}', '${handin}', 'audio', 'audio/wav', 9, true, now(), '{"by": "${student}", "speakers": []}', '${sound}');
    insert into fv.take (id, class_id, student_id, assessment_id, type, device) values ('${take}', ${about}, 'audio/wav', repeat('a', 64))`);
  const put = { type: 'note', x: 0.5, y: 0.5, text: said };
  const markup = randomUUID();
  await deviceFor(room.owner, room).send([change(fields('markup', markup, { here: true, handin, file, put }))]);
  return { handin, file, sound, take, markup };
}

test('30 days after a class is deleted nothing of it is left, nor of a student only in it, and until then all of it is', async () => {
  const [kept, theirs] = [await addClass(owner), await addClass(await addTeacher())];
  const said = `Well done ${randomUUID()}`;
  // Ada is in the class that stays as well. A row copied from another rubric's names it.
  await deviceFor(owner, kept).send([change(fields('student', randomUUID(), { here: true, person: mine.adaPerson }))]);
  const copy = { rubric: randomUUID(), row: randomUUID() };
  await press([
    ...fields('rubric', copy.rubric, { here: true, name: 'Lab Again' }),
    ...fields('criterion', copy.row, { here: true, rubric: copy.rubric, name: 'Method', copyOf: mine.method }),
    level(mine, mine.ben, 3),
    words(mine, mine.ben, 'comment', said),
  ]);
  const { file, sound, take } = await handIn(mine, mine.ben, said);
  for (const room of [mine, kept, theirs]) await deviceFor(room.owner, room).send([change([level(room, room.ada, 4)])]);
  await goneFor('class', kept.id, 29);
  await goneFor('class', mine.id, 31);
  await clearOut();
  assert.equal(await tablesWith(mine.id, mine.ben, mine.benPerson, said), '');
  assert.deepEqual(await toRemove(mine), [file, sound, take].sort());
  assert.deepEqual(await stored(kept, kept.ada, 'level'), { level: 4, sign: 0 });
  assert.deepEqual(await stored(theirs, theirs.ada, 'level'), { level: 4, sign: 0 });
  assert.notEqual(await tablesWith(mine.adaPerson), '');
});

test('30 days after an account is deleted nothing of it is left, and nobody else’s is touched', async () => {
  const theirs = await addClass(await addTeacher());
  const signIns = () =>
    ask(`select string_agg(id::text, ' ' order by id) from auth.users where id in ('${owner}', '${theirs.owner}')`);
  const both = [owner, theirs.owner].sort().join(' ');
  await deviceFor(theirs.owner, theirs).send([change([level(theirs, theirs.ada, 2)])]);
  await goneFor('teacher', owner, 29);
  await clearOut();
  assert.notEqual(await tablesWith(mine.id), '');
  assert.equal(await signIns(), both);
  await goneFor('teacher', owner, 31);
  await clearOut();
  assert.equal(await tablesWith(owner, mine.id, mine.adaPerson), '');
  // The email and password too: "Everything you stored is then permanently deleted after 30 days."
  assert.equal(await signIns(), theirs.owner);
  assert.deepEqual(await stored(theirs, theirs.ada, 'level'), { level: 2, sign: 0 });
});

test('an account kept after all in the moment its night comes keeps its sign-in', async () => {
  const late = await addTeacher();
  await goneFor('teacher', late, 31);
  const keeping = ask(`begin; update fv.teacher set gone_at = null where id = '${late}'; select pg_sleep(1.5); commit`);
  await ask('select pg_sleep(0.5)');
  await clearOut();
  await keeping;
  const left = `select (select count(*) from fv.teacher where id = '${late}'), (select count(*) from auth.users where id = '${late}')`;
  assert.equal(await ask(left), '1|1');
});

test('an account whose sign-in is deleted has the same 30 days, from the night after', async () => {
  await ask(`delete from auth.users where id = '${owner}'`);
  const was = await tablesWith(owner, mine.id, mine.adaPerson);
  await clearOut();
  assert.equal(await tablesWith(owner, mine.id, mine.adaPerson), was);
  assert.match(was, /mark_part|person/);
  await ask(`update fv.teacher set gone_at = gone_at - interval '29 days' where id = '${owner}'`);
  await clearOut();
  assert.equal(await tablesWith(owner, mine.id, mine.adaPerson), was);
  await ask(`update fv.teacher set gone_at = gone_at - interval '2 days' where id = '${owner}'`);
  await clearOut();
  assert.equal(await tablesWith(owner, mine.id, mine.adaPerson), '');
});

test('30 days after work is deleted it is gone with its scores, its history and what was sent, and no device brings it back', async () => {
  const said = `Well done ${randomUUID()}`;
  const [noted, elsewhere, other] = [randomUUID(), randomUUID(), { ...mine, lab: mine.quiz }];
  await press([
    level(mine, mine.ben, 3),
    words(mine, mine.ben, 'comment', said),
    words(other, mine.ben, 'comment', 'Stays.'),
    ...fields('observation', noted, { here: true, student: mine.ben, work: mine.lab, words: said }),
    ...fields('observation', elsewhere, { here: true, student: mine.ben, words: 'Stays too.' }),
  ]);
  const { handin, file, sound, take, markup } = await handIn(mine, mine.ben, said);
  await press(fields('assessment', mine.lab, { here: false }));
  const { number } = await laptop.catchUp(null);
  await goneFor('assessment', mine.lab, 29);
  await clearOut();
  assert.notEqual(await tablesWith(said), '');
  await goneFor('assessment', mine.lab, 31);
  await clearOut();
  assert.equal(await tablesWith(mine.lab, said, noted, handin, file, markup), '');
  assert.deepEqual(await toRemove(mine), [file, sound, take].sort());
  assert.equal(await stored(mine, mine.ben, 'comment', { work: mine.quiz }), 'Stays.');
  assert.equal((await storedThing(mine, 'observation', elsewhere)).words, 'Stays too.');
  // A device that has it still is told to take the class whole, and can't put it back.
  assert.equal((await laptop.catchUp(number)).whole, true);
  const back = change([...fields('assessment', mine.lab, { here: true }), level(mine, mine.ben, 4)]);
  const [{ passedOver }] = (await laptop.send([back])).outcomes;
  assert.deepEqual(
    passedOver.map(({ why }) => why),
    ['gone', 'gone'],
  );
  assert.equal(await storedThing(mine, 'assessment', mine.lab), null);
});

test('a rubric goes 30 days after it is deleted, unless work or a copy still needs it', async () => {
  const [alone, copied] = [randomUUID(), randomUUID()];
  const rows = [randomUUID(), randomUUID()];
  await press([
    ...fields('rubric', alone, { here: true, name: 'Alone' }),
    ...fields('criterion', rows[0], { here: true, rubric: alone, name: 'Voice', copyOf: mine.method }),
    ...fields('rubric', copied, { here: true, name: 'Copied' }),
  ]);
  for (const id of [alone, copied, mine.rubric]) await goneFor('rubric', id, 31);
  await clearOut();
  const left = () => ask(`select string_agg(name, ', ' order by name) from fv.rubric where class_id = '${mine.id}'`);
  // Work is on Lab, and the row copied from it went first.
  assert.equal(await left(), 'Lab');
  await press(fields('assessment', mine.lab, { rubric: null }));
  await press([
    ...fields('rubric', copied, { here: true, name: 'Lab Copy' }),
    ...fields('criterion', rows[1], { here: true, rubric: copied, name: 'Method', copyOf: mine.method }),
  ]);
  await clearOut();
  assert.equal(await left(), 'Lab, Lab Copy');
});

test('what a teacher or a student took out is gone the day after, and Undo has it until then', async () => {
  const { handin, file, markup } = await handIn(mine, mine.ben, `See me ${randomUUID()}`);
  const bulletin = randomUUID();
  await press(fields('bulletin', bulletin, { here: true, kind: 'reminder', words: 'Quiz Friday.' }));
  await server.see(mine, { bulletin, student: mine.ada, reaction: 'heart' });
  const removed = await press([
    ...fields('handin', handin, { here: false }),
    ...fields('bulletin', bulletin, { here: false }),
  ]);
  await clearOut();
  await laptop.send([undoOf(removed)]);
  assert.notEqual(await storedThing(mine, 'handin', handin), null);
  await goneFor('handin', handin, 2);
  await goneFor('bulletin', bulletin, 2);
  await clearOut();
  assert.equal(await tablesWith(handin, file, markup, bulletin), '');
});

test('what a mark was is kept for 2 years after it changed, and what stands for as long as its student is here', async () => {
  const yearsAgo = (id, years) =>
    ask(`update fv.change set made_at = made_at - interval '${years} years', landed_at = landed_at - interval '${years} years' where id = '${id}';
      update fv.mark_line set made_at = made_at - interval '${years} years' where change_id = '${id}';
      update fv.mark_part set made_at = made_at - interval '${years} years' where change_id = '${id}';
      update fv.field_line set made_at = made_at - interval '${years} years' where change_id = '${id}'`);
  const mark = async (student, put, years) => {
    const id = await press([level(mine, student, put), ...fields('student', student, { note: `Note ${put}` })]);
    await yearsAgo(id, years);
    return id;
  };
  const [first, second] = [await mark(mine.ada, 1, 5), await mark(mine.ada, 2, 3)];
  const third = await press([level(mine, mine.ada, 3), ...fields('student', mine.ada, { note: 'Note 3' })]);
  const alone = await mark(mine.ben, 4, 5);
  await clearOut();
  const changes = await ask(`select id from fv.change where class_id = '${mine.id}'`);
  assert.deepEqual(changes.split('\n').sort(), [second, third, alone].sort());
  assert.equal(await tablesWith(first, 'Note 1'), '');
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 4, sign: 0 });
  // Changed today, so what it was can still come back.
  await laptop.send([undoOf(third)]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 2, sign: 0 });
  assert.equal((await storedThing(mine, 'student', mine.ada)).note, 'Note 2');
});

test('files students handed in go once a class is a year unopened, and the grades and comments on them stay', async () => {
  const said = `See me ${randomUUID()}`;
  await press([level(mine, mine.ben, 3)]);
  const { handin, file, sound, take, markup } = await handIn(mine, mine.ben, said);
  const unopenedFor = days =>
    ask(`update fv.class set opened_at = now() - interval '${days} days' where id = '${mine.id}'`);
  await unopenedFor(366);
  // Opening it is enough.
  await laptop.catchUp(null);
  await clearOut();
  assert.deepEqual(await toRemove(mine), ['']);
  await unopenedFor(366);
  await clearOut();
  assert.deepEqual(await toRemove(mine), [file, sound, take].sort());
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 3, sign: 0 });
  assert.equal((await storedThing(mine, 'markup', markup)).put.text, said);
  assert.notEqual(await storedThing(mine, 'handin', handin), null);
});

test('the owner is told which classes will lose their files and when, and nobody else is', async () => {
  const others = [await addClass(owner), await addClass(owner), await addClass(owner)];
  const [empty, recent, deleted] = others;
  for (const room of [mine, recent, deleted]) await handIn(room, room.ben, 'Neat.');
  const unopenedFor = (room, days) =>
    ask(`update fv.class set opened_at = now() - interval '${days} days' where id = '${room.id}'`);
  for (const room of [mine, empty, deleted]) await unopenedFor(room, 340);
  await unopenedFor(recent, 200);
  await goneFor('class', deleted.id, 1);
  const going = async person => JSON.parse(await askAs(person, 'select public.photos_going()'));
  // The page and the recording: what is in fv.recording_part and fv.take was never handed in.
  assert.deepEqual(
    (await going(owner)).map(({ class: id, files }) => [id, files]),
    [[mine.id, 2]],
  );
  // Asking is not opening it.
  assert.equal((await going(owner)).length, 1);

  for (const person of [await addTeacher(), await addAdult(mine, 'edit'), await addAdult(mine, 'view')])
    assert.deepEqual(await going(person), []);
  await assert.rejects(going(null), /42501/);

  await unopenedFor(mine, 366);
  assert.equal((await going(owner)).length, 1);
  await clearOut();
  assert.deepEqual(await going(owner), []);
});

test('the night named is the one that takes them, about February 29 too and wherever the one asking is', async () => {
  await handIn(mine, mine.ben, 'Neat.');
  // Opened, and the last night that leaves them. The next night's run is over a year after it was opened.
  const nights = [
    ['2023-02-28T02:00Z', '2024-02-27T03:47Z'],
    ['2023-02-28T18:00Z', '2024-02-29T03:47Z'], // a year before February 29 is February 28
    ['2023-03-01T02:00Z', '2024-02-29T03:47Z'],
    ['2024-02-29T02:00Z', '2025-02-28T03:47Z'],
    ['2024-02-29T18:00Z', '2025-02-28T03:47Z'],
    ['2025-03-08T23:30Z', '2026-03-08T03:47Z'],
    ['2025-11-02T09:30Z', '2026-11-02T03:47Z'],
  ];
  for (const zone of ['UTC', 'America/Vancouver', 'Pacific/Auckland'])
    for (const [opened, night] of nights) {
      await ask(`update fv.class set opened_at = '${opened}' where id = '${mine.id}'`);
      const said = await askAs(owner, `set local timezone = '${zone}'; select public.photos_going()`);
      assert.deepEqual(
        JSON.parse(said).map(({ goAfter }) => Date.parse(goAfter)),
        [Date.parse(night)],
        `${zone} ${opened}: ${said}`,
      );
    }
});

test('files with nothing left that uses them are taken out of storage, and no others', async () => {
  const other = await addClass(owner);
  const [gone, kept] = [await handIn(mine, mine.ben, 'Gone.'), await handIn(other, other.ben, 'Stays.')];
  const bytes = new Uint8Array(9);
  const names = [
    `${mine.id}/${gone.file}`,
    `${mine.id}/${gone.file}-small`,
    `${mine.id}/${gone.sound}`,
    `student-takes/${mine.id}/${mine.lab}/${mine.ben}/${gone.take}/0`,
    `student-takes/${mine.id}/${mine.lab}/${mine.ben}/${gone.take}/1`,
  ];
  const stays = [`${other.id}/${kept.file}`, `${other.id}/${kept.sound}`];
  for (const name of [...names, ...stays]) await putFile(`https://store.test/${name}`, bytes);
  // On the list, and in use after all.
  await ask(`insert into fv.file_to_remove (file_id, class_id) values ('${kept.file}', '${other.id}')`);
  await goneFor('class', mine.id, 31);
  await clearOut();
  await sweep();
  assert.deepEqual(storedNames(), stays.sort());
  // A link given out before it was taken away can still put it back, for two hours: it is taken away again.
  await putFile(`https://store.test/${names[0]}`, bytes);
  await sweep();
  assert.deepEqual(storedNames(), stays.sort());
});
