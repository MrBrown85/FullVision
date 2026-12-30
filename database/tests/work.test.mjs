// Who can see what, and saves: a student has only the marking that was returned to them, and work and its files are never
// lost or written over. The rules: docs/decisions/2026-12-05-quiz-returned-copy.md, 2026-12-16-take-back-a-return.md, and
// for Replace, docs/plans/add-work-parity.md ("Faults in Today's Add Work").
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deviceFor, fields, stored, storedThing } from './world.mjs';
import { handIn, picture, workApp } from './work-app.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await deviceFor(mine.owner, mine).send([
    change(fields('class', mine.id, { studentPage: true, returns: 'on_return' })),
  ]);
  [laptop, phone] = [await workApp(mine), await workApp(mine)];
});

const three = { level: 3, sign: 0 };
const cell = (student, work = mine.lab) => ({ student, work });
const has = (student, work = mine.lab) => server.studentHas(mine, student, work);
const partIn = (copy, part) => copy?.find(each => each.part === part)?.put ?? null;

/** A sent try at the quiz, with one question on it. */
async function sentTry(student, place = 1) {
  const [id, question] = [randomUUID(), randomUUID()];
  const asked = { here: true, work: mine.quiz, kind: 'text', prompt: 'Why?', points: 4 };
  await deviceFor(mine.owner, mine).send([change(fields('question', question, asked))]);
  await server.addTry(mine, { id, student, place, answers: { [question]: { said: 'Because' } } });
  await laptop.app.send();
  return { student, try: id, question };
}
const marked = ({ question }, earned) => ({
  earned,
  possible: 4,
  questions: { [question]: { earned, result: 'partly' } },
});
const handedIn = (student, version) => handIn(laptop, mine, { student, version });

test('a returned quiz carries its marking and the notes for the student, and never a note only for the teacher', async () => {
  const sent = await sentTry(mine.ada);
  const [note, own] = [randomUUID(), randomUUID()];
  laptop.tries.remark(mine.id, sent, { text: note, onlyMe: false });
  laptop.tries.confirm(mine.id, mine.quiz, [{ ...sent, marked: marked(sent, 3), scores: [] }], 'confirm');
  await laptop.app.send();
  assert.equal((await has(mine.ada, mine.quiz)).given, null);
  laptop.returns.give(mine.id, mine.quiz, [mine.ada]);
  await laptop.app.send();
  const { given } = await has(mine.ada, mine.quiz);
  assert.equal(partIn(given, 'quiz').earned, 3);
  assert.equal(partIn(given, 'remark').text, note);
  // Changed after the return, it waits for the next one. Only for the teacher, it never goes.
  laptop.tries.remark(mine.id, sent, { text: own, onlyMe: true });
  await laptop.app.send();
  assert.equal(partIn((await has(mine.ada, mine.quiz)).given, 'remark').text, note);
  laptop.returns.give(mine.id, mine.quiz, [mine.ada]);
  await laptop.app.send();
  assert.equal(JSON.stringify(await has(mine.ada, mine.quiz)).includes(own), false);
  assert.equal(partIn((await has(mine.ada, mine.quiz)).given, 'remark'), null);
});

test('returning a class holds back a quiz with an answer still to assess, and gives it when that is asked for', async () => {
  for (const student of [mine.ada, mine.ben]) {
    const sent = await sentTry(student);
    laptop.tries.confirm(mine.id, mine.quiz, [{ ...sent, marked: marked(sent, 2), scores: [] }], 'confirm');
  }
  laptop.toAssess.add(mine.ben);
  assert.deepEqual(laptop.returns.give(mine.id, mine.quiz, [mine.ada, mine.ben]).leftOut, [mine.ben]);
  await laptop.app.send();
  assert.equal(partIn((await has(mine.ada, mine.quiz)).given, 'quiz').earned, 2);
  assert.equal((await has(mine.ben, mine.quiz)).given, null);
  laptop.returns.give(mine.id, mine.quiz, [mine.ben], 'unassessed too');
  await laptop.app.send();
  assert.equal(partIn((await has(mine.ben, mine.quiz)).given, 'quiz').earned, 2);
});

