// Saves: a mark a teacher made is stored once, the newest one stands, and nobody else reads or changes it.
// The rules are from docs/decisions/2026-12-18-newer-mark-wins.md and 2026-12-26-a-new-data-layer-and-database.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import {
  addAdult,
  addClass,
  change,
  deviceFor,
  hoursAgo,
  level,
  makeWorld,
  putIn,
  stored,
  undoOf,
  words,
} from './world.mjs';

let stop = () => {};
let mine, theirs, laptop, phone;
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  ({ mine, theirs } = await makeWorld());
  laptop = deviceFor(mine.owner, mine);
  phone = deviceFor(mine.owner, mine);
});

test('a level whose answer was lost is sent again and counts once', async () => {
  const typed = change([level(mine, mine.ada, 3)]);
  const first = await laptop.send([typed]);
  await phone.send([change([level(mine, mine.ada, 4)])]);
  const again = await laptop.send([typed]);
  assert.deepEqual(again.outcomes, first.outcomes);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 4, sign: 0 });
});

test('a mark made earlier and sent later does not replace the newer one', async () => {
  await laptop.send([change([level(mine, mine.ada, 4)], hoursAgo(1))]);
  const late = await phone.send([change([level(mine, mine.ada, 2)], hoursAgo(5))]);
  assert.equal(late.outcomes[0].passedOver.length, 1);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 4, sign: 0 });
});

test('two marks typed on one device land in the order typed, however slow the first was', async () => {
  const [first, second] = [change([level(mine, mine.ada, 2)], 0), change([level(mine, mine.ada, 3)], 900)];
  await laptop.send([first, second]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test('Clear Score empties what is older, keeps the status, and an older level sent later stays cleared', async () => {
  const [note, clear] = [randomUUID(), { student: mine.ada, work: mine.lab, part: 'cleared', put: true }];
  await laptop.send([
    change([level(mine, mine.ada, 3), words(mine, mine.ada, 'comment', note)], hoursAgo(9)),
    change([words(mine, mine.ada, 'status', 'late')], hoursAgo(8)),
    change([clear], hoursAgo(5)),
  ]);
  await phone.send([change([level(mine, mine.ada, 1), level(mine, mine.ben, 2)], hoursAgo(6))]);
  assert.equal(await stored(mine, mine.ada, 'level'), null);
  assert.equal(await stored(mine, mine.ada, 'status'), 'late');
  assert.equal(await stored(mine, mine.ada, 'comment'), note);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 2, sign: 0 });
});

test('a Clear sent late leaves the level given after it', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)], hoursAgo(2))]);
  await phone.send([change([{ student: mine.ada, work: mine.lab, part: 'cleared', put: true }], hoursAgo(4))]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test('Undo twice goes back two marks, and Undo of an Undo brings one back', async () => {
  const marks = [1, 2, 4].map(each => change([level(mine, mine.ada, each)]));
  await laptop.send(marks);
  const back = undoOf(marks[2].id);
  await laptop.send([back]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 2, sign: 0 });
  await laptop.send([undoOf(marks[1].id)]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 1, sign: 0 });
  const forward = change([level(mine, mine.ben, 3)]);
  const undone = undoOf(forward.id);
  await laptop.send([forward, undone, undoOf(undone.id)]);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 3, sign: 0 });
});

test('Undo of a Clear brings the marks back, and Undo leaves a newer mark alone', async () => {
  const clear = change([{ student: mine.ada, work: mine.lab, part: 'cleared', put: true }]);
  await laptop.send([change([level(mine, mine.ada, 3)]), clear, undoOf(clear.id)]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
  const typed = change([level(mine, mine.ben, 1)]);
  await laptop.send([typed]);
  await phone.send([change([level(mine, mine.ben, 4)])]);
  await laptop.send([undoOf(typed.id)]);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 4, sign: 0 });
});

