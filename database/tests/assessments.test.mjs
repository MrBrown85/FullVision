// Grades and saves: work is stored whole, comes back from Recently Deleted with its marks, and a Draft counts toward no
// grade (docs/decisions/2026-12-23-drafts-count-toward-no-grade.md). Undated work: docs/DECISIONS.md, 2026-11-10, 4.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { markKey } from '../../layer/change.ts';
import { openNoSchool } from '../../layer/no-school.ts';
import { editsOf } from '../../layer/things.ts';
import { server } from './server.mjs';
import { addClass, addStudent, addTeacher, change, deviceFor, hoursAgo, stored } from './world.mjs';
import { handIn, TODAY, workApp } from './work-app.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  [laptop, phone] = [await workApp(mine), await workApp(mine)];
});
const four = { level: 4, sign: 0 };
const SETTINGS = {
  shufflesQuestions: true,
  shufflesChoices: false,
  tries: 2,
  counts: 'latest',
  shows: 'right',
  showsTotal: true,
  afterDue: 'until',
  openUntil: '2026-12-18',
  corrections: 'half',
};
let made = 0xffff;
/** Each new one's id sorts before the last's, so only its place can keep the order. */
const question = (prompt, more = {}) => ({
  id: (made--).toString(16) + randomUUID().slice(4),
  passage: null,
  competency: null,
  kind: 'number',
  prompt,
  points: 2,
  isMultiple: false,
  forEveryone: null,
  choices: null,
  body: null,
  answer: { answer: 12, tolerance: 0.5 },
  ...more,
});

test('work made with no internet is stored whole and once, its quiz too, and two devices can change different questions', async () => {
  const passage = { id: randomUUID(), title: 'The Tide', words: 'The sea came in.' };
  const choices = [
    { id: 'a', text: 'In' },
    { id: 'b', text: 'Out' },
  ];
  const asked = question('Which way?', { kind: 'choice', choices, passage: passage.id, competency: mine.competency });
  const [second, third] = [question('How long?'), question('How far?')];
  const puts = {
    title: 'Tides Quiz',
    description: 'Chapter 4',
    assigned: '2026-12-03',
    due: '2026-12-10',
    scoring: 'points',
    outOf: 6,
    competencies: [mine.competency],
    core: ['CT'],
    kind: 'written',
    factor: 2,
    showsFactored: true,
    way: 'pair',
    groups: [[mine.ada, mine.ben]],
    leftOut: [],
    takes: ['photos', 'link'],
    afterDue: 'until',
    acceptUntil: '2026-12-12',
    showsMarkup: false,
    quiz: SETTINGS,
  };
  const { id } = laptop.work.make(mine.id, puts, { questions: [asked, second, third], passages: [passage] });
  laptop.app.server.next = 'lost';
  await assert.rejects(laptop.app.send());
  await laptop.app.send();
  await phone.app.send();
  const read = phone.work.read(mine.id, id);
  assert.deepEqual(Object.fromEntries(Object.keys(puts).map(field => [field, read[field]])), puts);
  assert.deepEqual(phone.work.questions(mine.id, id), { questions: [asked, second, third], passages: [passage] });

  const [reworded, repriced] = [
    { ...second, prompt: 'How many hours?' },
    { ...asked, points: 5 },
  ];
  laptop.work.set(mine.id, id, {}, { questions: [asked, reworded], passages: [passage] });
  phone.work.set(mine.id, id, {}, { questions: [repriced, second, third], passages: [passage] });
  await laptop.app.send();
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual(laptop.work.questions(mine.id, id).questions, [repriced, reworded]);
});

test('of two pieces made with no internet and sent together, the one made later is the later', async () => {
  const [first, second] = ['Lab 2', 'Lab 3'].map(title => laptop.work.make(mine.id, { title, scoring: 'levels' }).id);
  await laptop.app.send();
  laptop.work.set(mine.id, first, { title: 'Lab 2B' });
  await laptop.app.send();
  await phone.app.send();
  const [one, two] = [first, second].map(id => phone.work.read(mine.id, id).madeAt);
  assert.ok(one < two, `${one} before ${two}`);
  // With no day given, it is assigned the day it is made.
  assert.equal(phone.work.read(mine.id, first).assigned, TODAY);
});

