// Grades and saves: a rubric is changed, copied, deleted and put back, and every mark given on it stays with its row. The
// rules are from docs/DECISIONS.md: "a level on a removed competency or criterion is kept but counts nowhere; putting it
// back restores it" (2026-11-10), and Edit a Copy keeps the marks of the work it was made for.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { editsOf } from '../../layer/things.ts';
import { doorFile, openDoor } from './door-app.mjs';
import { server } from './server.mjs';
import { addClass, addTeacher, change, deviceFor, fields, stored, storedThing } from './world.mjs';
import { workApp } from './work-app.mjs';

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
const three = { level: 3, sign: 0 };
const counted = entries => entries.map(({ tagId, score }) => [tagId, score]);
/** What the server has, as a device that never opened the class reads it. */
const readAgain = async () => (await workApp(mine)).lab();

test('a rubric is stored whole, and two devices that changed different rows of it both keep their change', async () => {
  const levels = [
    { k: 1, name: 'Not Yet', level: 1, sign: 0 },
    { k: 2, name: 'Meeting', level: 3, sign: 1 },
  ];
  const written = {
    ...laptop.rubrics.newRow(),
    name: 'Safety',
    words: { 1: 'Reminded often', 2: 'Works safely' },
    points: { 1: 2, 2: 5 },
    weight: 2,
    competencies: [mine.competency],
    comments: [{ level: 2, text: 'Goggles on' }],
    isEach: true,
    boxes: [{ ...laptop.rubrics.newBox(2), label: 'Goggles' }],
  };
  const [method, results] = laptop.lab().rows;
  const saved = {
    ...laptop.lab(),
    levels,
    comments: ['Clear work'],
    rows: [{ ...method, name: 'Plan' }, results, written],
  };
  laptop.rubrics.save(mine.id, saved);
  const theirs = phone.lab().rows.map(row => (row.id === mine.results ? { ...row, name: 'Findings' } : row));
  phone.rubrics.save(mine.id, { ...phone.lab(), rows: theirs });
  await laptop.app.send();
  await phone.app.send();
  assert.deepEqual(await readAgain(), {
    ...saved,
    rows: [{ ...method, name: 'Plan' }, { ...results, name: 'Findings' }, written],
  });
});

test('a level given offline on a row taken out meanwhile is kept, counts for nothing, and comes back with the row', async () => {
  const was = laptop.lab();
  phone.level(mine.ada, mine.results, 3);
  laptop.rubrics.save(mine.id, { ...was, rows: was.rows.filter(({ id }) => id !== mine.results) });
  await laptop.app.send();
  await phone.app.send();
  assert.equal((await readAgain()).rows.length, 1);
  assert.deepEqual(await stored(mine, mine.ada, 'level', { criterion: mine.results }), three);
  assert.deepEqual(counted(phone.entries(mine.ada)), []);
  laptop.rubrics.save(mine.id, was);
  await laptop.app.send();
  await phone.app.send();
  assert.deepEqual(counted(phone.entries(mine.ada)), [[mine.results, 3]]);
});

test('a level on a competency its rubric does not score is stored, and counts in no grade', async () => {
  const extra = randomUUID();
  laptop.things.make(mine.id, [{ thing: 'competency', id: extra, fields: { name: 'Teamwork' } }]);
  laptop.work.set(mine.id, mine.lab, { competencies: [extra] });
  const cell = { student: mine.ada, work: mine.lab, part: 'level' };
  laptop.marks.give(mine.id, [{ ...cell, competency: extra, put: three }]);
  await laptop.app.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', { competency: extra }), three);
  assert.deepEqual(counted(laptop.entries(mine.ada)), []);
});