test('Confirm and Update never replace a level given by hand, Update moves one Confirm wrote, and Undo puts it back', async () => {
  const sent = await sentTry(mine.ada);
  const about = { work: mine.quiz, competency: mine.competency };
  await deviceFor(mine.owner, mine).send([
    change(fields('assessment', mine.quiz, { scoring: 'levels', outOf: null, competencies: [mine.competency] })),
  ]);
  await laptop.app.send();
  const confirm = (level, how, sign = 0) => {
    const from = { level, sign: 0 };
    const scores = [{ part: 'level', competency: mine.competency, put: { level, sign }, from }];
    return laptop.tries.confirm(mine.id, mine.quiz, [{ ...sent, marked: marked(sent, level), scores }], how);
  };
  confirm(2, 'confirm');
  const moved = confirm(3, 'update');
  await laptop.app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', about), three);
  laptop.app.undo(moved);
  await laptop.app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', about), { level: 2, sign: 0 });
  // One the teacher moved before confirming it stays while its answers come to what they did (shared/grader.ts, Confirm).
  laptop.marks.give(mine.id, [{ ...cell(mine.ada, mine.quiz), part: 'level', competency: mine.competency, put: null }]);
  confirm(2, 'confirm', 1);
  confirm(2, 'update');
  await laptop.app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', about), { level: 2, sign: 1 });
  laptop.marks.give(mine.id, [
    { ...cell(mine.ada, mine.quiz), part: 'level', competency: mine.competency, put: three },
  ]);
  confirm(4, 'confirm');
  confirm(1, 'update');
  await laptop.app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', about), three);
});

test('Confirm gives the score of a quiz changed to Points, where a Complete was given by hand', async () => {
  // docs/decisions/2026-12-29-scores-when-the-scoring-changes.md: that work has no grade until a score is given.
  const [device, sent] = [deviceFor(mine.owner, mine), await sentTry(mine.ada)];
  const scoredBy = scoring => device.send([change(fields('assessment', mine.quiz, scoring))]);
  await scoredBy({ scoring: 'complete', outOf: null });
  await laptop.app.send();
  laptop.marks.give(mine.id, [{ ...cell(mine.ada, mine.quiz), part: 'score', put: { complete: true } }]);
  await laptop.app.send();
  await scoredBy({ scoring: 'points', outOf: 4 });
  await laptop.app.send();
  const confirm = points => {
    const scores = [{ part: 'score', put: { points, outOf: null } }];
    laptop.tries.confirm(mine.id, mine.quiz, [{ ...sent, marked: marked(sent, points), scores }], 'confirm');
  };
  confirm(3);
  confirm(1); // one is given now, and stays
  await laptop.app.send();
  assert.equal((await stored(mine, mine.ada, 'score', { work: mine.quiz })).points, 3);
});

test('a student marked Missing gets no score from Confirm, and is no longer writing on a day of their own', async () => {
  const sent = await sentTry(mine.ada);
  laptop.tries.writeOn(mine.id, cell(mine.ada, mine.quiz), '2026-12-15');
  laptop.marks.give(mine.id, [{ ...cell(mine.ada, mine.quiz), part: 'status', put: 'missing' }]);
  const scores = [{ part: 'score', put: { points: 3, outOf: 4 } }];
  assert.equal(
    laptop.tries.confirm(mine.id, mine.quiz, [{ ...sent, marked: marked(sent, 3), scores }], 'confirm'),
    null,
  );
  await laptop.app.send();
  assert.equal(await stored(mine, mine.ada, 'writeOn', { work: mine.quiz }), null);
});

test('notes on a try that does not count are not given with the one that does', async () => {
  const [first, second] = [await sentTry(mine.ada), await sentTry(mine.ada, 2)];
  laptop.tries.remark(mine.id, first, { text: 'Not this one', onlyMe: false });
  laptop.tries.remark(mine.id, second, { text: 'This one', onlyMe: false });
  laptop.tries.confirm(mine.id, mine.quiz, [{ ...second, marked: marked(second, 3), scores: [] }], 'confirm');
  laptop.returns.give(mine.id, mine.quiz, [mine.ada]);
  const texts = copy => copy.filter(({ part }) => part === 'remark').map(({ put }) => put.text);
  const { given } = laptop.app.read(mine.id, `${mine.ada}/${mine.quiz}`).returned;
  await laptop.app.send();
  assert.deepEqual([texts(given), texts((await has(mine.ada, mine.quiz)).given)], [['This one'], ['This one']]);
});

