/**
 * Who can see what: a page opened before the class's returned grades have come. Nothing may be called returned, a draft or
 * not handed in until it is known, nothing may be given to a student, and no page may break; and once they come every page
 * has them right. Two moments: this device has nothing of the class yet, and it has the class as it was before another device
 * returned a grade. On the new layer the live site runs on. The old rule is e2e/returned-not-loaded.spec.js's, until Dec 29,
 * 2026.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { doorReady, useDoor } from './helpers/class-on-door.js';

const [CID, LAB] = ['held-class', 'lab'];
const STUDENTS = ['ada', 'ben', 'cam', 'dee'];
let app;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor('workDates');
  app = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/changes.ts')),
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/grades.ts')),
    ...(await import('../data-api/printable.ts')),
    ...(await import('../data-api/reportCard.ts')),
    ...(await import('../data-api/reportFeedback.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../data-api/reportReady.ts')),
    ...(await import('../data-api/reportRoster.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/rollCall.ts')),
    ...(await import('../data-api/rubricPrints.ts')),
    ...(await import('../data-api/rubricSheets.ts')),
    ...(await import('../data-api/waiting.ts')),
    ...(await import('../features/assignments/model/asked.ts')),
    ...(await import('../features/assignments/model/list.ts')),
    ...(await import('../features/dashboard/model/dashboard.ts')),
    ...(await import('../features/dashboard/model/inbox.ts')),
    ...(await import('../features/student/model/page.ts')),
  };
  await doorReady();
});
afterAll(() => vi.useRealTimers());

const row = (thing, id, fields, madeAt = '2026-09-01T18:00:00.000Z') => ({ thing, id, fields, madeAt });
const level = put => ({ part: 'level', competency: 'plan', put: { level: put, sign: 0 } });
const words = put => ({ part: 'comment', put });
const given = (...parts) => ({ given: parts, returnedAt: '2026-11-10T18:00:00.000Z' });

/** Ada's lab is returned. Ben's was, and is being changed. Cam's is graded and not returned. Dee has handed hers in. */
const CLASS = {
  things: [
    row('class', CID, {
      ...{ name: 'Science 8', grade: '8', gradingStyle: 'proficiency', method: 'average' },
      ...{ studentPage: true, sendWork: true, returns: 'on_return' },
      terms: [{ number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-12-18' }],
    }),
    row('competency', 'plan', { name: 'Planning', words: '' }),
    ...['Ada Abel', 'Ben Byrne', 'Cam Cole', 'Dee Dunn'].flatMap((name, position) => {
      const [firstName, lastName] = name.split(' ');
      const person = `person-${STUDENTS[position]}`;
      return [row('person', person, { firstName, lastName }), row('student', STUDENTS[position], { person, position })];
    }),
    row('assessment', LAB, {
      ...{ title: 'Seed Lab', scoring: 'levels', competencies: ['plan'], takes: ['photos'] },
      ...{ assigned: '2026-11-02', due: '2026-11-09' },
    }),
    ...STUDENTS.map(student =>
      row('handin', `in-${student}`, { student, work: LAB, isByStudent: true }, '2026-11-08T18:00:00.000Z'),
    ),
  ],
  marks: [
    { student: 'ada', work: LAB, parts: [level(3), words('Ada’s own')], returned: given(level(3), words('Ada’s own')) },
    { student: 'ben', work: LAB, parts: [level(4), words('ZZDRAFT')], returned: given(level(2), words('Ben’s own')) },
    { student: 'cam', work: LAB, parts: [level(4), words('ZZDRAFT')] },
  ],
};

let server;
beforeEach(async () => (server = await app.openAll([[CID, CLASS]])));
async function hear() {
  await app.layer().changes.send([CID]);
  app.noteChoice();
}
/** Another device, or the phone, does this. */
let press = 0;
const elsewhere = edits =>
  server.exchange({ device: 'phone', classId: CID, since: null, changes: [{ id: `p${(press += 1)}`, age: 0, edits }] });

/** What each page of the app reads, whole. */
const PAGES = {
  Dashboard: () => [app.readDashboard(CID), app.readToGradeView(CID, '0'), app.readOpenStackShown(CID, LAB)],
  'Roll Call': () => [app.readRollAssessments(CID), app.readRollCall(CID, LAB)],
  Assignments: () => app.readWorkList(CID, app.NOTHING_ASKED),
  Student: () => STUDENTS.map(id => app.readStudentPage(CID, id, { tab: '', observation: '', hadWork: false })),
  'The Grader': () => STUDENTS.map(id => [app.readReturnState(CID, id, LAB), app.readCellShown(CID, id, LAB)]),
  Return: () => [app.readReturnLists(CID, LAB), app.readToReturn(CID, LAB, STUDENTS), app.readRunToReturn(CID, [LAB])],
  Reporting: () => [app.readReportRoster(CID, 1), app.readHasGrades(CID)],
  'Print Reports': () =>
    STUDENTS.map(id => [
      app.readReportCard(CID, id, 1),
      app.readReportFeedback(CID, id, 1),
      app.readReportBadges(CID, id, 1),
    ]),
  'Print Rubrics': () => [app.readSheets(CID, LAB, STUDENTS, 'full'), app.readPrints(CID, LAB)],
};
/** Every word and value a page has, at any depth. */
const valuesIn = has => (has && typeof has === 'object' ? Object.values(has).flatMap(valuesIn) : [has]);
/** Who each is said to be, everywhere it is said. */
const stands = () => ({
  grader: STUDENTS.map(id => app.readReturnState(CID, id, LAB)?.stands ?? null),
  rollCall: app.readRollCall(CID, LAB).map(({ stands: said }) => said),
  toReturn: app.readReturnLists(CID, LAB)?.toReturn ?? [],
  returned: app.readReturnLists(CID, LAB)?.returned ?? [],
});
const printed = () => STUDENTS.map(id => app.readReportCard(CID, id, 1).card?.work[0]?.score ?? '');

describe('with nothing of the class here yet', () => {
  it.each(Object.keys(PAGES))('%s breaks nowhere, and says of nobody that they have, or lack, a grade', name => {
    const all = valuesIn(PAGES[name]());
    const said = [
      'draft',
      'returned',
      'notIn',
      'missing',
      'toGrade',
      'Draft',
      'Returned',
      'Not In',
      'Missing',
      'To Grade',
    ];
    expect(all.filter(value => said.includes(value) || /ZZDRAFT|’s own|Proficient|Extending/.test(value))).toEqual([]);
  });

  it('is on its way, not empty, and Return gives nobody anything', async () => {
    expect(app.readClassState(CID)).toBe('coming');
    expect(stands()).toEqual({ grader: [null, null, null, null], rollCall: [], toReturn: [], returned: [] });
    app.returnGrades(CID, LAB, STUDENTS);
    await hear();
    expect(stands().returned).toEqual(['ada']);
  });
});

const KNOWN = {
  grader: ['returned', 'draft', 'draft', 'empty'],
  rollCall: ['returned', 'begun', 'begun', 'toGrade'],
  toReturn: ['ben', 'cam'],
  returned: ['ada'],
};
it('once it has come, every page has it right, and no draft is on paper', async () => {
  Object.values(PAGES).forEach(read => read()); // each was open while it came
  await hear();
  expect(stands()).toEqual(KNOWN);
  expect(printed()).toEqual(['Proficient', 'Developing', '', '']);
  for (const name of ['Print Reports', 'Print Rubrics'])
    expect(JSON.stringify(PAGES[name]()), name).not.toContain('ZZDRAFT');
});

it('a grade returned on the phone: not on paper until this device has heard, and then it is', async () => {
  await hear();
  await elsewhere([{ student: 'cam', work: LAB, part: 'return', put: true }]);
  expect(stands()).toEqual(KNOWN);
  expect(printed()[2]).toBe('');
  await hear();
  expect(stands()).toEqual({
    ...{ grader: ['returned', 'draft', 'returned', 'empty'], rollCall: ['returned', 'begun', 'returned', 'toGrade'] },
    ...{ toReturn: ['ben'], returned: ['ada', 'cam'] },
  });
  expect(printed()).toEqual(['Proficient', 'Developing', 'Extending', '']);
});

it('a grade taken back on the phone is off the paper once this device has heard', async () => {
  await hear();
  await elsewhere([{ student: 'ada', work: LAB, part: 'return', put: false }]);
  await hear();
  expect(stands()).toMatchObject({ grader: ['draft', 'draft', 'draft', 'empty'], returned: [] });
  expect(printed()).toEqual(['', 'Developing', '', '']);
});