test('Undo ends the same whichever device connected first', async () => {
  // 2 at 9:00, 3 over it at 9:10, and a phone's 4 made offline at 9:20; or 1, made between the two. The 3 is undone at 9:50.
  const run = async (offline, age, sendsFirst) => {
    const room = (await makeWorld()).mine;
    const [first, second] = [deviceFor(room.owner, room), deviceFor(room.owner, room)];
    const three = change([level(room, room.ada, 3)], hoursAgo(3));
    const away = () => second.send([change([level(room, room.ada, offline)], hoursAgo(age))]);
    await first.send([change([level(room, room.ada, 2)], hoursAgo(5)), three]);
    if (sendsFirst) await away();
    await first.send([undoOf(three.id)]);
    if (!sendsFirst) await away();
    return stored(room, room.ada, 'level');
  };
  assert.deepEqual(await run(4, 1, true), { level: 4, sign: 0 });
  assert.deepEqual(await run(4, 1, false), { level: 4, sign: 0 });
  assert.deepEqual(await run(1, 4, true), { level: 1, sign: 0 });
  assert.deepEqual(await run(1, 4, false), { level: 1, sign: 0 });
});

test('marking another class first does not make an older mark here look newer', async () => {
  const other = await addClass(mine.owner);
  await phone.send([change([level(mine, mine.ada, 4)], hoursAgo(2))]);
  await laptop.sendTo(other, [change([level(other, other.ada, 1)], hoursAgo(1))]);
  await laptop.send([change([level(mine, mine.ada, 2)], hoursAgo(3))]);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 4, sign: 0 });
});

test('a mark waiting on a device when its class was deleted is there when the class is put back', async () => {
  await ask(`update fv.class set deleted_at = now() where id = '${mine.id}'`);
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  await ask(`update fv.class set deleted_at = null where id = '${mine.id}'`);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test("marks left on a shared computer by one teacher are never taken in under another's name", async () => {
  const other = await addAdult(mine, 'edit');
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  await assert.rejects(laptop.as(other).send([change([level(mine, mine.ada, 1)])]), /42501/);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test('one press for a group lands for the others when one student is gone, and one bad change stops no other', async () => {
  const comment = randomUUID();
  const sent = await laptop.send([
    change([level(mine, randomUUID(), 3), level(mine, mine.ben, 3)]),
    change([level(mine, mine.ada, 9)]),
    change([words(mine, mine.ada, 'comment', comment)]),
  ]);
  assert.deepEqual(
    sent.outcomes.map(each => each.is),
    ['done', 'refused', 'done'],
  );
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 3, sign: 0 });
  assert.equal(await stored(mine, mine.ada, 'comment'), comment);
});

test('a device that was away gets everything it missed and nothing it has', async () => {
  const { number } = await laptop.send([change([level(mine, mine.ada, 2)])]);
  await phone.send([change([level(mine, mine.ben, 4)])]);
  const news = await laptop.catchUp(number);
  assert.deepEqual(
    news.marks.map(each => [each.student, each.parts[0].put]),
    [[mine.ben, { level: 4, sign: 0 }]],
  );
});

test('another teacher and a visitor can neither read a mark nor change it', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  const press = [change([level(mine, mine.ada, 1)])];
  await assert.rejects(deviceFor(theirs.owner, mine).send(press), /42501/);
  await assert.rejects(deviceFor(null, mine).send(press), /42501/);
  await assert.rejects(askAs(theirs.owner, 'select * from fv.mark_part'), /42501/);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});

test("a teacher can't reach another class's student through their own class", async () => {
  const sent = await laptop.send([change([level({ ...mine }, theirs.ada, 1), level(theirs, mine.ada, 1)])]);
  assert.equal(sent.outcomes[0].passedOver.length, 2);
  assert.equal(await stored(theirs, theirs.ada, 'level'), null);
});

test('an adult who may only view a class reads its marks and changes none', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  const viewer = deviceFor(await addAdult(mine, 'view'), mine);
  const sent = await viewer.send([change([level(mine, mine.ada, 1)])]);
  assert.equal(sent.outcomes[0].is, 'refused');
  assert.deepEqual(putIn(sent, mine.ada, 'level'), { level: 3, sign: 0 });
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
});
