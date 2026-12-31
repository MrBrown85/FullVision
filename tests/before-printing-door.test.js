/**
 * A grade, and what prints: before reports are printed, Print Reports says whose show F where the Gradebook still says IE, and
 * whose comments print unapproved. Under 50% is IE until the course ends, then F, and the course is over for its last term's
 * report before that day comes (docs/decisions/topics/how-we-build.md, "Grades, Students and Deletion"). Nothing about approval
 * stops printing (docs/decisions/topics/reports-and-comments.md, "Approving"), and the paper is the same whatever is said. On
 * the new layer the live site runs on.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'fern-class';
const [ASH, BEA] = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'];
let app;
beforeAll(async () => {
  // The Print box's own parts look for a browser as they load.
  Object.assign(window, { HTMLElement: class HTMLElement {}, screen: {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
  useDoor();
  app = {
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/commentSaved.ts')),
    ...(await import('../data-api/overall.ts')),
    ...(await import('../data-api/reportComments.ts')),
    ...(await import('../app/gradebookIe.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../features/print-reports/model/beforePrinting.ts')),
    ...(await import('../features/print-reports/model/report.ts')),
    ...(await import('../features/print-reports/tests/made.ts')),
    ...(await import('../features/print-reports/web/PrintBox.tsx')),
  };
  // The Print box brings every shared part with it, which takes a busy machine a while.
}, 30_000);
beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const terms = [
  { number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-11-27' },
  { number: 2, name: 'Winter', starts: '2026-11-30', ends: '2027-01-29' },
];
/** Ash has 9 of 20 on a quiz, 45%, and Bea 16 of 20, 80%. Both are written about in both reports, and nothing is approved. The
    lab, in Winter and out of 20 too, has no score yet. */
const open = (gradingStyle = 'both', settings = {}) =>
  openOnDoor({
    id: CLASS,
    fields: { name: 'Science 8', grade: '8', gradingStyle, method: 'average', terms, ...settings },
    things: [
      ['category', 'labs', { name: 'Labs', weight: 100 }],
      ['competency', 'plan', { name: 'Planning' }],
      [
        'assessment',
        'quiz',
        {
          ...{ title: 'Seed Quiz', assigned: '2026-10-05', category: 'labs', competencies: ['plan'] },
          ...{ scoring: 'points', outOf: 20 },
        },
      ],
      [
        'assessment',
        'lab',
        { title: 'Leaf Lab', assigned: '2026-12-10', category: 'labs', scoring: 'points', outOf: 20 },
      ],
      ...studentNamed(ASH, 'Ash', 'Lake'),
      ...studentNamed(BEA, 'Bea', 'Moss'),
      ...[ASH, BEA].flatMap(student =>
        [1, 2].map(report => [
          'report',
          `${student.slice(0, 14)}${'ab'[report - 1]}${student.slice(15)}`,
          { student, report, words: `Comment ${report}.` },
        ]),
      ),
    ],
    marks: [
      { student: ASH, work: 'quiz', part: 'score', put: { points: 9, outOf: null } },
      { student: BEA, work: 'quiz', part: 'score', put: { points: 16, outOf: null } },
    ],
  });

const NAMES = [
  { id: ASH, name: 'Ash Lake' },
  { id: BEA, name: 'Bea Moss' },
];
const reportsOf = (report, setup) =>
  [ASH, BEA].map(id => app.readStudentReport(CLASS, id, report, terms[report - 1].name, setup).report);
const hearOf = (report, setup) =>
  app.toHear(reportsOf(report, setup), app.readComments(CLASS, report), app.readGradebookIe(CLASS));
const [grades, card] = ['grades', 'report-card'].map(id => () => app.madeSetup(id));
const without = (setup, ...keys) => ({ ...setup, parts: setup.parts.filter(key => !keys.includes(key)) });
const approve = studentId =>
  app.saveCommentChange({ classId: CLASS, studentId, report: 2 }, { approvedAt: '2027-01-09T19:00:00.000Z' });

it.each(['both', 'letter'])(
  'in a %s class, the student whose last report says F where the Gradebook says IE',
  async style => {
    await open(style);
    expect(JSON.stringify(app.readOverall(CLASS, ASH))).toContain('IE 45%');
    expect(JSON.stringify(reportsOf(2, grades())[0].parts)).toContain('F 45%');
    expect([...hearOf(2, grades()).saysF]).toEqual([ASH]);
    // The Proficiency part's Overall says it too. With no part that has the course grade, the report says no F of it.
    expect([...hearOf(2, without(card(), 'course-grade')).saysF]).toEqual([ASH]);
    expect([...hearOf(2, without(grades(), 'course-grade')).saysF]).toEqual([]);
  },
);

it('nobody, when the two agree: an earlier report, a Proficiency class, and once the course has ended', async () => {
  await open();
  expect([...hearOf(1, grades()).saysF]).toEqual([]);
  vi.setSystemTime(new Date('2027-01-30T19:00:00Z'));
  await open();
  expect(JSON.stringify(app.readOverall(CLASS, ASH))).toContain('F 45%');
  expect([...hearOf(2, grades()).saysF]).toEqual([]);
  vi.setSystemTime(new Date('2027-01-10T19:00:00Z'));
  await open('proficiency');
  expect([...hearOf(2, grades()).saysF]).toEqual([]);
});

