// Who can see what, for students' work and its files: only a class's own adults reach them, nobody writes a student's words
// for them, and a file the server has is never written over. The new database only. The rules are from
// docs/decisions/2026-12-26-a-new-data-layer-and-database.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { addAdult, change, deviceFor, fields, makeWorld, storedThing } from './world.mjs';

let stop = () => {};
let mine, theirs, laptop;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine, theirs } = await makeWorld());
  laptop = deviceFor(mine.owner, mine);
});

async function handedIn(room) {
  const work = { id: randomUUID(), file: randomUUID(), student: room.ada, version: 1 };
  await server.addHandin(room, work);
  return work;
}
const page = (handin, size = 5) => ({
  here: true,
  handin,
  kind: 'page',
  type: 'image/jpeg',
  bytes: size,
  sha256: 'a'.repeat(64),
});
const five = new Blob(['12345']);
const canRead = async (person, name) =>
  (await askAs(person, `select count(*) from storage.objects where name = '${name}'`)) === '1';

test("a class's files are read by its adults and put by those who may edit it, and by nobody else", async () => {
  const { id: handin } = await handedIn(mine);
  const id = randomUUID();
  const name = `${mine.id}/${id}`;
  await laptop.send([change(fields('file', id, page(handin)))]);
  const viewer = await addAdult(mine, 'view');
  for (const person of [theirs.owner, viewer, null]) {
    await assert.rejects(server.door(person).put(name, five), /42501/);
    await assert.rejects(server.door(person).arrived(mine.id, [id]), /42501/);
  }
  // Nor one that no change named.
  await assert.rejects(server.door(mine.owner).put(`${mine.id}/${randomUUID()}`, five), /42501/);
  await server.door(mine.owner).put(name, five);
  assert.deepEqual(
    [await canRead(mine.owner, name), await canRead(viewer, name), await canRead(theirs.owner, name)],
    [true, true, false],
  );
  // Another teacher's own class is no way to claim it.
  assert.deepEqual(await server.door(theirs.owner).arrived(theirs.id, [id]), []);
  assert.equal((await storedThing(mine, 'file', id)).arrivedAt, undefined);
});

test('a file has arrived only when all of it has, and after that nobody can write over it', async () => {
  const { id: handin } = await handedIn(mine);
  const id = randomUUID();
  const door = server.door(mine.owner);
  await laptop.send([change(fields('file', id, { ...page(handin), smallBytes: 2 }))]);
  await door.put(`${mine.id}/${id}`, new Blob(['123']));
  await door.put(`${mine.id}/${id}-small`, new Blob(['12']));
  assert.deepEqual(await door.arrived(mine.id, [id]), []);
  await door.put(`${mine.id}/${id}`, five);
  assert.deepEqual(await door.arrived(mine.id, [id]), [id]);
  await assert.rejects(door.put(`${mine.id}/${id}`, new Blob(['54321'])), /42501/);
  await askAs(mine.owner, `delete from storage.objects where name = '${mine.id}/${id}'`);
  assert.equal(await canRead(mine.owner, `${mine.id}/${id}`), true);
});

test("no device writes what is a student's to say, or the server's", async () => {
  const { id: handin, file } = await handedIn(mine);
  const tried = { id: randomUUID(), student: mine.ada, place: 1, answers: {} };
  await server.addTry(mine, tried);
  const markup = randomUUID();
  const tick = { type: 'tick', x: 0.5, y: 0.5 };
  const { outcomes } = await laptop.send([
    change(fields('handin', handin, { note: 'I copied it' })),
    change(fields('handin', handin, { isByStudent: false })),
    change(fields('file', file, { arrivedAt: '2026-12-01T00:00:00Z' })),
    change(fields('try', tried.id, { answers: { one: 'two' } })),
    change(fields('try', tried.id, { here: false })),
    change(fields('try', randomUUID(), { student: mine.ada, work: mine.quiz, place: 2 })),
    change(fields('markup', markup, { here: true, handin, file, put: tick, isGiven: true })),
    change(fields('markup', markup, { here: true, handin, file, put: tick })),
  ]);
  assert.deepEqual(
    outcomes.map(({ is }) => is),
    [...Array(7).fill('refused'), 'done'],
  );
});

test("a teacher can't put work, a file or a mark on another class's student, or read one there", async () => {
  const other = await handedIn(theirs);
  const tried = { id: randomUUID(), student: theirs.ada, place: 1, answers: {} };
  await server.addTry(theirs, tried);
  const own = await handedIn(mine);
  const [bens, question] = [{ ...tried, id: randomUUID(), student: mine.ben }, randomUUID()];
  await server.addTry(mine, bens);
  await laptop.send([
    change(fields('question', question, { here: true, work: mine.quiz, kind: 'text', prompt: 'Why?' })),
  ]);
  const tick = { type: 'tick', x: 0.5, y: 0.5 };
  const made = (thing, puts) => change(fields(thing, randomUUID(), { here: true, ...puts }));
  const assessed = { work: mine.quiz, part: 'assessed', question: randomUUID(), put: { points: 1 } };
  const { outcomes } = await laptop.send([
    made('handin', { student: theirs.ada, work: mine.lab }),
    made('handin', { student: mine.ben, work: theirs.lab }),
    made('file', page(other.id)),
    made('markup', { handin: other.id, file: other.file, put: tick }),
    made('markup', { handin: own.id, file: other.file, put: tick }),
    change(fields('handin', other.id, { here: false })),
    change([{ student: mine.ada, try: tried.id, ...assessed }]),
    change([{ student: mine.ada, try: bens.id, ...assessed, question }]),
  ]);
  assert.deepEqual(
    outcomes.map(({ is, passedOver = [] }) => [is, ...passedOver.map(({ why }) => why)].join(' ')),
    [...Array(5).fill('refused'), 'done gone', 'done gone', 'refused'],
  );
  assert.equal(await ask(`select count(*) from fv.handin where gone_at is not null and id = '${other.id}'`), '0');
  await assert.rejects(askAs(mine.owner, 'select * from fv.handin'), /42501/);
  await assert.rejects(askAs(mine.owner, `select fv.student_has('${theirs.ada}', '${theirs.lab}')`), /42501/);
});
