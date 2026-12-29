// A save: a class put away in a file, and a new class made of it. Every value is one given here, and is read back as another
// device finds it in the database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { classFile, editsFromFile } from '../../layer/backup.ts';
import { editsFromRows } from '../../layer/from-rows.ts';
import { server } from './server.mjs';
import { addClass, addTeacher, stored, storedThing } from './world.mjs';
import { workApp } from './work-app.mjs';

globalThis.window = globalThis; // shared/backup-restore.ts is a page's own
const { FVBackupRestore } = await import('../../shared/backup-restore.ts');

let stop = () => {};
let mine, laptop;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  laptop = await workApp(mine);
});

/** The new class these edits make, open on a device of its owner's. */
async function make(id, edits) {
  await laptop.app.open(id);
  const change = laptop.app.add(id, edits);
  await laptop.app.send();
  assert.equal(laptop.app.isWaiting(id, change), false);
  assert.ok(laptop.things.read(id, 'class', id), 'the server refused it');
  return workApp({ ...mine, id });
}
const named = (device, id, thing, name) =>
  device.things.list(id, thing).find(each => [each.name, each.title, each.firstName].includes(name));

test('a class restored from its file has every grade, comment and tick, and the first class keeps its own', async () => {
  const cell = { student: mine.ada, work: mine.lab };
  laptop.marks.give(mine.id, [
    { ...cell, part: 'level', criterion: mine.method, put: { level: 3, sign: 1 } },
    { ...cell, part: 'line', criterion: mine.method, put: 'Measure twice' },
    { ...cell, part: 'tick', checkbox: mine.box, put: true },
    { ...cell, part: 'comment', put: 'Neat table' },
  ]);
  const place = { student: mine.ada, competency: mine.competency };
  laptop.progress.setLevel(mine.id, place, { level: 4, reason: 'Her conference' });
  await laptop.app.send();

  // As it comes back from the teacher's own disk.
  const file = JSON.parse(JSON.stringify(classFile(laptop.app, mine.id)));
  const id = randomUUID();
  const about = {
    classId: id,
    name: 'Science 8, Again',
    newId: randomUUID,
    isKnown: person => person === mine.adaPerson,
  };
  const again = await make(id, editsFromFile(file, about));

  const [ada] = again.things.list(id, 'student').filter(each => each.person === mine.adaPerson);
  const lab = again.work.list(id).find(({ rubric }) => rubric);
  const [row] = again.rubrics.read(id, lab.rubric).rows;
  assert.ok(![ada.id, lab.id, row.id].some(each => [mine.ada, mine.lab, mine.method].includes(each)));
  const room = { ...mine, id };
  const at = { work: lab.id };
  assert.deepEqual(await stored(room, ada.id, 'level', { ...at, criterion: row.origin }), { level: 3, sign: 1 });
  assert.equal(await stored(room, ada.id, 'line', { ...at, criterion: row.origin }), 'Measure twice');
  assert.equal(await stored(room, ada.id, 'tick', { ...at, checkbox: row.boxes[0].origin }), true);
  assert.equal(await stored(room, ada.id, 'comment', at), 'Neat table');
  const [competency] = again.things.list(id, 'competency');
  assert.equal(again.progress.read(id, { student: ada.id, competency: competency.id }).level.level, 4);
  // What is given in one now is not given in the other.
  again.marks.give(id, [{ student: ada.id, work: lab.id, part: 'comment', put: 'Only here' }]);
  await again.app.send();
  assert.equal(await stored(mine, mine.ada, 'comment', { work: mine.lab }), 'Neat table');
  assert.equal((await storedThing(room, 'class')).name, 'Science 8, Again');
});

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ADA, BEN, LAB, QUIZ, ROW, BOX, TAG] = [1, 2, 3, 4, 5, 6, 7].map(uuid);

/** A file as today's app saves one (data-api/backup.ts), with one of each kind of mark. */
const TODAYS = {
  course: uuid(100),
  courseInfo: { name: 'Humanities 9', gradingSystem: 'both', timezone: 'America/Vancouver' },
  students: [
    { id: ADA, personId: uuid(11), firstName: 'Ada', lastName: 'Birch', studentNumber: '9000001' },
    { id: BEN, personId: uuid(12), firstName: 'Ben', lastName: 'Cedar' },
  ],
  learningMap: {
    subjects: [{ id: uuid(20), name: 'Humanities' }],
    sections: [{ id: uuid(21), subject: uuid(20), name: 'Planning', tags: [{ id: TAG, label: 'Plan an essay' }] }],
  },
  rubrics: [
    {
      id: uuid(30),
      name: 'Essay',
      criteria: [{ id: ROW, name: 'Voice', tagIds: [TAG], checks: [{ id: BOX, level: 3, label: 'Own words' }] }],
    },
  ],
  assessments: [
    { id: LAB, title: 'Essay 1', date: '2026-10-05', scoreMode: 'proficiency', rubricId: uuid(30), tagIds: [TAG] },
    { id: QUIZ, title: 'Map Quiz', date: '2026-10-06', scoreMode: 'points', maxPoints: 20 },
  ],
  scores: {
    [ADA]: [
      { assessmentId: LAB, tagId: ROW, score: 3, mod: -1, critNote: 'More of you', note: 'Good start' },
      { assessmentId: QUIZ, tagId: 'overall', score: 17.5 },
    ],
  },
  statuses: { [`${BEN}:${QUIZ}`]: 'NS' },
  rubricChecks: { [`${ADA}:${LAB}`]: [BOX] },
  goals: { [ADA]: { [uuid(21)]: 'Write daily' } },
  observations: {
    // Half past nine in the evening on October 2, where the class is.
    [ADA]: [{ id: uuid(40), text: 'Led the talk', sentiment: 'strength', created: '2026-10-03T04:30:00Z' }],
    [BEN]: [{ id: uuid(40), text: 'Led the talk', sentiment: 'strength', created: '2026-10-03T04:30:00Z' }],
  },
  termRatings: { [ADA]: { 'term-1': { narrative: 'Ada plans with care.', habits: { completes: 4 } } } },
};