test('a Draft counts toward no grade and keeps its mark, and work with a mark on it does not go back to a Draft', async () => {
  const { id } = laptop.work.make(mine.id, {
    title: 'Essay',
    scoring: 'levels',
    competencies: [mine.competency],
    isDraft: true,
    assigned: '2026-11-20',
  });
  const cell = { student: mine.ada, work: id, part: 'level', competency: mine.competency, put: four };
  laptop.marks.give(mine.id, [cell]);
  assert.deepEqual(laptop.entries(mine.ada), []);
  laptop.work.assign(mine.id, [id]);
  await laptop.app.send();
  await phone.app.send();
  const [entry] = phone.entries(mine.ada);
  // A day already past moves to the day it was given out.
  assert.deepEqual([entry.tagId, entry.score, entry.date], [mine.competency, 4, TODAY]);
  assert.equal(phone.work.toDraft(mine.id, id), null);
  assert.equal(phone.work.read(mine.id, id).isDraft, false);
});

test('work deleted and put back has its marks, one given meanwhile too, and the rubric that was deleted after it', async () => {
  laptop.level(mine.ada, mine.method, 4);
  await laptop.app.send();
  await phone.app.send();
  phone.level(mine.ben, mine.method, 4);
  laptop.work.remove(mine.id, [mine.lab]);
  await laptop.app.send();
  assert.deepEqual(laptop.entries(mine.ada), []);
  laptop.rubrics.remove(mine.id, mine.rubric);
  await laptop.app.send();
  await phone.app.send();
  assert.deepEqual(
    phone.work.deleted(mine.id).map(({ id }) => id),
    [mine.lab],
  );
  phone.work.putBack(mine.id, mine.lab);
  await phone.app.send();
  await laptop.app.send();
  assert.equal(laptop.work.read(mine.id, mine.lab).rubric, mine.rubric);
  for (const student of [mine.ada, mine.ben]) assert.equal(laptop.entries(student)[0].score, 4);
  // One the teacher had already deleted stays deleted.
  laptop.rubrics.remove(mine.id, mine.rubric);
  await laptop.app.send();
  laptop.work.remove(mine.id, [mine.lab]);
  await laptop.app.send();
  laptop.work.putBack(mine.id, mine.lab);
  await laptop.app.send();
  assert.equal(laptop.work.read(mine.id, mine.lab).rubric, null);
});

test('work deleted for good goes from every device with its marks, and nothing sent late brings it back', async () => {
  const noted = randomUUID();
  laptop.level(mine.ada, mine.method, 4);
  await laptop.app.send();
  await deviceFor(mine.owner, mine).send([
    change(editsOf('observation', noted, { here: true, student: mine.ada, work: mine.lab, words: 'Careful.' })),
  ]);
  await server.addHandin(mine, { id: randomUUID(), file: randomUUID(), student: mine.ada });
  await phone.app.send();
  // Only work already in Recently Deleted can be.
  assert.equal(laptop.work.deleteForGood(mine.id, mine.lab), null);
  const soon = await deviceFor(mine.owner, mine).send([change(editsOf('assessment', mine.lab, { forever: true }))]);
  assert.equal(soon.outcomes[0].passedOver[0].why, 'not deleted');
  laptop.work.remove(mine.id, [mine.lab]);
  laptop.work.deleteForGood(mine.id, mine.lab);
  assert.deepEqual(laptop.work.deleted(mine.id), []);
  await laptop.app.send();
  phone.level(mine.ada, mine.method, 2);
  phone.work.putBack(mine.id, mine.lab);
  await phone.app.send();
  for (const { work } of [laptop, phone, await workApp(mine)])
    assert.deepEqual([work.read(mine.id, mine.lab), work.deleted(mine.id)], [null, []]);
  const { things, marks } = await deviceFor(mine.owner, mine).catchUp(null);
  assert.deepEqual([marks, things.filter(({ thing }) => ['handin', 'file', 'observation'].includes(thing))], [[], []]);
});

test('one level for the whole work goes on each competency it is then given, and on none that has a level', async () => {
  const { id } = laptop.work.make(mine.id, { title: 'Talk', scoring: 'levels' });
  const put = (student, level, about) => ({ student, work: id, part: 'level', ...about, put: { level, sign: 0 } });
  laptop.marks.give(mine.id, [put(mine.ada, 4), put(mine.ben, 2)]);
  laptop.app.add(mine.id, [put(mine.ben, 3, { competency: mine.competency })]);
  laptop.work.set(mine.id, id, { competencies: [mine.competency] });
  await laptop.app.send();
  const about = { work: id, competency: mine.competency };
  assert.deepEqual(await stored(mine, mine.ada, 'level', about), four);
  assert.deepEqual(await stored(mine, mine.ben, 'level', about), { level: 3, sign: 0 });
});

