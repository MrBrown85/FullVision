/**
 * A grade, and a student's work: the Dashboard's Inbox and Roll Call on one made-up class, on the live site's data layer
 * (data-api/inbox.ts, rollCall.ts, work.ts). Work left out of the counts is work a teacher never sees to grade, or a grade
 * nobody returns.
 *
 * The rules are the old Dashboard's (shared/grader.ts workStateOf and workCounts; tests/dash-inbox-queue.test.js,
 * dash-inbox-rollcall.test.js, dashboard-same-as-today.test.js). The numbers are counted by hand from the class below.
 */
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { doorReady, useDoor } from './helpers/class-on-door.js';

const CID = 'inbox-class';
let app;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor('workDates');
  app = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/changes.ts')),
    ...(await import('../data-api/groups.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/revisions.ts')),
    ...(await import('../data-api/typed.ts')),
    ...(await import('../data-api/work.ts')),
    ...(await import('../features/dashboard/model/inbox.ts')),
    ...(await import('../features/dashboard/model/rollCall.ts')),
    ...(await import('../data-api/rollCall.ts')),
  };
  await doorReady();
});
afterAll(() => vi.useRealTimers());

const NAMES = [
  ...['Ada Abel', 'Ben Byrne', 'Cam Cole', 'Dee Dunn'],
  ...['Eli East', 'Fay Frost', 'Gus Gray', 'Hal Hill'],
];
const idOf = name => name.slice(0, 3).toLowerCase();
const row = (thing, id, fields, madeAt = '2026-09-01T18:00:00.000Z') => ({ thing, id, fields, madeAt });

/** What a student handed in on a day of November. */
const sent = (student, work, day, more = {}) =>
  row('handin', `${work}-${student}-${more.version ?? 1}`, { student, work, isByStudent: true, ...more }, at(day));
const at = day => `2026-11-${day}T18:00:00.000Z`;

const piece = (id, title, fields) =>
  row('assessment', id, {
    ...{ title, scoring: 'levels', competencies: ['t1'], assigned: '2026-11-02', due: '2026-11-12', takes: ['photos'] },
    ...fields,
  });
const quiz = {
  ...{ tries: 1, counts: 'best', shows: 'answers', showsTotal: false, afterDue: 'keep', openUntil: null },
  ...{ shufflesQuestions: false, shufflesChoices: false, corrections: null },
};
const PAIRS = [
  ['ada', 'ben'],
  ['cam', 'dee'],
];

const things = returns => [
  row('class', CID, { name: 'Science 8', grade: '8', studentPage: true, sendWork: true, returns }),
  row('competency', 't1', { name: 'Questioning', words: '' }),
  ...NAMES.flatMap((name, position) => {
    const [firstName, lastName] = name.split(' ');
    const person = `person-${idOf(name)}`;
    return [row('person', person, { firstName, lastName }), row('student', idOf(name), { person, position })];
  }),
  // Five have the Essay in, the oldest first: Cam, Dee, Ada, Hal on paper, and Ben late. Eli and Fay don't, Fay is marked
  // Missing, and Gus is excused.
  piece('essay', 'Essay', {}),
  ...[sent('cam', 'essay', '08'), sent('dee', 'essay', '09'), sent('ada', 'essay', '10')],
  sent('hal', 'essay', '11', { isByStudent: false, onPaper: true }),
  sent('ben', 'essay', '13', { isLate: true }),
  // One pair of two has handed in the Poster.
  piece('poster', 'Poster', { way: 'pair', groupWork: 'group', groups: PAIRS }),
  sent('ada', 'poster', '14'),
  // Eli has sent the quiz: his scores wait to be confirmed.
  piece('quiz', 'Light Check', { takes: [], due: null, scoring: 'points', outOf: 1, kind: 'quiz', quiz }),
  row('question', 'q1', { work: 'quiz', kind: 'true_false', prompt: 'Lit?', points: 1, answer: { answer: true } }),
  row('try', 'eli-try', {
    ...{ student: 'eli', work: 'quiz', place: 1, answers: { q1: true }, startedAt: at('15'), sentAt: at('15') },
    asked: { questions: ['q1'], choices: {} },
  }),
  // Nobody is asked to grade a Draft.
  piece('draft', 'Not Assigned Yet', { isDraft: true }),
  sent('ada', 'draft', '10'),
];
const status = (student, put) => ({ student, work: 'essay', parts: [{ part: 'status', put }] });

let server;
async function open(returns = 'on_return') {
  const marks = [status('fay', 'missing'), status('gus', 'excused')];
  server = await app.openAll([[CID, { things: things(returns), marks }]]);
  await news();
}
/** Sends what was done here, and has what is new. */
async function news(rows = []) {
  if (rows.length) server.take(CID, rows);
  await app.layer().changes.send([CID]);
  app.noteChoice();
}
const cell = (studentId, assessmentId) => ({ classId: CID, studentId, assessmentId });
const grade = (student, work, level = 3) => app.typeLevel(cell(student, work), level);

