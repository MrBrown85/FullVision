// Saves: a class, its settings, categories and competencies are stored once, each setting with its own time, and what is
// deleted comes back whole. The rules are from docs/decisions/2026-12-18-newer-mark-wins.md and
// 2026-12-17-recently-deleted.md, and the new layer's design review (Dec 26).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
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
  const { name: storedName, grade, terms: storedTerms, method, returns } = await storedThing(room, 'class');
  assert.deepEqual([storedName, grade, storedTerms, method, returns], [name, '8', terms, 'mostRecent', 'on_return']);
  const { weight, counting } = await storedThing(room, 'category', category);
  assert.deepEqual([weight, counting], [62.5, 'points']);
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