test('work given a rubric has each level on the rows about its competency, with its comment, and never over a row’s own', async () => {
  const { id } = laptop.work.make(mine.id, { title: 'Talk', scoring: 'levels', competencies: [mine.competency] });
  const rows = laptop.lab().rows.map(row => ({ ...row, competencies: [mine.competency] }));
  laptop.rubrics.save(mine.id, { ...laptop.lab(), rows });
  const put = (part, about, value) => ({ student: mine.ada, work: id, part, ...about, put: value });
  const competency = { competency: mine.competency };
  laptop.app.add(mine.id, [
    put('level', competency, { level: 3, sign: 1 }),
    put('line', competency, 'Clear steps'),
    put('level', { criterion: mine.results }, { level: 2, sign: 0 }),
  ]);
  laptop.work.set(mine.id, id, { rubric: mine.rubric });
  await laptop.app.send();
  const has = (part, about) => stored(mine, mine.ada, part, { work: id, ...about });
  assert.deepEqual(await has('level', { criterion: mine.method }), { level: 3, sign: 1 });
  assert.equal(await has('line', { criterion: mine.method }), 'Clear steps');
  assert.deepEqual(await has('level', { criterion: mine.results }), { level: 2, sign: 0 });
  assert.deepEqual(await has('level', competency), { level: 3, sign: 1 });
});

/** Talk, on one competency, in a class that holds grades, with a level for each of these and all of them returned. */
async function returnedTalk(levels) {
  const { competency } = mine;
  await deviceFor(mine.owner, mine).send([
    change(editsOf('class', mine.id, { studentPage: true, returns: 'on_return' })),
  ]);
  await laptop.app.send();
  const { id } = laptop.work.make(mine.id, { title: 'Talk', scoring: 'levels', competencies: [competency] });
  const rows = laptop.lab().rows.map(row => ({ ...row, competencies: [competency] }));
  laptop.rubrics.save(mine.id, { ...laptop.lab(), rows });
  const put = (student, level) => ({ student, work: id, part: 'level', competency, put: { level, sign: 0 } });
  laptop.app.add(
    mine.id,
    levels.map(([student, level]) => put(student, level)),
  );
  const students = levels.map(([student]) => student);
  laptop.returns.give(mine.id, id, students);
  await laptop.app.send();
  await phone.app.send();
  const markOf = student => laptop.app.read(mine.id, markKey({ student, work: id }));
  const rowsIn = held => held.filter(({ criterion }) => criterion).map(each => each.put.level);
  /** The levels on rows that each student has, and that the teacher sees. */
  const onRows = () =>
    students.map(student => [
      rowsIn(markOf(student).returned.given ?? []),
      rowsIn(Object.values(markOf(student).parts)),
    ]);
  const returnedOf = student => {
    const { returnedAt, updatedAt, before } = markOf(student).returned;
    return { returnedAt, updatedAt, before };
  };
  return { id, put, markOf, onRows, returnedOf };
}

test('work given a rubric leaves a returned mark returned as it was, and one changed since a Draft; Undo and Redo keep it so', async () => {
  const { ada, ben } = mine;
  const cal = await addStudent(mine, 'Cal');
  await laptop.app.send();
  const { id, put, onRows, returnedOf } = await returnedTalk([[ada, 3], [ben, 2], [cal, 1]]); // prettier-ignore
  laptop.app.add(mine.id, [put(ben, 4)]);
  const page = await handIn(laptop, mine, { student: cal, work: id });
  laptop.markups.save(mine.id, page, [{ id: randomUUID(), put: { type: 'tick', color: 'red', x: 0.1, y: 0.5 } }]);
  await laptop.app.send();
  const was = returnedOf(ada);
  const saved = laptop.work.set(mine.id, id, { rubric: mine.rubric });
  const those = [[[3, 3], [3, 3]], [[], [4, 4]], [[1, 1], [1, 1]]]; // prettier-ignore
  assert.deepEqual(onRows(), those);
  await laptop.app.send();
  assert.deepEqual([onRows(), returnedOf(ada)], [those, was]);
  // The marks on Cal's pages still wait.
  assert.equal(laptop.markups.isWaiting(mine.id, id, cal), true);
  const undone = laptop.app.undo(saved);
  await laptop.app.send();
  assert.deepEqual([onRows(), returnedOf(ada)], [[[[], []], [[], []], [[], []]], was]); // prettier-ignore
  laptop.app.undo(undone);
  await laptop.app.send();
  assert.deepEqual([onRows(), returnedOf(ada)], [those, was]);
});