test('work moved to a copy of its rubric keeps every mark, one from a device that had not heard too, and moves back', async () => {
  laptop.level(mine.ada, mine.method, 4);
  laptop.marks.give(mine.id, [{ student: mine.ada, work: mine.lab, part: 'tick', checkbox: mine.box, put: true }]);
  // A copy of a copy: it goes by the first.
  const first = laptop.rubrics.copy(laptop.lab(), 'Lab (2)', 'this class');
  laptop.rubrics.save(mine.id, first);
  const copy = laptop.rubrics.copy(laptop.rubrics.read(mine.id, first.id), 'Lab (3)', 'this class');
  laptop.rubrics.save(mine.id, copy);
  const moved = laptop.work.set(mine.id, mine.lab, { rubric: copy.id });
  phone.level(mine.ada, mine.results, 3);
  await laptop.app.send();
  await phone.app.send();
  await laptop.app.send();
  const [method, results] = copy.rows;
  const byRow = (one, other) => one[1] - other[1];
  assert.deepEqual(counted(laptop.entries(mine.ada)).sort(byRow), [
    [results.id, 3],
    [method.id, 4],
  ]);
  const { rows, boxes } = laptop.work.workOf(mine.id, mine.lab);
  assert.deepEqual([rows, boxes], [[mine.method, mine.results], { [mine.box]: mine.method }]);
  // A mark given on the copy is on the first's row when the work is moved back.
  laptop.level(mine.ben, rubricRow(laptop, copy.id).origin, 2);
  laptop.app.undo(moved);
  await laptop.app.send();
  await phone.app.send();
  assert.deepEqual(counted(phone.entries(mine.ben)), [[mine.method, 2]]);
});
const rubricRow = (device, id) => device.rubrics.read(mine.id, id).rows[0];

test('a copy for another class is stored there, with rows of its own', async () => {
  const other = await addClass(mine.owner);
  const there = await workApp(other);
  const copy = there.rubrics.copy(laptop.lab(), 'Lab', 'another class');
  there.rubrics.save(other.id, copy);
  await there.app.send();
  assert.equal(there.app.saving().hasProblem, false);
  assert.equal((await storedThing(other, 'criterion', copy.rows[0].id)).copyOf, undefined);
  assert.equal((await storedThing(other, 'checkbox', copy.rows[0].boxes[0].id)).label, 'Labels every step');
});

test('a rubric deleted is off its work, and put back is on it again with every mark', async () => {
  laptop.level(mine.ada, mine.method, 3);
  laptop.rubrics.remove(mine.id, mine.rubric);
  await laptop.app.send();
  await phone.app.send();
  assert.equal(phone.work.read(mine.id, mine.lab).rubric, null);
  assert.deepEqual(phone.work.workOf(mine.id, mine.lab).rows, []);
  phone.rubrics.putBack(mine.id, mine.rubric);
  await phone.app.send();
  await laptop.app.send();
  assert.deepEqual(laptop.work.workOf(mine.id, mine.lab).rows, [mine.method, mine.results]);
  assert.deepEqual(counted(laptop.entries(mine.ada)), [[mine.method, 3]]);
});

test('a rubric deleted for good takes its marks, but not while deleted work or a copy of it needs them', async () => {
  const { rubrics, work } = laptop;
  const was = laptop.lab();
  const copy = rubrics.copy(was, 'Lab Again', 'this class');
  laptop.level(mine.ada, mine.method, 3);
  rubrics.save(mine.id, copy);
  rubrics.remove(mine.id, was.id);
  const forever = async id => {
    const { outcomes } = await deviceFor(mine.owner, mine).send([change(editsOf('rubric', id, { forever: true }))]);
    return outcomes[0].passedOver.map(({ why }) => why);
  };
  await laptop.app.send();
  assert.deepEqual([rubrics.deleteForGood(mine.id, was.id), await forever(was.id)], [null, ['needed']]);
  rubrics.remove(mine.id, copy.id);
  rubrics.deleteForGood(mine.id, copy.id);
  work.remove(mine.id, [mine.lab]);
  await laptop.app.send();
  assert.deepEqual([rubrics.deleteForGood(mine.id, was.id), await forever(was.id)], [null, ['needed']]);
  work.putBack(mine.id, mine.lab);
  rubrics.remove(mine.id, was.id);
  rubrics.deleteForGood(mine.id, was.id);
  await laptop.app.send();
  await phone.app.send();
  for (const app of [phone, await workApp(mine)]) {
    assert.equal(app.rubrics.read(mine.id, was.id), null);
    assert.equal(app.work.read(mine.id, mine.lab).title, 'Lab 1');
  }
  assert.equal(await stored(mine, mine.ada, 'level', { criterion: mine.method }), null);
});

