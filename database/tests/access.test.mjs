// Who can see what: nobody but a class's own adults reads or changes a mark. The new database only: Demo Mode has one
// teacher. The rules are from docs/decisions/2026-12-26-a-new-data-layer-and-database.md.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, makeDatabase } from '../throwaway.mjs';
import { appFor } from './app.mjs';
import { server } from './server.mjs';
import { addAdult, change, deviceFor, fields, level, makeWorld, putIn, stored, storedThing } from './world.mjs';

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
  await ask(`update fv.class set gone_at = now() where id = '${mine.id}'`);
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  await ask(`update fv.class set gone_at = null where id = '${mine.id}'`);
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

test("a student's report and its printed pages are read by the class's adults, written by those who may edit, and by nobody else", async () => {
  const [report, printed] = [randomUUID(), randomUUID()];
  const about = { here: true, student: mine.ada, report: 1 };
  const pages = `<p>${randomUUID()}</p>`;
  const copy = {
    copy: randomUUID(),
    paper: 'letter',
    sheets: 1,
    hash: 'h',
    printedAt: new Date().toISOString(),
    pages,
  };
  const words = put => change(fields('report', report, { ...about, words: put }));
  await laptop.send([words('Ada’s.'), change(fields('printed', printed, { ...about, ...copy }))]);
  const viewer = await addAdult(mine, 'view');
  assert.deepEqual(await server.pages(viewer, mine.id, [printed]), { [printed]: pages });
  for (const person of [theirs.owner, null]) {
    await assert.rejects(server.pages(person, mine.id, [printed]), /42501/);
    await assert.rejects(deviceFor(person, mine).send([words('Mine.')]), /42501/);
  }
  // Nor through a class of their own.
  assert.deepEqual(await server.pages(theirs.owner, theirs.id, [printed]), {});
  await deviceFor(theirs.owner, theirs).send([words('Mine.')]);
  const moved = await laptop.send([change(fields('report', report, { student: theirs.ada }))]);
  assert.equal(moved.outcomes[0].is, 'refused');
  const sent = await deviceFor(viewer, mine).send([words('Mine.')]);
  assert.equal(sent.outcomes[0].is, 'refused');
  assert.equal((await storedThing(mine, 'report', report)).words, 'Ada’s.');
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

test("a teacher can't see or take another's class, give themselves a place, or touch what is in it", async () => {
  const theirName = (await storedThing(theirs, 'class')).name;
  assert.deepEqual(
    (await server.classes(mine.owner)).map(each => each.id),
    [mine.id],
  );
  const take = change(fields('class', theirs.id, { here: true, name: 'Mine now' }));
  await assert.rejects(deviceFor(mine.owner, theirs).send([take]), /42501/);
  await assert.rejects(
    askAs(mine.owner, `insert into fv.class_adult values ('${theirs.id}', '${mine.owner}', 'edit')`),
  );
  // Through a class of their own: another class's row, that class itself, and a part of a class no device may change.
  const { outcomes } = await laptop.send([
    change(fields('competency', theirs.competency, { name: 'Changed' })),
    change(fields('competency', theirs.competency, { here: true, name: 'Changed' })),
    change(fields('class', theirs.id, { name: 'Changed' })),
    change(fields('class', mine.id, { created_at: '2020-01-01' })),
    change(fields('class_adult', theirs.id, { role: 'owner' })),
  ]);
  assert.deepEqual(
    outcomes.map(each => each.is),
    ['done', 'refused', 'refused', 'refused', 'refused'],
  );
  assert.equal(outcomes[0].passedOver[0].why, 'gone');
  assert.equal((await storedThing(theirs, 'class')).name, theirName);
  assert.notEqual((await storedThing(theirs, 'competency', theirs.competency)).name, 'Changed');
});

test("a teacher can't put another class's rubric, category or rubric row in their own work, or change its work", async () => {
  const lab = puts => change(fields('assessment', mine.lab, puts));
  const row = puts => change(fields('criterion', mine.method, puts));
  const { outcomes } = await laptop.send([
    lab({ rubric: theirs.rubric }),
    lab({ category: theirs.competency }),
    row({ copyOf: theirs.method }),
    row({ rubric: theirs.rubric }),
    change(fields('assessment', theirs.lab, { title: 'Changed' })),
  ]);
  assert.deepEqual(
    outcomes.map(each => each.is),
    ['refused', 'refused', 'refused', 'refused', 'done'],
  );
  assert.equal(outcomes[4].passedOver[0].why, 'gone');
  assert.equal((await storedThing(theirs, 'assessment', theirs.lab)).title, 'Lab 1');
  assert.equal((await storedThing(mine, 'assessment', mine.lab)).rubric, mine.rubric);
});

test('a setting that is not possible is refused, and the one before it stays', async () => {
  const unit = [...fields('category', mine.box, { here: true, name: 'Labs', weight: 140 })];
  const terms = [{ number: 1, name: 'Term 1', starts: '2026-12-04', ends: '2026-09-08' }];
  const bad = [unit, ...[{ name: ' ' }, { terms }, { returns: 'later' }].map(puts => fields('class', mine.id, puts))];
  await laptop.send([change(fields('class', mine.id, { returns: 'on_return' }))]);
  const { outcomes } = await laptop.send(bad.map(edits => change(edits)));
  assert.deepEqual(
    outcomes.map(each => each.is),
    bad.map(() => 'refused'),
  );
  assert.equal((await storedThing(mine, 'class')).returns, 'on_return');
});