test('a page added with no internet stays on the device until the server has it, whatever is lost on the way', async () => {
  const page = picture();
  // With no room for it, nothing is said to be handed in.
  const { keepFiles } = laptop.app.store;
  laptop.app.store.keepFiles = () => Promise.reject(new Error('full'));
  await assert.rejects(laptop.handins.add(mine.id, cell(mine.ada), [page], 'new'), /full/);
  assert.deepEqual(laptop.handins.of(mine.id, cell(mine.ada)), []);
  laptop.app.store.keepFiles = keepFiles;
  laptop.app.server.next = 'offline';
  await laptop.handins.add(mine.id, cell(mine.ada), [page], 'new');
  await assert.rejects(laptop.files.send());
  let app = await laptop.reopen();
  const [
    {
      files: [{ id }],
    },
  ] = app.handins.of(mine.id, cell(mine.ada));
  for (const fault of ['put offline', 'put lost', 'arrived lost']) {
    app.door.next = fault;
    await assert.rejects(app.files.send());
    assert.deepEqual(await app.files.waiting(), [{ id, classId: mine.id, isHeld: false }]);
    app = await app.reopen();
  }
  await app.files.send();
  assert.deepEqual(await app.files.waiting(), []);
  assert.deepEqual(await server.fileOf(mine, id), Buffer.from(await page.data.arrayBuffer()).length);
  assert.ok((await storedThing(mine, 'file', id)).arrivedAt);
});

test('pages for a student who has just handed in are not put in, and stay on the device until the teacher lets them go', async () => {
  const page = picture();
  await laptop.handins.add(mine.id, cell(mine.ada), [page], 'new');
  const theirs = randomUUID();
  await server.addHandin(mine, { id: theirs, file: randomUUID(), student: mine.ada, version: 1 });
  await laptop.files.send();
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ada)).map(({ id }) => id),
    [theirs],
  );
  assert.deepEqual(
    (await laptop.files.waiting()).map(({ isHeld }) => isHeld),
    [true],
  );
  const app = await laptop.reopen();
  const [kept, ...others] = app.handins.refused(mine.id);
  assert.deepEqual([kept.student, kept.work, kept.why, others], [mine.ada, mine.lab, 'already in', []]);
  const opened = await app.files.open(mine.id, { id: kept.pages[0].id, storedAs: null }, 'whole');
  assert.equal(await opened.text(), await page.data.text());
  await app.handins.letGo(mine.id, [kept.change]);
  assert.deepEqual([app.handins.refused(mine.id), await app.files.waiting()], [[], []]);
  assert.deepEqual((await app.reopen()).handins.refused(mine.id), []);
});

test('pages put on work that was taken back meanwhile are refused, not lost with it', async () => {
  const { handin } = await handedIn(mine.ada);
  await phone.app.send();
  laptop.handins.remove(mine.id, handin);
  await laptop.app.send();
  await phone.handins.add(mine.id, cell(mine.ada), [picture()], 'add');
  await phone.files.send();
  const [kept] = phone.handins.refused(mine.id);
  assert.deepEqual([kept.student, kept.work, kept.why], [mine.ada, mine.lab, 'nothing in']);
});

test('Replace takes the place of the work the teacher saw, and of nothing sent since', async () => {
  const seen = await handedIn(mine.ada);
  await phone.app.send();
  const { change: replaced } = await laptop.handins.add(mine.id, cell(mine.ada), [picture()], { replace: seen.handin });
  await laptop.files.send();
  const [now] = laptop.handins.of(mine.id, cell(mine.ada));
  assert.notEqual(now.id, seen.handin);
  await phone.handins.add(mine.id, cell(mine.ada), [picture()], { replace: seen.handin });
  await phone.files.send();
  assert.deepEqual(
    phone.handins.of(mine.id, cell(mine.ada)).map(({ id }) => id),
    [now.id],
  );
  const late = await phone.handins.add(mine.id, cell(mine.ada), [picture()], { replace: seen.handin });
  assert.equal(late.why, 'already in');
  // What was replaced is only gone.
  const { things } = await deviceFor(mine.owner, mine).catchUp(null);
  assert.ok(things.find(({ id }) => id === seen.handin).goneAt);
  laptop.app.undo(replaced);
  await laptop.app.send();
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ada)).map(({ id }) => id),
    [seen.handin],
  );
});

