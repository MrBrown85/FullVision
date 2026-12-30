// A save: a class put away in a file, and a new class made of it. Every value is one given here, and is read back as another
// device finds it in the database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { classFile, editsFromFile } from '../../layer/backup.ts';
import { editsFromRows } from '../../layer/from-rows.ts';
import { doorFile, openDoor } from './door-app.mjs';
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

/* What a teacher deleted is still named by what was with it. A restored class has all the rest as the teacher saw it: the
   same grades, and nothing on what was deleted. */
const onLab = (part, put, about = {}) =>
  laptop.marks.give(mine.id, [{ student: mine.ada, work: mine.lab, part, put, ...about }]);
const level = number => ({ level: number, sign: 0 });

/** The class made again from the file a device downloads that has only just opened it. */
async function madeAgain() {
  laptop.things.set(mine.id, 'class', mine.id, { gradingStyle: 'both' });
  laptop.marks.give(mine.id, [
    { student: mine.ada, work: mine.quiz, part: 'score', put: { points: 8, outOf: null } },
    { student: mine.ada, work: mine.lab, part: 'comment', put: 'Neat table' },
  ]);
  await laptop.app.send();
  const file = JSON.parse(JSON.stringify(classFile((await workApp(mine)).app, mine.id)));
  const id = randomUUID();
  const isKnown = person => [mine.adaPerson, mine.benPerson].includes(person);
  const again = await make(id, editsFromFile(file, { classId: id, name: 'Again', newId: randomUUID, isKnown }));
  const { id: ada } = again.things.list(id, 'student').find(({ person }) => person === mine.adaPerson);
  const gradesOf = (device, student) => {
    const grades = device.grades();
    return [grades.overall(student), grades.course(student).percent];
  };
  assert.deepEqual(gradesOf(again, ada), gradesOf(laptop, mine.ada));
  assert.ok(gradesOf(again, ada)[1] > 0);
  const lab = named(again, id, 'assessment', 'Lab 1');
  const room = { ...mine, id };
  if (lab) assert.equal(await stored(room, ada, 'comment', { work: lab.id }), 'Neat table');
  return { again, id, room, ada, lab };
}

test('a class restored while the first is still there has its students’ names, on every device', async () => {
  const text = JSON.stringify(classFile(laptop.app, mine.id));
  const door = await openDoor(mine);
  const { restoreClass } = await doorFile('restore');
  const { classId } = await restoreClass(text, 'Science 8, Again');
  await door.changes.send();
  const names = ({ things }, id) =>
    things
      .list(id, 'student')
      .map(({ person }) => things.read(id, 'person', person)?.firstName)
      .sort();
  assert.deepEqual(names(door, classId), ['Ada', 'Ben']);
  assert.deepEqual(names(await workApp({ ...mine, id: classId }), classId), ['Ada', 'Ben']);
  // As in people.test.mjs: a name put right in one class is right in the other.
  door.changes.add(classId, [{ thing: 'person', id: mine.adaPerson, part: 'firstName', put: 'Adah' }]);
  await door.changes.send();
  assert.deepEqual(names(await workApp(mine), mine.id), ['Adah', 'Ben']);
});

test('a class whose module, category, course and folder were deleted is restored, with the work and competency that were in them', async () => {
  const [unit, category, course, folder] = [1, 2, 3, 4].map(() => randomUUID());
  laptop.things.make(mine.id, [
    { thing: 'unit', id: unit, fields: { name: 'Module 1' } },
    { thing: 'category', id: category, fields: { name: 'Tests', weight: 100 } },
    { thing: 'course', id: course, fields: { name: 'Science' } },
    { thing: 'folder', id: folder, fields: { name: 'Inquiry' } },
  ]);
  laptop.work.set(mine.id, mine.lab, { unit, category });
  laptop.things.set(mine.id, 'competency', mine.competency, { course, folder });
  onLab('level', level(3), { criterion: mine.method });
  for (const [thing, id] of Object.entries({ unit, category, course, folder }))
    laptop.things.remove(mine.id, thing, id);
  const { again, id, room, ada, lab } = await madeAgain();
  assert.deepEqual([lab.unit, lab.category], [null, null]);
  const [row] = again.rubrics.read(id, lab.rubric).rows;
  assert.deepEqual(await stored(room, ada, 'level', { work: lab.id, criterion: row.origin }), level(3));
  const [competency] = again.things.list(id, 'competency');
  assert.deepEqual([competency.name, competency.course, competency.folder], ['Planning', null, null]);
});