test('work given a rubric on one device gives out nothing done on another that it hasn’t heard of', async () => {
  const { ada, ben, competency } = mine;
  const [cal, dee] = [await addStudent(mine, 'Cal'), await addStudent(mine, 'Dee')];
  await laptop.app.send();
  const { id, put, markOf } = await returnedTalk([[ada, 3], [ben, 2], [cal, 1], [dee, 4]]); // prettier-ignore
  phone.app.add(mine.id, [{ student: ada, work: id, part: 'comment', put: 'Not yet' }, put(ben, 4)]);
  phone.returns.takeBack(mine.id, id, [cal]);
  // Returned again with another level: the one the laptop still has is not what Dee has.
  phone.app.add(mine.id, [put(dee, 2)]);
  phone.returns.give(mine.id, id, [dee]);
  await phone.app.send();
  laptop.work.set(mine.id, id, { rubric: mine.rubric });
  await laptop.app.send();
  await laptop.app.send();
  const has = student =>
    (markOf(student).returned.given ?? []).map(each => [each.part, each.competency === competency, each.put.level]);
  assert.deepEqual(
    [ada, ben, cal, dee].map(has),
    [[['level', true, 3]], [['level', true, 2]], [], [['level', true, 2]]], // prettier-ignore
  );
  assert.ok(markOf(cal).returned.takenBackAt);
});

/** The same Talk on two competencies, each row of its rubric about both: each student's levels on them, all returned. */
async function talkOnTwo(levels) {
  const { competency, method } = mine;
  const talk = await returnedTalk(levels.map(([student, first]) => [student, first]));
  const { id, put, markOf } = talk;
  const other = randomUUID();
  laptop.app.add(mine.id, editsOf('competency', other, { here: true, name: 'Plan' }));
  laptop.work.set(mine.id, id, { competencies: [competency, other] });
  const rows = laptop.lab().rows.map(row => ({ ...row, competencies: [competency, other] }));
  laptop.rubrics.save(mine.id, { ...laptop.lab(), rows });
  const seconds = levels.map(([student, , second]) => ({ ...put(student, second), competency: other }));
  laptop.app.add(mine.id, seconds);
  const students = levels.map(([student]) => student);
  laptop.returns.give(mine.id, id, students);
  await laptop.app.send();
  await phone.app.send();
  const onRow = (student, level) => ({ ...put(student, level), competency: undefined, criterion: method });
  /** The level each student has on the first row. */
  const onMethod = () =>
    students.map(student => markOf(student).returned.given.find(each => each.criterion === method)?.put.level ?? null);
  return { ...talk, onRow, onMethod };
}

test('a rubric save that lands late, or is undone and redone, gives and takes nothing drafted on a row since', async () => {
  const { ada, ben } = mine;
  const { id, onRow, onMethod } = await talkOnTwo([[ada, 3, 4], [ben, 3, 4]]); // prettier-ignore
  // The laptop's waits with no internet, and the phone's comes after it and is in first.
  const late = laptop.work.set(mine.id, id, { rubric: mine.rubric });
  phone.work.set(mine.id, id, { rubric: mine.rubric });
  await phone.app.send();
  phone.app.add(mine.id, [onRow(ada, 4), { ...onRow(ben, 4), put: null }]);
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual(onMethod(), [3, 3]);
  const undone = laptop.app.undo(late);
  await laptop.app.send();
  assert.deepEqual(onMethod(), [3, 3]);
  laptop.app.undo(undone);
  await laptop.app.send();
  assert.deepEqual(onMethod(), [3, 3]);
});

test('a rubric save made with no internet gives no level from a draft, though a student has that level on the row’s other competency', async () => {
  const { ada } = mine;
  const { id, put, onMethod } = await talkOnTwo([[ada, 2, 4]]);
  laptop.app.add(mine.id, [put(ada, 4)]);
  laptop.work.set(mine.id, id, { rubric: mine.rubric });
  phone.app.add(mine.id, [put(ada, 3)]);
  phone.returns.give(mine.id, id, [ada]);
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual(onMethod(), [null]);
});

test('a rubric given again on another device, later, changes no row a student has', async () => {
  const { ada, ben } = mine;
  const { id, put, onRow, onMethod } = await talkOnTwo([[ada, 3, 4], [ben, 2, 4]]); // prettier-ignore
  phone.work.set(mine.id, id, { rubric: mine.rubric });
  phone.app.add(mine.id, [onRow(ada, 4)]);
  phone.returns.give(mine.id, id, [ada]);
  phone.app.add(mine.id, [put(ben, 3)]);
  await phone.app.send();
  laptop.app.add(mine.id, [put(ben, 4)]);
  laptop.work.set(mine.id, id, { rubric: mine.rubric });
  await laptop.app.send();
  assert.deepEqual(onMethod(), [4, 2]);
});

