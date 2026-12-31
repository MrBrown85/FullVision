// A grade, and who can see what: on the real server a student's phone comes to the grades their teacher's device does, in the
// classes where the two used to differ, and is told nothing of what was not given back. Preview as a Student is the same.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { givenOn } from '../../layer/grades/cell.ts';
import { gradesOf } from '../../layer/grades/for-class.ts';
import { overallForStudents } from '../../layer/grades/overall.ts';
import { openHandouts } from '../../layer/handouts.ts';
import { feedbackReply } from '../../layer/student-page/feedback.ts';
import { pageReply } from '../../layer/student-page/page.ts';
import { gradesOnPage } from '../../layer/student-page/student-grades.ts';
import { workReply } from '../../layer/student-page/work.ts';
import { openStudents } from '../../layer/students.ts';
import { packedMath } from '../../tests/helpers/student-math.js';
import { ask, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { openPage } from './student-app.mjs';
import { addClass, addTeacher, change, deviceFor, fields } from './world.mjs';
import { handIn, workApp } from './work-app.mjs';

let stop = () => {};
before(() => void (stop = makeDatabase()));
after(() => stop());

const BORN = { birthday: '2011-02-03' };
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Etc/GMT+7' }).format(new Date());

/** The class on a device opened now, as a teacher's would be the next morning. */
async function deviceOn(mine) {
  const device = await workApp(mine);
  const { app, things, files } = device;
  return {
    ...device,
    changes: app,
    today,
    students: openStudents({ changes: app, things, newId: randomUUID }),
    handouts: openHandouts({ changes: app, things, files, newId: randomUUID }),
  };
}

async function open(settings = {}) {
  const mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  const laptop = deviceFor(mine.owner, mine);
  const press = (...edits) => laptop.send(edits.map(each => change(each)));
  const own = { studentPage: true, returns: 'on_return', showOverall: true, gradingStyle: 'both', roundPercent: false };
  await press(
    fields('class', mine.id, { ...own, ...settings }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    fields('person', mine.benPerson, { born: BORN.birthday }),
  );
  /** New work, assigned, with what else it is told. */
  const add = async (title, more = {}) => {
    const id = randomUUID();
    const usual = { here: true, title, scoring: 'levels', assigned: '2026-11-20' };
    await press(fields('assessment', id, { ...usual, ...more }));
    return id;
  };
  const mark = (work, ...parts) => press(parts.map(each => ({ student: mine.ada, work, ...each })));
  const giveBack = (...all) => press(...all.map(work => [{ student: mine.ada, work, part: 'return', put: true }]));
  const phone = await openPage(mine, mine.ada, BORN);
  /** What the phone is sent, seen to be what Preview as a Student is. */
  const read = async () => {
    const { status: _, expires_at: __, classes: ___, ...page } = await phone('page');
    const told = page.learning && { learning: { ...page.learning } };
    delete told?.learning.next_steps;
    const preview = pageReply(await deviceOn(mine), { classId: mine.id, student: mine.ada });
    assert.deepEqual(preview, { ...page, ...told });
    return page;
  };
  return { mine, press, add, mark, giveBack, read, phone };
}
/** The two facts as the database itself writes them, before the page's server takes anything out. */
async function factsWritten(student, work) {
  const said =
    await ask(`select fv.page_work('${student}', a, c) from fv.assessment a join fv.class c on c.id = a.class_id
                           where a.id = '${work}'`);
  const wrote = JSON.parse(said);
  return Object.fromEntries(FACTS.flatMap(name => (name in wrote ? [[name, wrote[name]]] : [])));
}
const on = (level, about = {}) => ({ part: 'level', ...about, put: { level, sign: 0 } });
const piece = (page, id) => page.assessments.find(each => each.id === id);
const FACTS = ['first_graded_on', 'missing_out_of'];
const factsOn = (page, id) => FACTS.filter(name => name in piece(page, id));

/* Worked by hand. Inquiry is a 1 first graded twelve weeks ago on work with no date, then a 3 on work of November 20: Most
   Recent is 3. Lab is 4, on work whose rubric has no rows. The two courses average 3.5, Extending; the competency in no
   course and the one whose course was deleted, both at 1, are left out, as Each Course Counts Equally is on. The % has
   1 + 3 + 4 + 1 + 1 + 3 of 24, and 0 of their own 10 for the Missing one: 13 of 34, 38.2%. */
test('a student has the grade their teacher does, whatever the class has that the page had no word of', async () => {
  const { mine, press, add, mark, giveBack, read } = await open({ coursesEqual: true, method: 'mostRecent' });
  const [science, art, gone, inquiry, lab, loose, left, bare] = Array.from({ length: 8 }, () => randomUUID());
  await press(
    [science, art, gone].flatMap((id, at) => fields('course', id, { here: true, name: `Course ${at}` })),
    [
      ...fields('competency', inquiry, { here: true, name: 'Inquiry', course: science }),
      ...fields('competency', lab, { here: true, name: 'Lab', course: art }),
      ...fields('competency', loose, { here: true, name: 'Loose' }),
      ...fields('competency', left, { here: true, name: 'Left', course: gone }),
      ...fields('rubric', bare, { here: true, name: 'Bare' }),
    ],
  );
  const undated = await add('Undated', { competencies: [inquiry] });
  await ask(`update fv.assessment set assigned = null where id = '${undated}'`);
  const later = await add('Later', { competencies: [inquiry] });
  const onBare = await add('On a bare rubric', { competencies: [lab] });
  const [onLoose, onLeft] = [
    await add('Loose', { competencies: [loose] }),
    await add('Left', { competencies: [left] }),
  ];
  const missed = await add('Missed', { scoring: 'points', outOf: 20 });
  const talk = await add('Talk', { competencies: [inquiry] });
  await mark(undated, on(1, { competency: inquiry }));
  await mark(later, on(3, { competency: inquiry }));
  await mark(onBare, on(4, { competency: lab }));
  await mark(onLoose, on(1, { competency: loose }));
  await mark(onLeft, on(1, { competency: left }));
  await mark(missed, { part: 'score', put: { points: 7, outOf: 10 } });
  await mark(talk, { part: 'line', competency: inquiry, put: 'Good start.' });
  await press(fields('assessment', talk, { competencies: [] }), fields('assessment', onBare, { rubric: bare }));
  await mark(talk, on(3));
  const all = [undated, later, onBare, onLoose, onLeft, missed, talk];
  await giveBack(...all);
  await mark(missed, { part: 'status', put: 'missing' });
  await press(fields('course', gone, { here: false }));
  await ask(`update fv.mark_line set made_at = now() - interval '12 weeks' where assessment_id = '${undated}'`);

  const page = await read();
  const students = gradesOnPage(page);
  const teachers = gradesOf(await deviceOn(mine), mine.id);
  const overall = overallForStudents(teachers, mine.ada);
  assert.match(overall.text, /^Extending · .* 38\.2%$/);
  assert.equal(students.learning.overall.text, overall.text);
  const levels = Object.fromEntries(students.learning.competencies.map(({ id, value }) => [id, value]));
  for (const [id, level] of Object.entries({ [inquiry]: 3, [lab]: 4, [loose]: 1, [left]: 1 }))
    assert.deepEqual([levels[id], teachers.competency(mine.ada, id)], [level, level]);
  for (const id of all.filter(each => each !== missed)) {
    const cell = givenOn(
      teachers,
      mine.ada,
      teachers.of.work.find(each => each.id === id),
    );
    assert.deepEqual([students.result(id).kind, students.result(id).level], ['level', cell.level], id);
  }
  // Missing is Missing: the score under it isn't sent, only what the work is out of for them.
  assert.equal(students.result(missed).kind, 'none');
  assert.deepEqual([piece(page, missed).grade, piece(page, missed).missing_out_of], [null, 10]);
});

test('a grade not returned says nothing of itself, not even that there is one', async () => {
  const { mine, press, add, mark, giveBack, read } = await open();
  const work = await add('Undated', { competencies: [mine.competency] });
  const quiz = await add('Points', { scoring: 'points', outOf: 20 });
  await ask(`update fv.assessment set assigned = null where id = '${work}'`);
  const none = async when => {
    const page = await read();
    assert.deepEqual([factsOn(page, work), factsOn(page, quiz)], [[], []], when);
    assert.deepEqual([piece(page, work).grade?.value ?? null, piece(page, quiz).grade], [null, null], when);
    return page;
  };
  await mark(work, on(3, { competency: mine.competency }));
  await mark(quiz, { part: 'score', put: { points: 7, outOf: 10 } }, { part: 'status', put: 'missing' });
  await none('a Draft, and a score under Missing never given');
  await giveBack(work, quiz);
  const back = await read();
  assert.deepEqual([factsOn(back, work), factsOn(back, quiz)], [['first_graded_on'], ['missing_out_of']]);
  assert.equal(piece(back, work).first_graded_on, today());
  assert.deepEqual(await factsWritten(mine.ada, work), { first_graded_on: today() });
  assert.deepEqual(await factsWritten(mine.ada, quiz), { missing_out_of: 10 });
  // Marked Missing since, the work's grade is hidden, and so is its day.
  await mark(work, { part: 'status', put: 'missing' });
  assert.deepEqual(await factsWritten(mine.ada, work), {});
  await mark(work, { part: 'status', put: null });
  // Without My Learning nothing is worked out from them, so neither is sent.
  await press(fields('class', mine.id, { showOverall: false }));
  const off = await read();
  assert.deepEqual([factsOn(off, work), factsOn(off, quiz), off.learning], [[], [], undefined]);
  assert.deepEqual([await factsWritten(mine.ada, work), await factsWritten(mine.ada, quiz)], [{}, {}]);
  await press(fields('class', mine.id, { showOverall: true }));
  // Another student's grade is not on Ben's page, nor does hers being back tell him of his own Draft.
  await press(
    [{ student: mine.ben, work, part: 'level', competency: mine.competency, put: { level: 2, sign: 0 } }],
    [{ student: mine.ben, work: quiz, part: 'status', put: 'missing' }],
  );
  assert.deepEqual([await factsWritten(mine.ben, work), await factsWritten(mine.ben, quiz)], [{}, {}]);
  const ben = await (await openPage(mine, mine.ben, BORN))('page');
  assert.deepEqual([factsOn(ben, work), factsOn(ben, quiz)], [[], []]);
  await press(...[work, quiz].map(each => [{ student: mine.ada, work: each, part: 'return', put: false }]));
  await none('taken back');
  // A comment given back, and a level typed since: the level is a Draft, and so is the day it was given.
  const talk = await add('Talk', { competencies: [mine.competency] });
  await ask(`update fv.assessment set assigned = null where id = '${talk}'`);
  await mark(talk, { part: 'comment', put: 'Come and see me.' });
  await giveBack(talk);
  await mark(talk, on(1, { competency: mine.competency }));
  const page = await read();
  assert.deepEqual([piece(page, talk).grade.comment, factsOn(page, talk)], ['Come and see me.', []]);
});

test('a level for the whole work shows beside a comment left from before, and stays hidden wherever it was', async () => {
  const { mine, press, add, mark, giveBack, read } = await open();
  const { competency } = mine;
  const other = randomUUID();
  await press(fields('competency', other, { here: true, name: 'Other' }));
  const line = { part: 'line', competency, put: 'Good start.' };
  const wholeOn = async work => piece(await read(), work).grade?.value ?? null;
  const work = await add('Talk', { competencies: [competency] });
  await mark(work, line);
  await press(fields('assessment', work, { competencies: [] }));
  await mark(work, on(3));
  assert.equal(await wholeOn(work), null, 'not returned');
  await giveBack(work);
  const { grade } = piece(await read(), work);
  assert.deepEqual([grade.value, grade.tags], [3, {}]);
  assert.ok(!JSON.stringify(grade).includes('Good start.'));
  // A change since is a Draft.
  await mark(work, on(1));
  assert.equal(await wholeOn(work), 3);
  await mark(work, { part: 'status', put: 'missing' });
  assert.equal(await wholeOn(work), null, 'Missing');
  await mark(work, { part: 'status', put: null });
  // Beside a comment on what it is about now, the teacher's screens don't count it.
  await press(fields('assessment', work, { competencies: [competency] }));
  assert.equal(await wholeOn(work), null, 'about it again');
  // About another one, they count no grade for the whole of it either: the page must not call it graded.
  await press(fields('assessment', work, { competencies: [other] }));
  assert.equal(await wholeOn(work), null, 'about another');
  const teacher = gradesOf(await deviceOn(mine), mine.id);
  assert.equal(
    givenOn(
      teacher,
      mine.ada,
      teacher.of.work.find(({ id }) => id === work),
    ).kind,
    'none',
  );
  await press(fields('competency', other, { here: false }));
  assert.equal(await wholeOn(work), 3, 'about none the class still has');
  await press(fields('competency', other, { here: true }));
  await press([{ student: mine.ada, work, part: 'return', put: false }]);
  assert.equal(await wholeOn(work), null, 'taken back');
  // A level left on a competency from before still hides it, as the teacher's screens have no grade for it either.
  const both = await add('Both', { competencies: [competency] });
  await mark(both, on(2, { competency }));
  await press(fields('assessment', both, { competencies: [] }));
  await mark(both, on(4));
  await giveBack(both);
  assert.equal(await wholeOn(both), null);
  const teachers = gradesOf(await deviceOn(mine), mine.id);
  assert.equal(
    givenOn(
      teachers,
      mine.ada,
      teachers.of.work.find(({ id }) => id === both),
    ).kind,
    'none',
  );
});

/** A piece as the student's page draws it, from what it is sent. */
async function drawn(id, page, work, feedback) {
  const { StudentData, StudentView } = await packedMath();
  const mine = StudentData.fromServer(page);
  StudentData.use(mine);
  const view = StudentView.fromPage(page, mine, work, feedback, null);
  return JSON.parse(JSON.stringify(view.work.find(each => each.id === id)));
}

test('with no comment, a level for the whole work left out still leaves the Mark Up, the reflection and the revision', async () => {
  const { mine, press, add, mark, read, phone } = await open({ reflect: true, sendWork: true });
  const { competency } = mine;
  const work = await add('Talk', { takes: ['photos'], showsMarkup: true });
  const device = await deviceOn(mine);
  const note = async (sent, text) => {
    device.markups.save(mine.id, sent, [{ id: randomUUID(), put: { type: 'note', x: 0.5, y: 0.5, text } }]);
    await device.app.send();
  };
  /** A level for the whole work, returned, from the same device as the revision is asked for on. */
  const graded = async level => {
    device.app.give({ student: mine.ada, work, ...on(level) });
    device.returns.give(mine.id, work, [mine.ada]);
    await device.app.send();
  };
  await note(await handIn(device, mine, { student: mine.ada, work }), 'Which one?');
  await graded(2);
  const reflection = { makes_sense: 'yes', plan: 'Label each part.' };
  assert.equal((await phone('reflect', { assessment_id: work, reflection })).ok, true);
  await device.app.send();
  device.returns.revise(mine.id, { student: mine.ada, work }, { whatToFix: 'Labels', reviseBy: null, criteria: [] });
  await device.app.send();
  await note(await handIn(device, mine, { student: mine.ada, work, version: 2 }), 'Better.');
  await graded(3);
  const look = async () => {
    const [page, sent, feedback] = [await read(), await phone('work'), await phone('feedback')];
    const [parts, whose] = [await deviceOn(mine), { classId: mine.id, student: mine.ada }];
    const theirs = await drawn(work, page, sent, feedback);
    const preview = await drawn(work, pageReply(parts, whose), workReply(parts, whose), feedbackReply(parts, whose));
    // What the student said of it is not told to a teacher's preview.
    const has = ({ kind, feedbackOnly, result, marks, revision }) => [
      ...[kind, feedbackOnly, result.kind, marks && marks.notes],
      revision && revision.state,
    ];
    assert.deepEqual(has(preview), has(theirs));
    return { grade: piece(page, work).grade, has: has(theirs), plan: theirs.reflection?.plan ?? null };
  };
  const before = await look();
  assert.deepEqual([before.grade.value, before.has[0], before.has[2]], [3, 'back', 'level']);
  assert.ok(before.has[3] > 0 && before.has[4] === 'returned');
  assert.equal(before.plan, reflection.plan);

  // Made about a competency: no level is told, and all the rest stays.
  await press(fields('assessment', work, { competencies: [competency] }));
  const after = await look();
  assert.deepEqual(after.grade, { v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] });
  assert.deepEqual(after.has, [after.has[0], true, 'none', before.has[3], 'returned']);
  assert.notEqual(after.has[0], 'back');
  assert.equal(after.plan, reflection.plan);

  // Missing hides it, as it did, and so does Take Back.
  await mark(work, { part: 'status', put: 'missing' });
  assert.equal((await look()).grade, null);
  await mark(work, { part: 'status', put: null });
  await press([{ student: mine.ada, work, part: 'return', put: false }]);
  const taken = await look();
  assert.deepEqual([taken.grade, taken.has[3], taken.plan], [null, null, null]);

  // Work with nothing given, and work whose level is a Draft, are sent no grade at all.
  const [never, draft] = [await add('Never', { competencies: [competency] }), await add('Draft')];
  await mark(draft, on(4));
  await press(fields('assessment', draft, { competencies: [competency] }));
  const page = await read();
  assert.deepEqual(
    [piece(page, never).grade, piece(page, draft).grade, piece(page, draft).previous],
    [null, null, null],
  );
});
