// Saves: a student is added once, withdrawn and brought back with every mark, and deleted for good from one class only.
// The rules are from docs/DECISIONS.md, "Students are removed by withdrawal, not deletion", and today's own save tests
// (e2e-saves/students.spec.js).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { memoryStore } from '../../layer/memory-store.ts';
import { openStickers } from '../../layer/stickers.ts';
import { openStudents } from '../../layer/students.ts';
import { openThings } from '../../layer/things.ts';
import { appFor } from './app.mjs';
import { doorFile, openDoor } from './door-app.mjs';
import { server } from './server.mjs';
import {
  addClass,
  addTeacher,
  change,
  deleteStudent,
  deviceFor,
  fields,
  hoursAgo,
  level,
  stored,
  storedThing,
} from './world.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  laptop = deviceFor(mine.owner, mine);
  phone = deviceFor(mine.owner, mine);
});
const three = { level: 3, sign: 0 };
const adaIs = puts => fields('student', mine.ada, puts);

async function openApp(store = memoryStore(randomUUID())) {
  const app = await appFor(mine, mine.owner, store);
  const things = openThings(app);
  const students = openStudents({ changes: app, things, newId: randomUUID });
  return {
    app,
    students,
    stickers: openStickers({ things, newId: randomUUID }),
    names: () => students.list(mine.id).map(each => each.firstName),
    close: () => openApp(store),
  };
}

test('a student added with no internet is in the list after the app is closed, and is stored once with their details', async () => {
  const here = await openApp();
  await here.app.send();
  const typed = {
    firstName: `Cal${randomUUID()}`,
    schoolNumber: '0042',
    born: '2012-03-04',
    designations: ['G', 'ELL'],
  };
  const { ids } = here.students.add(mine.id, [typed]);
  assert.equal(here.students.add(mine.id, [{ firstName: ' ' }]), null);
  const order = ['Ada', 'Ben', typed.firstName];
  here.app.server.next = 'lost';
  await assert.rejects(here.app.send());
  const again = await here.close();
  assert.deepEqual(again.names().sort(), order);
  assert.equal(again.names().at(-1), typed.firstName);
  await again.app.send();
  const other = await openApp();
  await other.app.send();
  const [cal, ...more] = other.students.list(mine.id).filter(each => each.firstName === typed.firstName);
  assert.deepEqual(more, []);
  const { firstName, schoolNumber, born, designations } = cal;
  assert.deepEqual([cal.id, { firstName, schoolNumber, born, designations }], [ids[0], typed]);
});

const listed = (firstName, lastName, more) => ({
  ...{ firstName, lastName, preferred: '', pronouns: '', number: '', born: '', codes: [], ...more },
});

/* Today's app added everyone (public.create_student_and_enroll takes a blank first name). The database keeps nobody without
   one, so the one name a student has is their first name. */
test('a class list with a student who has only a last name adds everyone in it', async () => {
  const { students } = await openDoor(mine);
  const { saveImport } = await doorFile('importRoster');
  const added = [
    listed('Ada', 'Moss', { number: '71' }),
    listed('', 'Okonkwo', { number: '72', born: '2012-03-04' }),
    listed(' ', 'Adeyemi', { preferred: 'Tobi' }),
  ];
  const ids = saveImport(mine.id, { added, changed: [], returned: [], withdrawn: [] });
  assert.equal(ids?.length, 3);
  // The same list has no first name for one already in the class, who keeps theirs.
  const changed = [{ id: mine.ben, details: { firstName: '', lastName: 'Tan' }, codes: [] }];
  saveImport(mine.id, { added: [], changed, returned: [], withdrawn: [] });
  assert.equal(students.list(mine.id).length, 5);
  await (await doorFile('parts')).layer().changes.send();
  const other = await openApp();
  await other.app.send();
  const now = new Map(other.students.list(mine.id).map(each => [each.id, each]));
  const said = id => ['firstName', 'lastName', 'preferred', 'schoolNumber', 'born'].map(field => now.get(id)[field]);
  assert.deepEqual(ids.map(said), [
    ['Ada', 'Moss', '', '71', null],
    ['Okonkwo', '', '', '72', '2012-03-04'],
    ['Tobi', 'Adeyemi', 'Tobi', '', null],
  ]);
  assert.deepEqual(said(mine.ben).slice(0, 2), ['Ben', 'Tan']);
});

test('a student with one name is listed by it among the last names', async () => {
  const { students } = await openDoor(mine);
  const { readStudents } = await doorFile('students');
  students.add(mine.id, [
    { firstName: 'Zoe', lastName: 'Adeyemi' },
    { firstName: 'Okonkwo' },
    { firstName: 'Cy', lastName: 'Tan' },
    { firstName: 'Lee', lastName: 'Moss' },
  ]);
  const names = readStudents(mine.id, 'lastName').map(({ name }) => name);
  assert.deepEqual(names, ['Ada', 'Zoe Adeyemi', 'Ben', 'Lee Moss', 'Okonkwo', 'Cy Tan']);
});

