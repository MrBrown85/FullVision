// Who can see what: the marks on a student's work, what they were asked to do again, and when each is hidden. The rules:
// docs/decisions/topics/assignments-and-grader.md, and for a group's marks, student_submit.markup in today's database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deviceFor, fields, stored } from './world.mjs';
import { handIn, picture, workApp } from './work-app.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await setClass({ studentPage: true, returns: 'on_return' }, 9 * HOUR);
  [laptop, phone] = [await workApp(mine), await workApp(mine)];
});

const HOUR = 3_600_000;
const setClass = (puts, age) => deviceFor(mine.owner, mine).send([change(fields('class', mine.id, puts), age)]);
const cell = (student, work = mine.lab) => ({ student, work });
const has = (student, work = mine.lab) => server.studentHas(mine, student, work);
const partIn = (copy, part) => copy?.find(each => each.part === part)?.put ?? null;
const handedIn = (student, version, work) => handIn(laptop, mine, { student, version, work });
const seenBy = async student => (await has(student)).marks.length;
const ink = (x, id = randomUUID()) => ({ id, put: { type: 'tick', color: 'red', x, y: 0.5 } });

test('a student sees marks on their work only once returned, and each device keeps its own on the same page', async () => {
  const page = await handedIn(mine.ada);
  const [bens, other] = [await handedIn(mine.ben), await handedIn(mine.ada, 1, mine.quiz)];
  for (const each of [bens, other]) laptop.markups.save(mine.id, each, [ink(0.9)]);
  await phone.app.send();
  const [mineOnIt, theirs, later] = [ink(0.1), ink(0.2), ink(0.3)];
  laptop.markups.save(mine.id, page, [mineOnIt]);
  phone.markups.save(mine.id, page, [theirs]);
  await laptop.app.send();
  await phone.app.send();
  assert.deepEqual((await has(mine.ada)).marks, []);
  await laptop.app.send();
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  await laptop.app.send();
  // Neither a classmate's marks, nor those on their other work.
  assert.deepEqual([(await has(mine.ben)).marks, (await has(mine.ada, mine.quiz)).marks], [[], []]);
  const places = async () => (await has(mine.ada)).marks.map(({ put }) => put.x).sort();
  assert.deepEqual(await places(), [0.1, 0.2]);
  // One rubbed out, one moved and one more made wait for the next Return.
  const moved = { id: mineOnIt.id, put: { ...mineOnIt.put, x: 0.4 } };
  laptop.markups.save(mine.id, page, [moved, later]);
  await laptop.app.send();
  assert.deepEqual(await places(), [0.1, 0.2]);
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  await laptop.app.send();
  assert.deepEqual(await places(), [0.3, 0.4]);
});

test('Take Back cancels an open revision and hides the marks on the work, and the next Return gives the marks again', async () => {
  const page = await handedIn(mine.ada);
  laptop.level(mine.ada, mine.method, 2);
  laptop.markups.save(mine.id, page, [ink(0.1)]);
  const fix = randomUUID();
  laptop.returns.revise(mine.id, cell(mine.ada), { whatToFix: fix, reviseBy: '2026-12-20', criteria: [mine.method] });
  await laptop.app.send();
  const asked = await has(mine.ada);
  assert.equal(partIn(asked.given, 'level').level, 2);
  assert.equal(asked.marks.length, 1);
  assert.equal(asked.revision.whatToFix, fix);
  laptop.returns.takeBack(mine.id, mine.lab, [mine.ada]);
  assert.equal(laptop.returns.revisionOf(mine.id, cell(mine.ada)), null);
  await laptop.app.send();
  const hidden = await has(mine.ada);
  assert.deepEqual([hidden.given, hidden.marks, hidden.revision], [null, [], null]);
  assert.equal(await stored(mine, mine.ada, 'revision'), null);
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  await laptop.app.send();
  const again = await has(mine.ada);
  assert.deepEqual([partIn(again.given, 'level').level, again.marks.length, again.revision], [2, 1, null]);
});

test('work sent back with marks on it and no grade can be taken back too', async () => {
  const page = await handedIn(mine.ada);
  laptop.markups.save(mine.id, page, [ink(0.1)]);
  laptop.returns.revise(mine.id, cell(mine.ada), { whatToFix: 'The graph', reviseBy: null, criteria: [] });
  await laptop.app.send();
  const sent = await has(mine.ada);
  assert.deepEqual([sent.marks.length, sent.revision.whatToFix], [1, 'The graph']);
  laptop.returns.takeBack(mine.id, mine.lab, [mine.ada, mine.ben]);
  await laptop.app.send();
  const hidden = await has(mine.ada);
  assert.deepEqual([hidden.marks, hidden.revision], [[], null]);
  assert.equal(laptop.returns.takeBack(mine.id, mine.lab, [mine.ada, mine.ben]), null);
});

test('a Return ends a revision once the work is in again, and a Take Back after that leaves it ended', async () => {
  await handedIn(mine.ada);
  laptop.level(mine.ada, mine.method, 2);
  laptop.returns.revise(mine.id, cell(mine.ada), { whatToFix: 'The graph', reviseBy: null, criteria: [] });
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  assert.equal(laptop.returns.revisionOf(mine.id, cell(mine.ada)).state, 'open');
  // They were asked already.
  assert.equal(
    laptop.returns.revise(mine.id, cell(mine.ada), { whatToFix: 'More', reviseBy: null, criteria: [] }),
    null,
  );
  await laptop.handins.add(mine.id, cell(mine.ada), [picture()], 'new');
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ada)).map(({ version }) => version),
    [2, 1],
  );
  assert.equal(laptop.returns.revisionOf(mine.id, cell(mine.ada)).state, 'sent');
  laptop.level(mine.ada, mine.method, 4);
  await laptop.app.send();
  assert.equal(partIn((await has(mine.ada)).given, 'level').level, 2);
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  await laptop.app.send();
  assert.equal(partIn((await has(mine.ada)).given, 'level').level, 4);
  assert.equal((await stored(mine, mine.ada, 'revision')).isDone, true);
  laptop.returns.takeBack(mine.id, mine.lab, [mine.ada]);
  await laptop.app.send();
  assert.equal((await stored(mine, mine.ada, 'revision')).isDone, true);
  assert.equal((await has(mine.ada)).revision, null);
});