test('a row set back to the group gives its mark to a member with none, but not to one who is Missing; differing marks stay, each apart; Undo takes it all back', async () => {
  const { ada, ben, method, results } = mine;
  const [cal, dee] = [await addStudent(mine, 'Cal'), await addStudent(mine, 'Dee')];
  await laptop.app.send();
  const group = { way: 'group', groups: [[ada, ben, cal, dee]], eachStudent: [method, results] };
  const { id } = laptop.work.make(mine.id, { title: 'Dam', scoring: 'levels', rubric: mine.rubric, ...group });
  const put = (student, criterion, level) => ({ student, work: id, part: 'level', criterion, put: { level, sign: 0 } });
  laptop.app.add(mine.id, [put(ada, method, 3), put(ada, results, 4), put(ben, results, 2)]);
  laptop.app.add(mine.id, [{ student: dee, work: id, part: 'status', put: 'missing' }]);
  const all = async (part, criterion) => {
    await laptop.app.send();
    const puts = [ada, ben, cal, dee].map(student => stored(mine, student, part, { work: id, criterion }));
    return (await Promise.all(puts)).map(each => each?.level ?? each);
  };
  const back = [method, results].map(row => ({ row, isEach: false }));
  const { change: made } = laptop.eachStudent.set(mine.id, id, back);
  assert.deepEqual(await all('level', method), [3, 3, 3, null]);
  assert.deepEqual(await all('level', results), [4, 2, null, null]);
  assert.deepEqual(await all('separate', results), [true, true, null, null]);
  laptop.app.undo(made);
  assert.deepEqual(await all('level', method), [3, null, null, null]);
  assert.deepEqual(await all('separate', results), [null, null, null, null]);
});

// BC keeps UTC-7 all year (migrations/2026112411): half past midnight there, where the old winter clock says the day before.
test('a grade given just after midnight in December counts from that day', async () => {
  const score = { student: mine.ada, work: mine.quiz, part: 'score', put: { points: 5, outOf: null } };
  await deviceFor(mine.owner, mine).send([change([score], Date.now() - Date.parse('2026-12-20T07:30:00Z'))]);
  await phone.app.send();
  assert.equal(phone.entries(mine.ada, mine.quiz)[0].date, '2026-12-20');
});

test('a grade on work with no date counts from the day it was first given, whatever is typed later', async () => {
  const score = points => ({ student: mine.ada, work: mine.quiz, part: 'score', put: { points, outOf: null } });
  const device = deviceFor(mine.owner, mine);
  await device.send([change([score(5)], hoursAgo(24 * 20))]);
  await device.send([change([score(8)], hoursAgo(24 * 3))]);
  await phone.app.send();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(
    Date.now() - hoursAgo(24 * 20),
  );
  const [entry] = phone.entries(mine.ada, mine.quiz);
  assert.deepEqual([entry.score, entry.date], [8, day]);
  // Work with a day counts from its own.
  phone.work.set(mine.id, mine.quiz, { assigned: '2026-11-02' });
  assert.equal(phone.entries(mine.ada, mine.quiz)[0].date, '2026-11-02');
});

const datesOf = due => ({ due, late: 'keep', until: '' });

test('a No School day marked on two devices offline is one day, kept with the due date it moved', async () => {
  const day = '2026-12-07';
  const move = { work: mine.lab, from: datesOf(day), to: datesOf('2026-12-08') };
  const noSchoolOn = device => openNoSchool({ things: device.things });
  for (const device of [laptop, phone])
    device.app.add(mine.id, [
      ...noSchoolOn(device).marking(mine.id, day, [move]),
      ...editsOf('assessment', mine.lab, { due: move.to.due }),
    ]);
  await laptop.app.send();
  await phone.app.send();
  const other = await workApp(mine);
  assert.deepEqual([...noSchoolOn(other).days(mine.id)], [[day, [move]]]);
  assert.equal(other.work.read(mine.id, mine.lab).due, '2026-12-08');
  other.app.add(mine.id, noSchoolOn(other).marking(mine.id, day, null));
  await other.app.send();
  assert.equal(noSchoolOn(await workApp(mine)).days(mine.id).size, 0);
});