test('a file today’s app made is read whole', async () => {
  const { cid: id, payload } = FVBackupRestore.planRestore(structuredClone(TODAYS), {
    name: 'Humanities 9 (Restored)',
  });
  const about = {
    ...{ classId: id, newId: randomUUID, personOf: () => null, now: '2026-12-01T20:00:00Z' },
    dayOf: at => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Vancouver' }).format(new Date(at)),
  };
  const device = await make(
    id,
    editsFromRows(payload, about, words => words),
  );

  const room = { ...mine, id };
  const [ada, ben] = ['Ada', 'Ben'].map(first => {
    const { id: person } = named(device, id, 'person', first);
    return device.things.list(id, 'student').find(each => each.person === person).id;
  });
  const [essay, quiz] = ['Essay 1', 'Map Quiz'].map(title => named(device, id, 'assessment', title));
  const [row] = device.rubrics.read(id, essay.rubric).rows;
  const on = { work: essay.id, criterion: row.origin };
  assert.deepEqual(await stored(room, ada, 'level', on), { level: 3, sign: -1 });
  assert.equal(await stored(room, ada, 'line', on), 'More of you');
  assert.equal(await stored(room, ada, 'comment', { work: essay.id }), 'Good start');
  assert.equal(await stored(room, ada, 'tick', { work: essay.id, checkbox: row.boxes[0].origin }), true);
  assert.equal((await stored(room, ada, 'score', { work: quiz.id })).points, 17.5);
  assert.equal(await stored(room, ben, 'status', { work: quiz.id }), 'missing');
  assert.equal(quiz.outOf, 20);
  const [competency] = device.things.list(id, 'competency');
  assert.equal(device.progress.read(id, { student: ada, competency: competency.id }).goal.words, 'Write daily');
  const noted = device.things.list(id, 'observation');
  assert.deepEqual(noted.map(each => each.student).sort(), [ada, ben].sort());
  assert.deepEqual([...new Set(noted.map(({ day }) => day))], ['2026-10-02']);
  const [report] = device.things.list(id, 'report');
  assert.deepEqual(
    [report.student, report.report, report.words, report.completes],
    [ada, 1, 'Ada plans with care.', 4],
  );
});

test('a file today’s app made with a student who has only a last name, or no name, makes the class', async () => {
  const [last, called, none] = [randomUUID(), randomUUID(), randomUUID()];
  const file = {
    ...structuredClone(TODAYS),
    students: [
      { id: ADA, personId: last, firstName: '', lastName: 'Okonkwo', studentNumber: '72' },
      { id: BEN, personId: called, firstName: ' ', lastName: 'Adeyemi', preferred: 'Tobi' },
      { id: uuid(8), personId: none, firstName: '', lastName: '', studentNumber: '73' },
    ],
  };
  const { cid: id, payload } = FVBackupRestore.planRestore(file, { name: 'Again' });
  const about = { classId: id, newId: randomUUID, personOf: () => null, now: '2026-12-01T20:00:00Z' };
  const edits = editsFromRows(payload, { ...about, dayOf: at => at.slice(0, 10) }, words => words);
  const device = await make(id, edits);
  const people = new Map(device.things.list(id, 'person').map(each => [each.id, each]));
  const said = device.things.list(id, 'student').map(({ person }) => {
    const { firstName, lastName, preferred } = people.get(person);
    return [firstName, lastName, preferred];
  });
  assert.deepEqual(said, [
    ['Okonkwo', '', ''],
    ['Tobi', 'Adeyemi', 'Tobi'],
    ['—', '', ''],
  ]);
  const [okonkwo] = device.things.list(id, 'student');
  const quiz = named(device, id, 'assessment', 'Map Quiz');
  assert.equal((await stored({ ...mine, id }, okonkwo.id, 'score', { work: quiz.id })).points, 17.5);
});