test('a class whose rubric was deleted is restored, with its work and no levels on the rows that are gone', async () => {
  onLab('level', level(3), { criterion: mine.method });
  onLab('tick', true, { checkbox: mine.box });
  laptop.rubrics.remove(mine.id, mine.rubric);
  const { again, id, lab } = await madeAgain();
  assert.equal(lab.rubric, null);
  assert.deepEqual([again.things.list(id, 'criterion'), again.things.list(id, 'checkbox')], [[], []]);
});

test('levels kept under the rows of a deleted rubric are still on the copy of it that is in use', async () => {
  const [copy, row] = [randomUUID(), randomUUID()];
  laptop.things.make(mine.id, [
    { thing: 'rubric', id: copy, fields: { name: 'Lab, Copy', style: 'standard' } },
    { thing: 'criterion', id: row, fields: { rubric: copy, name: 'Method', copyOf: mine.method } },
  ]);
  laptop.work.set(mine.id, mine.lab, { rubric: copy });
  onLab('level', level(4), { criterion: mine.method });
  laptop.rubrics.remove(mine.id, mine.rubric);
  const { again, id, room, ada, lab } = await madeAgain();
  const [kept] = again.rubrics.read(id, lab.rubric).rows;
  assert.deepEqual(await stored(room, ada, 'level', { work: lab.id, criterion: kept.origin }), level(4));
});

test('an observation about deleted work is restored with its words and its follow-up', async () => {
  const observation = randomUUID();
  laptop.things.make(mine.id, [
    { thing: 'observation', id: observation, fields: { student: mine.ada, words: 'Led the talk', work: mine.lab } },
    { thing: 'followup', id: randomUUID(), fields: { observation, words: 'Called home' } },
  ]);
  laptop.work.remove(mine.id, [mine.lab]);
  const { again, id, ada } = await madeAgain();
  const [noted] = again.things.list(id, 'observation');
  assert.deepEqual([noted.student, noted.words, noted.work], [ada, 'Led the talk', null]);
  assert.deepEqual(
    again.things.list(id, 'followup').map(each => [each.observation, each.words]),
    [[noted.id, 'Called home']],
  );
});

test('a class with a competency removed is restored, with the goals and levels on the others', async () => {
  const other = randomUUID();
  laptop.things.make(mine.id, [
    { thing: 'competency', id: other, fields: { name: 'Evaluating' } },
    {
      thing: 'observation',
      id: randomUUID(),
      fields: { student: mine.ada, words: 'Plans ahead', competency: mine.competency },
    },
  ]);
  laptop.work.set(mine.id, mine.lab, { rubric: null, competencies: [mine.competency, other] });
  onLab('level', level(4), { competency: mine.competency });
  onLab('level', level(2), { competency: other });
  for (const [competency, words] of [
    [mine.competency, 'Plan first'],
    [other, 'Weigh both sides'],
  ]) {
    laptop.progress.setGoal(mine.id, { student: mine.ada, competency }, words);
    laptop.progress.setLevel(mine.id, { student: mine.ada, competency }, { level: 3, reason: 'Her conference' });
  }
  laptop.things.remove(mine.id, 'competency', mine.competency);
  const { again, id, room, ada, lab } = await madeAgain();
  const [kept, ...more] = again.things.list(id, 'competency');
  assert.deepEqual([kept.name, more], ['Evaluating', []]);
  const { goal, level: set } = again.progress.read(id, { student: ada, competency: kept.id });
  assert.deepEqual([goal.words, set.level], ['Weigh both sides', 3]);
  assert.equal(again.things.list(id, 'progress').length, 1);
  assert.deepEqual(await stored(room, ada, 'level', { work: lab.id, competency: kept.id }), level(2));
  const [noted] = again.things.list(id, 'observation');
  assert.deepEqual([noted.words, noted.competency], ['Plans ahead', null]);
});

