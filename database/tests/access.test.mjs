// Who can see what: nobody but a class's own adults reads or changes a mark. The new database only: Demo Mode has one
// teacher. The rules are from docs/decisions/2026-12-26-a-new-data-layer-and-database.md.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { appFor } from './app.mjs';
import { addAdult, change, deviceFor, level, makeWorld, putIn, stored } from './world.mjs';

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
const three = { level: 3, sign: 0 };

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

test('a mark the server refuses comes off, and what is stored shows again', async () => {
  const [app, viewer] = [await appFor(mine), await appFor(mine, await addAdult(mine, 'view'))];
  app.give(level(mine, mine.ada, 3));
  await app.send();
  await viewer.send();
  viewer.give(level(mine, mine.ada, 4));
  await viewer.send();
  assert.deepEqual(viewer.see(mine.ada, 'level'), three);
  assert.equal(viewer.saving().hasProblem, true);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), three);
});
