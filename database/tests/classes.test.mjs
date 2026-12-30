// Saves: a class, its settings, categories and competencies are stored once, each setting with its own time, and what is
// deleted comes back whole. The rules are from docs/decisions/2026-12-18-newer-mark-wins.md and
// 2026-12-17-recently-deleted.md, and the new layer's design review (Dec 26).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { openClassList } from '../../layer/class-list.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { openThings } from '../../layer/things.ts';
import { appFor } from './app.mjs';
import { doorFile, openDoor } from './door-app.mjs';
import { server } from './server.mjs';
import {
  addTeacher,
  change,
  deviceFor,
  fields,
  hoursAgo,
  level,
  makeWorld,
  stored,
  storedThing,
  undoOf,
} from './world.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine } = await makeWorld());
  laptop = deviceFor(mine.owner, mine);
  phone = deviceFor(mine.owner, mine);
});
const classIs = puts => fields('class', mine.id, puts);
const competency = puts => fields('competency', mine.competency, puts);

test('a class made with all that is in it is stored whole, once, though its answer was lost', async () => {
  const room = { id: randomUUID(), owner: await addTeacher() };
  const [course, folder, asked, category] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const name = `Science ${randomUUID()}`;
  const terms = [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-12-04' }];
  const made = change([
    ...fields('class', room.id, { here: true, name, grade: '8', terms, method: 'mostRecent' }),
    ...fields('category', category, { here: true, name: 'Labs', weight: 62.5, position: 1 }),
    ...fields('course', course, { here: true, name: 'Science 8' }),
    ...fields('folder', folder, { here: true, name: 'Inquiry', isOne: false }),
    ...fields('competency', asked, {
      here: true,
      name: 'Questioning',
      iCan: ['I can ask', 'I can plan'],
      course,
      folder,
    }),
  ]);
  const device = deviceFor(room.owner, room);
  await device.send([made]);
  await device.send([made]);
  const { name: storedName, grade, terms: storedTerms, method } = await storedThing(room, 'class');
  assert.deepEqual([storedName, grade, storedTerms, method], [name, '8', terms, 'mostRecent']);
  assert.equal((await storedThing(room, 'category', category)).weight, 62.5);
  assert.equal((await storedThing(room, 'folder', folder)).isOne, false);
  const { iCan, course: under, folder: inside } = await storedThing(room, 'competency', asked);
  assert.deepEqual([iCan, under, inside], [['I can ask', 'I can plan'], course, folder]);
  assert.deepEqual(
    (await server.classes(room.owner)).map(each => [each.id, each.role, each.fields.name]),
    [[room.id, 'owner', name]],
  );
});

test('two devices change a class: different settings both stay, and the newer of one stands whichever comes last', async () => {
  await laptop.send([change(classIs({ method: 'highest', name: 'Science 9' }), hoursAgo(1))]);
  const late = await phone.send([change(classIs({ name: 'Science 8B', block: 'C' }), hoursAgo(5))]);
  assert.deepEqual(late.outcomes[0].passedOver, [{ thing: 'class', id: mine.id, part: 'name', why: 'older' }]);
  const { name, method, block } = await storedThing(mine, 'class');
  assert.deepEqual([name, method, block], ['Science 9', 'highest', 'C']);
});

test('a competency removed keeps its marks, and comes back with them and what was changed since', async () => {
  const given = { ...level(mine, mine.ada, 3), criterion: undefined, competency: mine.competency };
  await laptop.send([change([given], hoursAgo(9)), change(competency({ here: false }), hoursAgo(4))]);
  await phone.send([change(competency({ name: 'Planning well' }), hoursAgo(6))]);
  assert.equal(await storedThing(mine, 'competency', mine.competency), null);
  await laptop.send([change(competency({ here: true }))]);
  assert.equal((await storedThing(mine, 'competency', mine.competency)).name, 'Planning well');
  assert.deepEqual(await stored(mine, mine.ada, 'level', { competency: mine.competency }), { level: 3, sign: 0 });
});

test('a class deleted is gone from the list, and comes back whole', async () => {
  const isListed = async () => (await server.classes(mine.owner)).some(({ id, goneAt }) => id === mine.id && !goneAt);
  await laptop.send([change([level(mine, mine.ada, 3)]), change(classIs({ here: false }))]);
  assert.equal(await isListed(), false);
  await laptop.send([change(classIs({ here: true }))]);
  assert.equal(await isListed(), true);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test('Undo of a setting goes back to what was there, never changed before or not, and Undo of a new one takes it away', async () => {
  const before = (await storedThing(mine, 'class')).name;
  const [first, second] = [change(classIs({ name: 'Science 9' })), change(classIs({ name: 'Science 10' }))];
  await laptop.send([first, second, undoOf(second.id)]);
  assert.equal((await storedThing(mine, 'class')).name, 'Science 9');
  await laptop.send([undoOf(first.id)]);
  assert.equal((await storedThing(mine, 'class')).name, before);
  const unit = randomUUID();
  const made = change(fields('unit', unit, { here: true, name: 'Energy' }));
  const undone = undoOf(made.id);
  await laptop.send([made, undone]);
  assert.equal(await storedThing(mine, 'unit', unit), null);
  await laptop.send([undoOf(undone.id)]);
  assert.equal((await storedThing(mine, 'unit', unit)).name, 'Energy');
});

test('a device that was away hears of the settings it missed and no others', async () => {
  const { number } = await laptop.send([change(classIs({ block: 'A' }))]);
  await phone.send([change(competency({ code: 'Q1' }))]);
  const { things } = await laptop.catchUp(number);
  assert.deepEqual(
    things.map(each => [each.thing, each.id, each.fields.code]),
    [['competency', mine.competency, 'Q1']],
  );
});

/** A teacher's app on one device, with the list of classes beside the class that is open. */
async function openApp(owner, store = memoryStore(randomUUID())) {
  const app = await appFor(mine, owner, store);
  const list = await openClassList({ teacher: owner, server: app.server, store, changes: app });
  return { app, list, things: openThings(app), close: () => openApp(owner, store) };
}

test('a class made offline is listed at once and after the app is closed, and on another device once it is sent', async () => {
  // Their order is not that of their ids.
  const [id, [quizzes, labs]] = [randomUUID(), [randomUUID(), randomUUID()].sort()];
  const name = `Science ${randomUUID()}`;
  const names = list => list.read().map(each => each.name);
  const here = await openApp(mine.owner);
  await here.list.refresh();
  await here.app.open(id);
  here.things.make(id, [
    { thing: 'class', id, fields: { name } },
    { thing: 'category', id: quizzes, fields: { name: 'Quizzes', weight: 40, position: 2 } },
    { thing: 'category', id: labs, fields: { name: 'Labs', weight: 60, position: 1 } },
  ]);
  here.app.server.next = 'offline';
  await assert.rejects(here.app.send());
  assert.ok(names(here.list).includes(name));
  const again = await here.close();
  const mineToo = again.list.read().map(each => [each.id === id, each.role, each.returns]);
  assert.deepEqual(mineToo.sort(), [
    [false, 'owner', null],
    [true, 'owner', 'on_return'],
  ]);
  await again.app.send();
  // Sent, and the app closed before the list was read again: it is on this device, so it is in the list.
  assert.ok(names((await again.close()).list).includes(name));
  const other = await openApp(mine.owner);
  await other.list.refresh();
  assert.ok(names(other.list).includes(name));
  await other.app.open(id);
  await other.app.send();
  const kept = other.things.list(id, 'category').map(each => [each.name, each.weight, each.counting]);
  assert.deepEqual(kept, [
    ['Labs', 60, 'points'],
    ['Quizzes', 40, 'points'],
  ]);
  // Deleted on one device, it goes from the other.
  other.things.remove(id, 'category', labs);
  other.things.remove(id, 'class', id);
  await other.app.send();
  await again.app.send();
  await again.list.refresh();
  assert.deepEqual(
    again.things.list(id, 'category').map(each => each.id),
    [quizzes],
  );
  assert.ok(!names(again.list).includes(name));
});

test('a setting changed or a category deleted offline shows at once, Undo puts it back, and what is stored is the last', async () => {
  const { app, things, list } = await openApp(mine.owner);
  await app.send();
  await list.refresh();
  const shown = () =>
    [things.read(mine.id, 'class', mine.id), ...list.read()].map(each => [each.studentPage, each.foldersAsOne]);
  things.set(mine.id, 'class', mine.id, { studentPage: true });
  const [on, off] = [
    [true, true],
    [false, false],
  ];
  assert.deepEqual(shown(), [on, on]);
  await app.send();
  const press = things.set(mine.id, 'class', mine.id, { studentPage: false, foldersAsOne: false });
  assert.deepEqual(shown(), [off, off]);
  app.undo(press);
  assert.deepEqual(shown(), [on, on]);
  const removed = things.remove(mine.id, 'competency', mine.competency);
  assert.deepEqual(things.list(mine.id, 'competency'), []);
  assert.equal(things.deleted(mine.id, 'competency').length, 1);
  app.undo(removed);
  await app.send();
  assert.equal((await storedThing(mine, 'class')).studentPage, true);
  assert.equal((await storedThing(mine, 'competency', mine.competency)).name, 'Planning');
  assert.equal(things.list(mine.id, 'competency').length, 1);
});

test('a copy of an archived class is one in use, and the class it is of stays archived', async () => {
  const { changes, things } = await openDoor(mine);
  const [{ duplicateClass, setArchived }, sending] = [await doorFile('classActions'), await doorFile('sending')];
  assert.equal(await setArchived(mine.id, true), true);
  sending.startSending();
  const { classId } = await duplicateClass(mine.id, '');
  sending.stopSending();
  await changes.send();
  const copy = await storedThing({ ...mine, id: classId }, 'class', classId);
  assert.deepEqual([copy.name, copy.isArchived ?? false], ['Science 8 (Copy)', false]);
  assert.equal((await storedThing(mine, 'class')).isArchived, true);
  assert.equal(things.list(classId, 'competency').length, 1);
});