test('a level for the whole of a piece that counted for nothing does not start to when the competency beside it is gone', async () => {
  laptop.work.set(mine.id, mine.lab, { rubric: null, competencies: [] });
  onLab('level', level(1));
  laptop.work.set(mine.id, mine.lab, { competencies: [mine.competency] });
  onLab('level', level(4), { competency: mine.competency });
  laptop.things.remove(mine.id, 'competency', mine.competency);
  const { again, ada, lab } = await madeAgain();
  assert.deepEqual(
    again.entries(ada, lab.id).map(({ score }) => score),
    [],
  );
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

/* The one made later counts later (docs/DECISIONS.md, "Student page build rulings", 3). These are all of one day, so only
   when each was made tells their order. */
const ONE_DAY = [4, 1, 3, 4, 1, 2, 4, 2, 1, 3];
const later = async (device, method) => {
  device.things.set(device.of, 'class', device.of, { method });
  const [student] = device.things.list(device.of, 'student').filter(({ person }) => person === mine.adaPerson);
  return device.grades().overall(student.id);
};
async function addOneDay() {
  for (const [at, number] of ONE_DAY.entries()) {
    const { id: work } = laptop.work.make(mine.id, {
      ...{ title: `Check ${at + 1}`, scoring: 'levels', assigned: '2026-11-01', competencies: [mine.competency] },
    });
    onAda(work, 'level', level(number), { competency: mine.competency });
    await laptop.app.send();
    await setTimeout(5); // nobody makes two in one millisecond
  }
}
const onAda = (work, part, put, about = {}) =>
  laptop.marks.give(mine.id, [{ student: mine.ada, work, part, put, ...about }]);

/** The class a file makes, as a device of its owner's opens it. */
async function restored(file) {
  const id = randomUUID();
  const isKnown = person => [mine.adaPerson, mine.benPerson].includes(person);
  const about = { classId: id, name: 'Again', newId: randomUUID, isKnown };
  return Object.assign(await make(id, editsFromFile(JSON.parse(JSON.stringify(file)), about)), { of: id });
}
/** As the app saved one before December 30 2026: with nothing of when each was made. */
const fromBefore = file => ({ ...file, things: file.things.map(({ madeAt: _, ...thing }) => thing) });

test('work of one day counts in the order it was made in a restored class, and in a class restored from that one', async () => {
  await addOneDay();
  laptop.of = mine.id;
  const file = classFile((await workApp(mine)).app, mine.id);
  const again = await restored(file);
  const third = await restored(classFile(again.app, again.of));
  // Its list is in the order it was made in, which nobody has changed.
  const old = await restored(fromBefore(file));
  assert.equal(await later(laptop, 'mostRecent'), ONE_DAY.at(-1));
  for (const method of ['mostRecent', 'decayingAvg'])
    for (const device of [again, third, old]) assert.equal(await later(device, method), await later(laptop, method));
});

test('a quiz with a question dropped for everyone is out of the same total in a restored class', async () => {
  const question = (prompt, forEveryone) => ({
    ...{ id: randomUUID(), kind: 'short', prompt, points: 5, isMultiple: false, competency: null, passage: null },
    ...{ choices: null, body: null, answer: null, forEveryone },
  });
  const quiz = {
    ...{ shufflesQuestions: false, shufflesChoices: false, tries: 1, counts: 'best', shows: 'grade', showsTotal: true },
    ...{ afterDue: 'keep', openUntil: null, corrections: 'nothing' },
  };
  laptop.things.set(mine.id, 'class', mine.id, { gradingStyle: 'both' });
  const { id: work } = laptop.work.make(
    mine.id,
    { title: 'Map Quiz', scoring: 'points', assigned: '2026-10-01', outOf: 10, quiz },
    { questions: [question('Name the river', null), question('Name the sea', 'dropped')], passages: [] },
  );
  onAda(work, 'score', { points: 4, outOf: null });
  await laptop.app.send();
  const again = await restored(classFile((await workApp(mine)).app, mine.id));
  const [ada] = again.things.list(again.of, 'student').filter(({ person }) => person === mine.adaPerson);
  // 4 of the 5 points left. Of all 10 it would be 40%.
  assert.equal(again.grades().course(ada.id).percent, 80);
  assert.equal(laptop.grades().course(mine.ada).percent, 80);
});

test('a group students made with a code is one in the restored class, and its grade is each member’s', async () => {
  laptop.work.set(mine.id, mine.lab, { selfGroups: 'yes' });
  await laptop.app.send();
  await server.addTeam(mine, { id: randomUUID(), work: mine.lab, code: 'WQRT', members: [mine.ben, mine.ada] });
  await laptop.app.send();
  onAda(mine.lab, 'level', level(3), { criterion: mine.method });
  await laptop.app.send();
  const again = await restored(classFile((await workApp(mine)).app, mine.id));
  const [ada, ben] = [mine.adaPerson, mine.benPerson].map(
    person => again.things.list(again.of, 'student').find(each => each.person === person).id,
  );
  const lab = named(again, again.of, 'assessment', 'Lab 1');
  const { method, results } = Object.fromEntries(
    again.rubrics.read(again.of, lab.rubric).rows.map(row => [row.name.toLowerCase(), row.origin]),
  );
  const groups = again.teams
    .on(again.of, lab.id)
    .map(({ members, ...of }) => ({ ...of, members: [...members].sort() }));
  assert.deepEqual(groups, [{ isTogether: true, members: [ada, ben].sort() }]);
  again.marks.give(again.of, [{ student: ada, work: lab.id, part: 'level', criterion: results, put: level(4) }]);
  await again.app.send();
  const room = { ...mine, id: again.of };
  assert.deepEqual(await stored(room, ben, 'level', { work: lab.id, criterion: method }), level(3));
  assert.deepEqual(await stored(room, ben, 'level', { work: lab.id, criterion: results }), level(4));
});

/** A class made of the old app's file as Restore Class from Backup makes it. */
async function restoredOld(file) {
  const { changes } = await openDoor(mine);
  const { restoreClass } = await doorFile('restore');
  const { classId: id } = await restoreClass(JSON.stringify(file), 'Again');
  await changes.send();
  const device = await workApp({ ...mine, id });
  assert.ok(device.things.read(id, 'class', id), 'the server refused it');
  const placeOf = first => {
    const { id: person } = named(device, id, 'person', first);
    return device.things.list(id, 'student').find(each => each.person === person).id;
  };
  return { device, id, ada: placeOf('Ada'), ben: placeOf('Ben') };
}

test('a file today’s app made keeps the order of work of one day, and a quiz’s total without its dropped question', async () => {
  // When each was made, which is neither their order in the file nor their order by id.
  const made = [3, 9, 1, 7, 5, 2, 8, 4, 10, 6];
  const work = made.map((minute, at) => ({
    ...{ id: uuid(50 + at), title: `Check ${minute}`, date: '2026-11-01', scoreMode: 'proficiency', tagIds: [TAG] },
    created_at: `2026-11-02T18:${String(minute).padStart(2, '0')}:00.123456+00:00`,
  }));
  const levels = work.map(({ id }, at) => ({ assessmentId: id, tagId: TAG, score: (made[at] % 4) + 1 }));
  const quiz = { ...{ id: QUIZ, title: 'Map Quiz', date: '2026-10-06', scoreMode: 'points' }, maxPoints: 10 };
  const file = {
    ...structuredClone(TODAYS),
    assessments: [...work, { ...quiz, quizDroppedPoints: 5 }],
    scores: { [ADA]: [...levels, { assessmentId: QUIZ, tagId: 'overall', score: 4 }] },
    config: { calcMethod: 'mostRecent' },
  };
  const { device, id, ada } = await restoredOld(file);
  // The one made at ten past: 10 % 4 + 1.
  assert.equal(device.grades().overall(ada), 3);
  // 4 of the 5 points left.
  assert.equal(named(device, id, 'assessment', 'Map Quiz').outOf, 5);
  const quizzed = device.grades().of.work.filter(({ outOf }) => outOf === 5);
  assert.equal(device.grades().percentOf(ada, quizzed), 80);
});

test('each student’s report comes back from a file today’s app made with all that was on it', async () => {
  const approvedAt = '2026-11-20T18:00:00Z';
  const full = {
    ...{ narrative: 'Ada plans with care.', approvedAt, reportingBasis: 'ie', ieDeadline: '2027-01-15' },
    habits: { completes: 4, ready: 3, others: 2, part: 1, feedback: 5, devices: 4 },
    ...{ absences: 7, lates: 0, mentionAssessments: [LAB], mentionObs: [uuid(40)] },
    draftMeta: { v: 1, sentences: [] },
  };
  const file = {
    ...structuredClone(TODAYS),
    termRatings: {
      [ADA]: { 'term-1': full, 'term-2': { absences: 9 } },
      // Colin, December 15 2026: an IE is saved with no date, and needs one to be approved.
      [BEN]: {
        'term-1': { reportingBasis: 'ie', narrative: 'Ben is catching up.', mentionObs: [uuid(40)], lates: 12 },
      },
    },
  };
  const { device, id, ada, ben } = await restoredOld(file);
  const reportOf = (student, report) =>
    device.things.list(id, 'report').find(each => each.student === student && each.report === report);
  const noteOn = student => device.things.list(id, 'observation').find(each => each.student === student).id;
  const { id: _id, ...first } = reportOf(ada, 1);
  assert.deepEqual(first, {
    ...{ student: ada, report: 1, words: full.narrative, approved: { at: approvedAt, words: full.narrative } },
    ...{ record: full.draftMeta, basis: 'ie', deadline: '2027-01-15', ...full.habits, absences: 7, lates: 0 },
    ...{ piece: named(device, id, 'assessment', 'Essay 1').id, quotes: [noteOn(ada)] },
  });
  assert.equal(reportOf(ada, 2).absences, 9);
  const { basis, deadline, words, lates, quotes } = reportOf(ben, 1);
  assert.deepEqual([basis, deadline, words, lates, quotes], ['ie', null, 'Ben is catching up.', 12, [noteOn(ben)]]);
});