/** What the Inbox shows: each stack with its count, each pile with its button. Its stacks add up to the To Grade number. */
function inbox() {
  const { stacks, piles } = app.readToGradeView(CID, '0');
  const total = stacks.reduce((sum, { count }) => sum + count, 0);
  expect(app.readWorkSummary(CID)?.toGrade ?? 0).toBe(total);
  return {
    stacks: Object.fromEntries(stacks.map(({ title, count }) => [title, count])),
    piles: piles.map(({ title, returnWords }) => `${title}: ${returnWords}`),
  };
}
const openStack = work => {
  const { pages, notIn } = app.readOpenStackShown(CID, work);
  return { pages: pages.map(({ name }) => name), notIn: notIn.map(({ name }) => name) };
};
/** Every student's mark in Roll Call, and the three counts beside it. */
function rollCall(work) {
  const known = new Map(NAMES.map(name => [idOf(name), name]));
  const names = app.readRollCall(CID, work).map(student => app.rollName(student, id => known.get(id)));
  return Object.fromEntries(names.map(({ id, mark, spoken }) => [id, [mark, spoken.split(': ')[1]]]));
}

beforeEach(() => open());

it('has a stack for each assessment with work to grade, a pair once, and none for a Draft', () => {
  expect(inbox()).toEqual({ stacks: { Essay: 5, Poster: 1, 'Light Check': 1 }, piles: [] });
  expect(app.readWorkSummary(CID)).toMatchObject({ toGrade: 7, groups: 1, revised: 0, notReturned: 0 });
});

it('opens a stack oldest first, with who is not in: Missing is, Excused is not, nor is one whose partner sent', () => {
  expect(openStack('essay')).toEqual({
    pages: ['Cam Cole', 'Dee Dunn', 'Ada Abel', 'Hal Hill', 'Ben Byrne'],
    notIn: ['Eli East', 'Fay Frost'],
  });
  expect(openStack('poster')).toEqual({
    pages: ['Ada Abel and Ben Byrne'],
    notIn: ['Cam Cole', 'Dee Dunn', 'Eli East', 'Fay Frost', 'Gus Gray', 'Hal Hill'],
  });
});

it('moves work from its stack to a pile when it is graded, and off the pile when it is returned', async () => {
  grade('cam', 'essay');
  grade('dee', 'essay');
  grade('ada', 'poster'); // and Ben, her partner
  await news();
  expect(inbox()).toEqual({
    stacks: { Essay: 3, 'Light Check': 1 },
    piles: ['Essay: Return 2', 'Poster: Return 2'],
  });
  expect(app.readToGradeView(CID, '0').returnAll).toBe('Return All 4');

  app.returnGrades(CID, 'essay', ['dee']);
  app.returnGrades(CID, 'poster', ['ada', 'ben']);
  await news();
  expect(inbox()).toEqual({ stacks: { Essay: 3, 'Light Check': 1 }, piles: ['Essay: Return 1'] });
  expect(app.readWorkSummary(CID)).toMatchObject({ toGrade: 4, notReturned: 1, returnedThisWeek: 3 });
});

it('has no pile in a class where students see a grade as soon as it is saved', async () => {
  await open('on_save');
  grade('cam', 'essay');
  await news();
  expect(inbox()).toEqual({ stacks: { Essay: 4, Poster: 1, 'Light Check': 1 }, piles: [] });
  expect(rollCall('essay').cam[0]).toBe('returned');
});

it('puts work sent in again back on its stack, and not before it comes', async () => {
  grade('dee', 'essay');
  app.returnGrades(CID, 'essay', ['dee']);
  await news();
  expect(
    await app.askForRevision(cell('dee', 'essay'), { whatToFix: 'Add a reason.', reviseBy: '', rowId: null }),
  ).toBe('');
  await news();
  expect([inbox().stacks.Essay, rollCall('essay').dee[0]]).toEqual([4, 'returned']);

  await news([sent('dee', 'essay', '18', { version: 2 })]);
  expect([inbox().stacks.Essay, rollCall('essay').dee[0]]).toEqual([5, 'toGrade']);
  expect(app.readWorkSummary(CID)).toMatchObject({ toGrade: 7, revised: 1 });
});

it('marks every student in Roll Call once, and its counts are of those marks', async () => {
  grade('cam', 'essay');
  grade('dee', 'essay');
  app.returnGrades(CID, 'essay', ['dee']);
  await news();
  expect(rollCall('essay')).toEqual({
    ada: ['toGrade', 'To Grade'],
    ben: ['toGrade', 'To Grade, Late'],
    cam: ['plain', 'Assessed'], // graded, not returned
    dee: ['returned', 'Assessed, returned'],
    eli: ['notIn', 'Not In Yet'],
    fay: ['notIn', 'Missing'],
    gus: ['plain', 'Excused'],
    hal: ['toGrade', 'To Grade, On Paper'],
  });
  // The Essay is what it opens on: of the two with work to grade, both of one day, the first by title.
  const { now, counts } = app.readRollShown(CID);
  expect([now.title, now.toGrade, counts]).toEqual(['Essay', 3, { toGrade: 3, returned: 1, notIn: 2 }]);
});

it('marks both of a pair To Grade for the one that is in, and says who sent it', () => {
  expect(rollCall('poster')).toMatchObject({
    ada: ['toGrade', 'To Grade'],
    ben: ['toGrade', 'To Grade, with Ada Abel'],
    cam: ['notIn', 'Not In Yet'],
  });
});