test('a Word file a teacher adds is kept as the student’s writing, and never goes over what a student typed', async () => {
  const typed = words => ({ v: 1, blocks: [{ t: 'p', c: [{ x: words }] }] });
  const [words, theirs] = [randomUUID(), randomUUID()];
  await laptop.handins.add(mine.id, cell(mine.ada), [picture()], { writing: typed(words) });
  await laptop.files.send();
  const [{ id, files }] = laptop.handins.of(mine.id, cell(mine.ada));
  assert.deepEqual((await storedThing(mine, 'handin', id)).writing, typed(words));
  assert.equal(files.length, 1);
  // Theirs came in first: neither a new hand-in nor their own is written over.
  const { handin } = await handIn(phone, mine, { student: mine.ben, writing: typed(theirs) });
  await laptop.handins.add(mine.id, cell(mine.ben), [], { writing: typed(words) });
  await laptop.files.send();
  const over = change(fields('handin', handin, { writing: typed(words) }));
  const { outcomes } = await deviceFor(mine.owner, mine).send([over]);
  assert.equal(outcomes[0].is, 'refused');
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ben)).map(({ writing }) => writing),
    [typed(theirs)],
  );
});

test('an Unsubmit is not undone over work that came in since', async () => {
  const { handin } = await handedIn(mine.ada);
  const unsubmit = laptop.handins.remove(mine.id, handin);
  await laptop.app.send();
  const { handin: since } = await handedIn(mine.ada);
  laptop.app.undo(unsubmit);
  await laptop.app.send();
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ada)).map(({ id }) => id),
    [since],
  );
});

test('a hand-in takes 30 pages, counting those added on another device', async () => {
  const { handin } = await handedIn(mine.ada);
  await phone.app.send();
  const pages = count => Array.from({ length: count }, picture);
  const added = await laptop.handins.add(mine.id, cell(mine.ada), pages(20), 'add');
  await phone.handins.add(mine.id, cell(mine.ada), pages(10), 'add');
  await laptop.app.send();
  await phone.app.send();
  const { things } = await deviceFor(mine.owner, mine).catchUp(null);
  assert.equal(things.filter(({ thing, fields: { handin: on } }) => thing === 'file' && on === handin).length, 21);
  const { why, room } = await laptop.handins.add(mine.id, cell(mine.ada), pages(10), 'add');
  assert.deepEqual([why, room], ['too many pages', 9]);
  // They keep the order they were added in, and pages that were undone take no room.
  assert.deepEqual(
    laptop.handins.of(mine.id, cell(mine.ada))[0].files.map(({ position }) => position),
    Array.from({ length: 21 }, (_, place) => place),
  );
  laptop.app.undo(added.change);
  await laptop.app.send();
  await laptop.handins.add(mine.id, cell(mine.ada), pages(29), 'add');
  await laptop.app.send();
  assert.equal(laptop.handins.of(mine.id, cell(mine.ada))[0].files.length, 30);
});

test('Handed In on Paper is only for those with nothing in', async () => {
  const { handin } = await handedIn(mine.ada);
  assert.equal(laptop.handins.onPaper(mine.id, mine.lab, [mine.ada, mine.ben]).length, 1);
  await laptop.app.send();
  const idsOf = student => laptop.handins.of(mine.id, cell(student)).map(({ id, onPaper }) => [id, onPaper]);
  assert.deepEqual(idsOf(mine.ada), [[handin, false]]);
  assert.equal(idsOf(mine.ben)[0][1], true);
  // Where the server had work this device never heard of, it says so.
  const paper = fields('handin', randomUUID(), { here: true, student: mine.ada, work: mine.lab, onPaper: true });
  const { outcomes } = await deviceFor(mine.owner, mine).send([change(paper)]);
  assert.equal(outcomes[0].why, 'already in');
});

test('work that is in stops its assignment going back to a Draft', async () => {
  await handedIn(mine.ada);
  assert.equal(laptop.work.toDraft(mine.id, mine.lab), null);
  await laptop.app.send();
  assert.notEqual((await storedThing(mine, 'assessment', mine.lab)).isDraft, true);
});