const labFor = (student, points) => ({ student, work: 'lab', part: 'score', put: { points, outOf: null } });

it('not a student whose Gradebook grade has a mark the report leaves out, in a class that holds grades', async () => {
  // The quiz is returned, 9 of 20. The lab, 20 of 20, is not: 29 of 40 is 72.5% in the Gradebook alone.
  const parts = await open('both', { studentPage: true, returns: 'on_return' });
  expect(app.returnGrades(CLASS, 'quiz', [ASH, BEA])).toBe(true);
  expect([...hearOf(2, grades()).saysF]).toEqual([ASH]);
  parts.marks.give(CLASS, [labFor(ASH, 20)]);
  expect(JSON.stringify(app.readOverall(CLASS, ASH))).toContain('C+ 72.5%');
  expect(JSON.stringify(reportsOf(2, grades())[0].parts)).toContain('F 45%');
  expect([...hearOf(2, grades()).saysF]).toEqual([]);
});

it('by the term the Gradebook shows: one who has IE there, not one who passed it, and nobody in the last', async () => {
  const parts = await open();
  // Bea has 16 of 20 in Fall, 80%, and 0 of 20 in Winter: 40% on the last report.
  parts.marks.give(CLASS, [labFor(BEA, 0)]);
  expect([...hearOf(2, grades()).saysF]).toEqual([ASH, BEA]);
  app.showTerm(CLASS, 1);
  expect(JSON.stringify(app.readOverall(CLASS, BEA))).toContain('80%');
  expect(JSON.stringify(reportsOf(2, grades())[1].parts)).toContain('F 40%');
  expect([...hearOf(2, grades()).saysF]).toEqual([ASH]);
  // An IE the teacher chose for Fall is no grade under 50% waiting for the course to end.
  app.saveCommentChange({ classId: CLASS, studentId: ASH, report: 1 }, { basis: 'ie' });
  expect([...hearOf(2, grades()).saysF]).toEqual([]);
  app.showTerm(CLASS, 2);
  expect(JSON.stringify(app.readOverall(CLASS, BEA))).toContain('F 40%');
  expect([...hearOf(2, grades()).saysF]).toEqual([]);
  app.showYear(CLASS);
});

it('each student whose comment prints and is not approved, and nobody when the part is off', async () => {
  await open();
  expect([...hearOf(2, card()).needsApproval]).toEqual([ASH, BEA]);
  expect([...hearOf(2, without(card(), 'teacher-narrative')).needsApproval]).toEqual([]);
  approve(ASH);
  expect([...hearOf(2, card()).needsApproval]).toEqual([BEA]);
  // No comment at all is said already, as no comment.
  app.saveCommentChange({ classId: CLASS, studentId: BEA, report: 2 }, { words: '' });
  expect([...hearOf(2, card()).needsApproval]).toEqual([]);
  // Report 1's are its own.
  expect([...hearOf(1, card()).needsApproval]).toEqual([ASH, BEA]);
});

it('only the students chosen are counted, and nothing is said of none', () => {
  const hear = { saysF: new Set([ASH]), needsApproval: new Set([ASH, BEA]) };
  const countsIn = students => app.said(students, hear).map(({ words, fix }) => [words.split(' ')[0], fix?.first]);
  expect(countsIn(NAMES)).toEqual([
    ['2', ASH],
    ['Ash', undefined],
  ]);
  expect(countsIn([NAMES[1]])).toEqual([['Bea', BEA]]);
  expect(countsIn([])).toEqual([]);
  expect(app.said(NAMES, { saysF: new Set(), needsApproval: new Set() })).toEqual([]);
});

/** Everyone's pages as the browser prints them. */
function paper(hear) {
  const sideOf = report => ({
    ...{ kind: 'report', right: [], foot: null },
    pieces: report.parts.map((_, block) => ({ block, from: 0, to: 99, isTooLong: false, turn: null })),
  });
  const filled = new Map(
    reportsOf(2, card()).map(report => [report.studentId, { report, sides: [sideOf(report)], types: [] }]),
  );
  const page = { inOrder: NAMES, filled, paper: 'letter', hear };
  return renderToStaticMarkup(createElement(app.Paper, { page, printing: { paper: null, onPaper: NAMES } }));
}

it('the printed pages are the same to the byte, whatever is said on the screen', async () => {
  await open();
  const [some, none] = [hearOf(2, card()), { saysF: new Set(), needsApproval: new Set() }];
  expect([some.saysF.size, some.needsApproval.size]).toEqual([1, 2]);
  const printed = paper(some);
  expect(printed).toContain('Comment 2.');
  expect(printed).toContain('F 45%');
  expect(printed).toBe(paper(none));
  expect(printed).not.toMatch(/approv|Insufficient|Gradebook/i);
  // Approving changes nothing on it either.
  [ASH, BEA].forEach(approve);
  expect(paper(hearOf(2, card()))).toBe(printed);
});
