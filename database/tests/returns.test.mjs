// Who can see what: a student has only what was returned to them.
// The rules are from docs/decisions/topics/assignments-and-grader.md, and design review points 5 and 7 (Dec 26).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { server } from './server.mjs';
import { change, deviceFor, fields, hoursAgo, level, makeWorld, stored, words } from './world.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());

/** From a device of its own, so that nothing the others send counts as made after it. */
const setReturns = (returns, age) =>
  deviceFor(mine.owner, mine).send([change(fields('class', mine.id, { studentPage: true, returns }), age)]);
test.beforeEach(async () => {
  ({ mine } = await makeWorld());
  laptop = deviceFor(mine.owner, mine);
  phone = deviceFor(mine.owner, mine);
  await setReturns('on_return');
});

/** A class of its own whose settings were chosen this long ago. */
async function ageOfClass(age) {
  ({ mine } = await makeWorld());
  laptop = deviceFor(mine.owner, mine);
  phone = deviceFor(mine.owner, mine);
  await setReturns('on_return', age);
}

const press = (student, isReturn) => ({ student, work: mine.lab, part: 'return', put: isReturn });
/** What Ada has been given: the level and comment in her copy, the ones in the copy before it, and whether it is new. */
async function whatAdaHas() {
  const { returns } = await deviceFor(mine.owner, mine).catchUp(null);
  const row = returns.find(each => each.student === mine.ada);
  const find = (copy, part) => copy?.find(each => each.part === part)?.put ?? null;
  return {
    level: find(row?.given, 'level')?.level ?? null,
    comment: find(row?.given, 'comment'),
    before: find(row?.before, 'level')?.level ?? null,
    isUpdated: Boolean(row?.updatedAt),
    parts: (row?.given ?? []).map(each => each.part).sort(),
  };
}
const nothing = { level: null, comment: null, before: null, isUpdated: false, parts: [] };

test('a student has nothing until Return, then the grade, never the Note for the Report or the status', async () => {
  const comment = randomUUID();
  const typed = [level(mine, mine.ada, 3), words(mine, mine.ada, 'comment', comment)];
  const own = [words(mine, mine.ada, 'note', randomUUID()), words(mine, mine.ada, 'status', 'late')];
  await laptop.send([change([...typed, ...own])]);
  assert.deepEqual(await whatAdaHas(), nothing);
  await laptop.send([change([press(mine.ada, true)])]);
  assert.deepEqual(await whatAdaHas(), { ...nothing, level: 3, comment, parts: ['comment', 'level'] });
});

// reporting-parity.md (git tag before-lean), G30.
test('while a returned grade is being changed, the note it was returned with is still known', async () => {
  const noteReturned = async () => {
    const { returns } = await deviceFor(mine.owner, mine).catchUp(null);
    return returns.find(each => each.student === mine.ada)?.note ?? null;
  };
  const note = text => words(mine, mine.ada, 'note', text);
  const [first, second, third] = [randomUUID(), randomUUID(), randomUUID()];
  await laptop.send([change([level(mine, mine.ada, 2), note(first)]), change([press(mine.ada, true)])]);
  assert.equal(await noteReturned(), first);
  await laptop.send([change([note(second)])]);
  assert.equal(await noteReturned(), second);
  await laptop.send([change([level(mine, mine.ada, 4)]), change([note(third)])]);
  assert.equal(await noteReturned(), second);
  await laptop.send([change([press(mine.ada, true)])]);
  assert.equal(await noteReturned(), third);
});

test('a returned grade changed after stays as it was for the student until the next Return', async () => {
  await laptop.send([change([level(mine, mine.ada, 2)]), change([press(mine.ada, true)])]);
  await laptop.send([change([level(mine, mine.ada, 4)])]);
  assert.equal((await whatAdaHas()).level, 2);
  await laptop.send([change([press(mine.ada, true)])]);
  assert.deepEqual(await whatAdaHas(), { ...nothing, level: 4, before: 2, isUpdated: true, parts: ['level'] });
});