test('marks are hidden from a student who is Missing or Excused, on work unsubmitted, or on work that shows none', async () => {
  const page = await handedIn(mine.ada);
  laptop.markups.save(mine.id, page, [ink(0.1)]);
  laptop.returns.give(mine.id, mine.lab, [mine.ada]);
  const status = put => laptop.marks.give(mine.id, [{ ...cell(mine.ada), part: 'status', put }]);
  const hidings = [
    [() => status('missing'), () => status(null)],
    [() => status('excused'), () => status(null)],
    [
      () => laptop.work.set(mine.id, mine.lab, { showsMarkup: false }),
      () => laptop.work.set(mine.id, mine.lab, { showsMarkup: true }),
    ],
    [() => laptop.handins.remove(mine.id, page.handin), () => laptop.things.putBack(mine.id, 'handin', page.handin)],
  ];
  for (const [hide, show] of hidings) {
    hide();
    await laptop.app.send();
    assert.equal(await seenBy(mine.ada), 0);
    show();
    await laptop.app.send();
    assert.equal(await seenBy(mine.ada), 1);
  }
});

test('work a group hands in together is in for each of them, and each sees the marks on it', async () => {
  const groups = [[mine.ada, mine.ben]];
  laptop.work.set(mine.id, mine.lab, { way: 'pair', groups, groupWork: 'group' });
  const page = await handedIn(mine.ada);
  assert.equal(laptop.handins.of(mine.id, cell(mine.ben))[0].id, page.handin);
  laptop.level(mine.ada, mine.method, 2);
  laptop.markups.save(mine.id, page, [ink(0.1)]);
  laptop.returns.give(mine.id, mine.lab, [mine.ada, mine.ben]);
  await laptop.app.send();
  assert.deepEqual([await seenBy(mine.ada), await seenBy(mine.ben)], [1, 1]);
  laptop.returns.takeBack(mine.id, mine.lab, [mine.ben]);
  await laptop.app.send();
  assert.deepEqual([await seenBy(mine.ada), await seenBy(mine.ben)], [1, 0]);
  laptop.returns.give(mine.id, mine.lab, [mine.ben]);
  // A mate who is Missing has no part in the group's work, and nor has another group, or anyone where each hands in their own.
  await deviceFor(mine.owner, mine).send([change([{ ...cell(mine.ada), part: 'status', put: 'missing' }])]);
  await laptop.app.send();
  assert.equal(await seenBy(mine.ben), 0);
  await deviceFor(mine.owner, mine).send([change([{ ...cell(mine.ada), part: 'status', put: null }])]);
  assert.equal(await seenBy(mine.ben), 1);
  laptop.work.set(mine.id, mine.lab, { groups: [[mine.ada], [mine.ben]] });
  await laptop.app.send();
  assert.equal(await seenBy(mine.ben), 0);
  laptop.work.set(mine.id, mine.lab, { groups, groupWork: 'each' });
  await laptop.app.send();
  assert.equal(await seenBy(mine.ben), 0);
});

test('marks are given at once in a class that holds nothing back, and those held are given when it stops holding', async () => {
  const page = await handedIn(mine.ada);
  const [one, two] = [ink(0.1), ink(0.2)];
  laptop.markups.save(mine.id, page, [one]);
  await laptop.app.send();
  assert.equal(await seenBy(mine.ada), 0);
  // Made before the mark, and sent after it.
  await setClass({ returns: 'on_save' }, HOUR);
  assert.equal(await seenBy(mine.ada), 1);
  laptop.markups.save(mine.id, page, [one, two]);
  await laptop.app.send();
  assert.equal(await seenBy(mine.ada), 2);
});

test('sent late, a Return gives no mark made after it, and a revision taken back since is not asked for', async () => {
  const page = await handedIn(mine.ada);
  const offline = (hours, act) => {
    laptop.app.clock.behind = hours * 3_600_000;
    act();
    laptop.app.clock.behind = 0;
  };
  offline(4, () => laptop.level(mine.ada, mine.method, 2));
  offline(4, () => laptop.markups.save(mine.id, page, [ink(0.1)]));
  await laptop.app.send();
  await phone.app.send();
  offline(3, () => laptop.returns.give(mine.id, mine.lab, [mine.ada]));
  phone.markups.save(mine.id, page, [...phone.markups.read(mine.id, page), ink(0.2)]);
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual(
    (await has(mine.ada)).marks.map(({ put }) => put.x),
    [0.1],
  );
  await phone.app.send();
  const ask = { whatToFix: 'The graph', reviseBy: null, criteria: [] };
  offline(1, () => laptop.returns.revise(mine.id, cell(mine.ada), ask));
  phone.returns.takeBack(mine.id, mine.lab, [mine.ada]);
  await phone.app.send();
  await laptop.app.send();
  assert.equal(await stored(mine, mine.ada, 'revision'), null);
});
