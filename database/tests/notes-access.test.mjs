// Who can see what: notes, bulletins and what is a teacher's own. The new database only: Demo Mode has one teacher. The
// rules are from docs/decisions/2026-12-26-a-new-data-layer-and-database.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { addAdult, addClass, addTeacher, change, deviceFor, fields, makeWorld, storedThing } from './world.mjs';

let stop = () => {};
let mine, theirs, laptop;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine, theirs } = await makeWorld());
  for (const { owner } of [mine, theirs]) await server.signIn(owner);
  laptop = deviceFor(mine.owner, mine);
});
/** A teacher's own place, as a class is reached. */
const placeOf = owner => ({ id: owner, owner });
const isDone = ({ outcomes }) => outcomes.map(each => each.is);

test('what is noted in a class is read by its adults, written by those who may edit, and by nobody else', async () => {
  const [note, bulletin] = [randomUUID(), randomUUID()];
  const words = `Quiet this week ${randomUUID()}`;
  await laptop.send([
    change(fields('observation', note, { here: true, student: mine.ada, words })),
    change(fields('bulletin', bulletin, { here: true, kind: 'reminder', words: 'Quiz Friday.' })),
  ]);
  await server.see(mine, { bulletin, student: mine.ada, reaction: 'heart' });
  const changed = change(fields('observation', note, { words: 'Changed.' }));
  const viewer = await addAdult(mine, 'view');
  assert.ok(JSON.stringify(await deviceFor(viewer, mine).catchUp(null)).includes(words));
  assert.deepEqual(isDone(await deviceFor(viewer, mine).send([changed])), ['refused']);
  assert.equal((await server.readers(viewer, mine.id, [bulletin]))[bulletin][mine.ada].reaction, 'heart');
  for (const person of [theirs.owner, null]) {
    await assert.rejects(deviceFor(person, mine).send([changed]), /42501/);
    await assert.rejects(server.readers(person, mine.id, [bulletin]), /42501/);
    // A student's page is the server's to open.
    await assert.rejects(askAs(person, `select fv.student_reads('${mine.ada}')`), /42501/);
  }
  // Nor through a class of their own.
  assert.deepEqual(await server.readers(theirs.owner, theirs.id, [bulletin]), {});
  const own = { here: true, words: 'Mine.' };
  const reach = await deviceFor(theirs.owner, theirs).send([
    change(fields('observation', note, { words: 'Changed.' })),
    change(fields('observation', randomUUID(), { ...own, student: mine.ada })),
    change(fields('observation', randomUUID(), { ...own, student: theirs.ada, work: mine.lab })),
    change(fields('reminder', randomUUID(), { here: true, bulletin })),
    // A sticker naming another teacher's student would put a scanned paper under them.
    change(fields('sticker', randomUUID(), { here: true, student: mine.ada, code: 'ABCDEFGH2345' })),
  ]);
  assert.deepEqual(isDone(reach), ['done', 'done', 'refused', 'refused', 'done']);
  assert.deepEqual(
    [0, 1, 4].map(at => reach.outcomes[at].passedOver[0].why),
    ['gone', 'gone', 'gone'],
  );
  assert.equal((await storedThing(mine, 'observation', note)).words, words);
});

test('what is a teacher’s own is reached by them alone, in no list of classes, and nobody can take its place', async () => {
  const [starter, place] = [randomUUID(), placeOf(mine.owner)];
  const words = `Led the lab ${randomUUID()}`;
  await deviceFor(mine.owner, place).send([change(fields('starter', starter, { here: true, words }))]);
  assert.equal((await storedThing(place, 'starter', starter)).words, words);
  const changed = change(fields('starter', starter, { words: 'Changed.' }));
  for (const person of [theirs.owner, await addAdult(mine, 'edit'), null])
    await assert.rejects(deviceFor(person, place).send([changed]), /42501/);
  // A class doesn't hold one, and the place isn't a class.
  const wrong = [
    await laptop.send([change(fields('starter', randomUUID(), { here: true, words }))]),
    await deviceFor(mine.owner, place).send([change(fields('class', mine.owner, { here: false }))]),
  ];
  assert.deepEqual(wrong.flatMap(isDone), ['refused', 'refused']);
  assert.deepEqual(
    (await server.classes(mine.owner)).map(each => each.id),
    [mine.id],
  );
  // One who has never signed in: nobody begins their place for them.
  const late = await addTeacher();
  const take = change(fields('class', late, { here: true, name: 'Taken' }));
  await assert.rejects(deviceFor(theirs.owner, placeOf(late)).send([take]), /42501/);
  await server.signIn(late);
  assert.deepEqual((await deviceFor(late, placeOf(late)).catchUp(null)).outcomes, []);
  // Another teacher's use of it is not counted, or told.
  const note = { here: true, words, starter };
  await laptop.send([change(fields('observation', randomUUID(), { ...note, student: mine.ada }))]);
  await deviceFor(theirs.owner, theirs).send([
    change(fields('observation', randomUUID(), { ...note, student: theirs.ada })),
  ]);
  assert.deepEqual(await server.starterUses(mine.owner), { [starter]: 1 });
  assert.deepEqual(await server.starterUses(theirs.owner), {});
});

test('one student’s page has nothing of another’s, of another class, or of a form that is off', async () => {
  const other = await addClass(mine.owner);
  const [on, off, away] = [randomUUID(), randomUUID(), randomUUID()];
  await laptop.send([
    change(fields('form', on, { here: true, title: 'About Me', isOn: true })),
    change(fields('form', off, { here: true, title: 'Not Yet' })),
  ]);
  await deviceFor(mine.owner, other).send([change(fields('form', away, { here: true, title: 'Away', isOn: true }))]);
  const reply = { id: randomUUID(), form: on, student: mine.ben, answers: { one: { text: 'Ben’s own.' } } };
  await server.addReply(mine, reply);
  const { forms } = await server.studentReads(mine, mine.ada);
  assert.deepEqual(
    forms.map(each => [each.id, each.answers, each.sentAt]),
    [[on, null, null]],
  );
  // They send a form once.
  await assert.rejects(server.addReply(mine, { ...reply, id: randomUUID() }));
  assert.equal(await ask(`select count(*) from fv.reply where form_id = '${on}'`), '1');
});