test('a withdrawn student keeps every mark, one still on its way too, and comes back with them to the same place', async () => {
  const { app, students, names } = await openApp();
  await app.send();
  students.reorder(mine.id, [mine.ada, mine.ben]);
  assert.deepEqual(names(), ['Ada', 'Ben']);
  students.reorder(mine.id, [mine.ben, mine.ada]);
  assert.deepEqual(names(), ['Ben', 'Ada']);
  await app.send();
  await laptop.send([change([level(mine, mine.ben, 3)], hoursAgo(3))]);
  students.withdraw(mine.id, [mine.ben]);
  assert.deepEqual(names(), ['Ada']);
  await app.send();
  await phone.send([change([level(mine, mine.ben, 4)], hoursAgo(2))]);
  assert.deepEqual(
    students.withdrawn(mine.id).map(each => each.firstName),
    ['Ben'],
  );
  students.reEnrol(mine.id, [mine.ben]);
  await app.send();
  const other = await openApp();
  await other.app.send();
  assert.deepEqual(other.names(), ['Ben', 'Ada']);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 4, sign: 0 });
});

test('a withdrawn person added again comes back to their place and marks, not to a second one', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)]), change(adaIs({ here: false }))]);
  const { app, students } = await openApp();
  await app.send();
  const { ids } = students.add(mine.id, [{ firstName: 'Ada', schoolNumber: '77', person: mine.adaPerson }]);
  await app.send();
  assert.deepEqual(ids, [mine.ada]);
  assert.equal((await storedThing(mine, 'person', mine.adaPerson)).schoolNumber, '77');
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
});

test('a student deleted for good goes from every device with their marks, and nothing sent late brings them back', async () => {
  const [here, away] = [await openApp(), await openApp()];
  await laptop.send([change([level(mine, mine.ada, 3), level(mine, mine.ben, 3)])]);
  await Promise.all([here.app.send(), away.app.send()]);
  await server.addHandin(mine, { id: randomUUID(), file: randomUUID(), student: mine.ada });
  await server.addTry(mine, { id: randomUUID(), student: mine.ada, place: 1, answers: {} });
  // One with no marks.
  const { ids } = here.students.add(mine.id, [{ firstName: 'Cal' }]);
  await here.app.send();
  await away.app.send();
  assert.equal(away.names().length, 3);
  await deleteStudent(mine, ids[0]);
  await away.app.send();
  assert.deepEqual(away.names().sort(), ['Ada', 'Ben']);
  // Only a withdrawn student can be.
  assert.equal(here.students.deleteForGood(mine.id, mine.ada), null);
  const tooSoon = await laptop.send([change(adaIs({ forever: true }))]);
  assert.equal(tooSoon.outcomes[0].passedOver[0].why, 'not withdrawn');
  here.students.withdraw(mine.id, [mine.ada]);
  here.students.deleteForGood(mine.id, mine.ada);
  assert.deepEqual(here.students.withdrawn(mine.id), []);
  await here.app.send();
  await away.app.send();
  assert.equal(away.app.see(mine.ada, 'level'), null);
  assert.deepEqual(away.names(), ['Ben']);
  const late = [
    [level(mine, mine.ada, 4)],
    adaIs({ here: true }),
    fields('person', mine.adaPerson, { lastName: 'Late' }),
  ];
  const { outcomes } = await phone.send(late.map(edits => change(edits, hoursAgo(1))));
  assert.deepEqual(
    outcomes.map(each => each.passedOver[0].why),
    ['gone', 'gone', 'gone'],
  );
  assert.equal(await storedThing(mine, 'student', mine.ada), null);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), three);
  const { things } = await laptop.catchUp(null);
  assert.deepEqual(
    things.filter(({ thing }) => ['handin', 'file', 'try'].includes(thing)),
    [],
  );
});

test('a sticker names the same student on every device, and one from a sheet that was replaced still says whose it was', async () => {
  const [here, there] = [await openApp(), await openApp()];
  await here.app.send();
  const printed = here.stickers.forEach(mine.id, [mine.ada, mine.ben]);
  await here.app.send();
  await there.app.send();
  // A second sheet has the same codes, printed on either.
  assert.deepEqual(there.stickers.forEach(mine.id, [mine.ada, mine.ben]), printed);
  const old = printed.get(mine.ada);
  const now = there.stickers.replace(mine.id, mine.ada);
  await there.app.send();
  await here.app.send();
  const said = code => here.stickers.list(mine.id).find(each => each.code === code);
  assert.deepEqual([said(old).student, said(old).isRetired], [mine.ada, true]);
  assert.deepEqual([said(now).student, said(now).isRetired], [mine.ada, false]);
  assert.deepEqual(here.stickers.forEach(mine.id, [mine.ada]), new Map([[mine.ada, now]]));
  assert.equal(new Set([old, now, printed.get(mine.ben)]).size, 3);
});