test('a Return sent late does not give out a grade typed after it was pressed', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)], hoursAgo(5))]);
  await phone.send([change([level(mine, mine.ada, 2)], hoursAgo(1))]);
  const late = await laptop.send([change([press(mine.ada, true)], hoursAgo(3))]);
  assert.equal(late.outcomes[0].passedOver.length, 1);
  assert.deepEqual(await whatAdaHas(), nothing);
});

test('Take Back leaves the student nothing and keeps the grade; the next Return shows a change only if there is one', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)]), change([press(mine.ada, true)])]);
  await laptop.send([change([press(mine.ada, false)])]);
  assert.equal((await whatAdaHas()).level, null);
  assert.deepEqual(await stored(mine, mine.ada, 'level'), { level: 3, sign: 0 });
  await laptop.send([change([press(mine.ada, true)])]);
  assert.deepEqual(await whatAdaHas(), { ...nothing, level: 3, parts: ['level'] });
  await laptop.send([change([press(mine.ada, false)]), change([level(mine, mine.ada, 4)])]);
  assert.equal((await whatAdaHas()).level, null);
  await laptop.send([change([press(mine.ada, true)])]);
  assert.deepEqual(await whatAdaHas(), { ...nothing, level: 4, before: 3, isUpdated: true, parts: ['level'] });
});

test('the newer of Return and Take Back stands, whichever arrives last', async () => {
  await laptop.send([change([level(mine, mine.ada, 3)], hoursAgo(9)), change([press(mine.ada, true)], hoursAgo(8))]);
  await laptop.send([change([press(mine.ada, false)], hoursAgo(2))]);
  await phone.send([change([press(mine.ada, true)], hoursAgo(4))]);
  assert.equal((await whatAdaHas()).level, null);
  await laptop.send([change([press(mine.ada, true)], hoursAgo(1))]);
  await phone.send([change([press(mine.ada, false)], hoursAgo(1.5))]);
  assert.equal((await whatAdaHas()).level, 3);
});

test('a class that returns on save gives each grade at once, and keeps them when it starts to hold', async () => {
  await setReturns('on_save');
  await laptop.send([change([level(mine, mine.ada, 2)])]);
  assert.equal((await whatAdaHas()).level, 2);
  await setReturns('on_return');
  await laptop.send([change([level(mine, mine.ada, 4)])]);
  assert.equal((await whatAdaHas()).level, 2);
});

test('a class that stops holding grades gives every one it held, once', async () => {
  const off = { returns: { returns: 'on_save' }, 'the Student Page': { studentPage: false } };
  for (const puts of Object.values(off)) {
    await setReturns('on_return');
    await laptop.send([change([level(mine, mine.ada, 2)]), change([press(mine.ada, true)])]);
    await laptop.send([change([level(mine, mine.ada, 3)])]);
    assert.equal((await whatAdaHas()).level, 2);
    await laptop.send([change(fields('class', mine.id, puts))]);
    assert.deepEqual(await whatAdaHas(), { ...nothing, level: 3, before: 2, isUpdated: true, parts: ['level'] });
    await setReturns('on_return');
    await laptop.send([change([level(mine, mine.ada, 1)])]);
    assert.equal((await whatAdaHas()).level, 3);
    await laptop.send([change([press(mine.ada, false)])]);
  }
});

test('a setting made before a Take Back and sent after it does not give the grade out again', async () => {
  await ageOfClass(hoursAgo(9));
  await laptop.send([change([level(mine, mine.ada, 3)], hoursAgo(6)), change([press(mine.ada, true)], hoursAgo(5))]);
  await laptop.send([change([press(mine.ada, false)], hoursAgo(1))]);
  const late = await phone.send([change(fields('class', mine.id, { returns: 'on_save' }), hoursAgo(2))]);
  assert.equal(late.outcomes[0].passedOver[0]?.why, 'older');
  assert.equal((await whatAdaHas()).level, null);
});