// docs/decisions/2026-12-25-a-level-above-extending.md, 2 and 3: "The app remembers which of the two was clicked", it counts
// as Extending, and one below Emerging works the same way.
test('a level of the teacher’s own past Extending or Emerging is the one named wherever a mark is read, and counts the same', async () => {
  const own = ['Not Yet', 'Emerging', 'Developing', 'Proficient', 'Extending', 'Beyond'];
  const kept = [
    [1, -1],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [4, 1],
  ];
  const app = await openDoor(mine);
  const [grades, marks, marking, pieces, report, returns, revisions, sheets] = await Promise.all(
    ['grades', 'marks', 'marking', 'pieceFeedback', 'reportFeedback', 'returns', 'revisions', 'rubricSheets'].map(
      doorFile,
    ),
  );
  app.changes.add(mine.id, [
    ...fields('class', mine.id, { studentPage: true, sendWork: true }),
    ...fields('assessment', mine.lab, { assigned: '2026-11-10' }),
  ]);
  const levels = own.map((name, at) => ({ k: at + 1, name, level: kept[at][0], sign: kept[at][1] }));
  app.rubrics.save(mine.id, { ...app.rubrics.read(mine.id, mine.rubric), levels });
  const { levels: shown, rows } = marking.readMarking(mine.id, mine.lab);
  const cellOf = studentId => ({ classId: mine.id, studentId, assessmentId: mine.lab });
  const giveRows = (student, names) =>
    rows.forEach(({ id }, at) => {
      const { level, plusMinus } = shown.find(({ name }) => name === names[at]);
      marking.giveRowLevel(cellOf(student), id, { level, plusMinus });
    });
  giveRows(mine.ada, ['Beyond', 'Not Yet']);
  giveRows(mine.ben, ['Extending', 'Emerging']);
  for (const student of [mine.ada, mine.ben]) returns.returnGrade(cellOf(student));
  await app.changes.send();
  assert.deepEqual(await stored(mine, mine.ada, 'level', { criterion: mine.method }), { level: 4, sign: 1 });

  const told = student => {
    const [{ rubric }] = report.readReportFeedback(mine.id, student, 1).pieces;
    const [sheet] = sheets.readSheets(mine.id, mine.lab, [student], 'preferred');
    return {
      page: pieces.readPieceFeedback(mine.id, student, mine.lab).rows.map(({ score }) => score),
      report: rubric.rows.map(row => rubric.levels[row.levels.findIndex(({ isChosen }) => isChosen)]),
      printed: sheet.rows.map(({ given }) => given),
      signs: Object.values(marks.readMark(cellOf(student)).levels).map(({ plusMinus }) => plusMinus),
    };
  };
  assert.deepEqual(told(mine.ada), {
    page: ['6 Beyond · Extending', '1 Not Yet · Emerging'],
    report: ['6 Beyond', '1 Not Yet'],
    printed: ['6 Beyond', '1 Not Yet'],
    signs: [1, -1],
  });
  assert.deepEqual(told(mine.ben).printed, ['5 Extending', '2 Emerging']);
  const [hers, his] = [mine.ada, mine.ben].map(student => grades.readCellShown(mine.id, student, mine.lab));
  assert.ok(hers.text);
  assert.deepEqual(hers, his);

  // Another try: what the first one was given is said beside the new one.
  assert.equal(
    await revisions.askForRevision(cellOf(mine.ada), { whatToFix: 'Label it.', reviseBy: '', rowId: null }),
    '',
  );
  await app.changes.send();
  await server.addHandin(mine, { id: randomUUID(), file: randomUUID(), student: mine.ada, version: 2 });
  await app.changes.send();
  const again = revisions.readRevision(mine.id, mine.ada, mine.lab);
  assert.deepEqual(
    again.rows.map(({ before, after }) => [before, after]),
    [
      ['Beyond', 'Beyond'],
      ['Not Yet', 'Not Yet'],
    ],
  );

  // With its own levels taken off, it is a plain Extending: there is no Extending +.
  app.rubrics.save(mine.id, { ...app.rubrics.read(mine.id, mine.rubric), levels: null });
  (await doorFile('changes')).noteChoice();
  assert.deepEqual(told(mine.ada).signs, [0, 0]);
  assert.deepEqual(told(mine.ada).printed, ['Extending', 'Emerging']);
});
