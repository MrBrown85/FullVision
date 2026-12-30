/**
 * Who can see what, and a grade: a report prints its own term's observations, comment, attendance, work habits, focus area and
 * student's words, and nothing said for another term. On the new layer the live site runs on. The browser test that held it
 * runs on the old layer alone (e2e/new-print-reports.spec.js, "each report prints its own term's").
 */
import { parseHTML } from 'linkedom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'fern-class';
const ASH = '10000000-0000-4000-8000-000000000001';
let app;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../features/print-reports/model/report.ts')),
    ...(await import('../features/print-reports/tests/made.ts')),
    ...(await import('../features/print-reports/web/ReportSheets.tsx')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date('2027-02-20T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const TERMS = [
  { number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-11-27' },
  { number: 2, name: 'Winter', starts: '2026-11-28', ends: '2027-02-12' },
];
const seen = (words, day) => ['observation', words, { student: ASH, words, day, type: 'strength' }];
const work = (id, title, assigned) => [
  'assessment',
  id,
  { title, assigned, category: 'labs', competencies: ['plan', 'ask'], scoring: 'levels' },
];
const HABITS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
const report = (number, words, rating, absences, lates) => [
  'report',
  // Hers with its 14th digit changed, a for the first report and b for the second: every device gives a report one id.
  `10000000-0000-${'ab'[number - 1]}000-8000-000000000001`,
  { student: ASH, report: number, words, absences, lates, ...Object.fromEntries(HABITS.map(key => [key, rating])) },
];
/** A term's reflection, and her answer. */
const reflection = (number, title, why) => [
  ['form', `form-${number}`, { kind: 'core_reflection', title, report: number, isOn: true }],
  [
    'ask',
    `ask-${number}`,
    { form: `form-${number}`, kind: 'scale4', words: 'How sure?', cores: ['PAR'], options: { why: 'Why?' } },
  ],
  [
    'reply',
    `reply-${number}`,
    {
      ...{ form: `form-${number}`, student: ASH, sentAt: `2026-1${number}-10T18:00:00.000Z` },
      answers: { [`ask-${number}`]: { num: null, text: null, json: { levels: { PAR: 2 }, why: { PAR: why } } } },
    },
  ],
];

const THINGS = [
  ['category', 'labs', { name: 'Labs', weight: 100 }],
  ['competency', 'plan', { name: 'Planning' }],
  ['competency', 'ask', { name: 'Questioning' }],
  ...studentNamed(ASH, 'Ash', 'Lake'),
  work('one', 'Seed Lab', '2026-10-05'),
  work('two', 'Root Lab', '2026-11-20'),
  work('three', 'Leaf Lab', '2026-12-10'),
  seen('Fall begins.', '2026-09-08'),
  seen('Fall ends.', '2026-11-27'),
  seen('Winter begins.', '2026-11-28'),
  seen('Before the year.', '2025-10-01'),
  seen('After Winter.', '2027-02-13'),
  report(1, 'Fall comment.', 1, 31, 12),
  report(2, 'Winter comment.', 4, 74, 45),
  ...reflection(1, 'November Reflection', 'I forget to check on them.'),
  ...reflection(2, 'January Reflection', 'I ask for help sooner.'),
];
/**
 * The average of every mark so far. Planning: 4 then 2 is 3 in Fall, down 1, and a 3 leaves it at 3 in Winter. Questioning: 3
 * and 3 is 3 in Fall, no change, and a 1 takes it to 2.3 in Winter. So Planning changed most in Fall and Questioning in Winter.
 */
const LEVELS = { one: { plan: 4, ask: 3 }, two: { plan: 2, ask: 3 }, three: { plan: 3, ask: 1 } };
const MARKS = Object.entries(LEVELS).flatMap(([id, levels]) => [
  ...Object.entries(levels).map(([competency, level]) => ({
    ...{ student: ASH, work: id, part: 'level', competency, put: { level, sign: 0 } },
  })),
  { student: ASH, work: id, part: 'note', put: 'Only for writing the comment.' },
]);

const close = words => words.replace(/\s/g, '');
/** All the words on one report's paper. */
function paperOf(number, setup) {
  const { report } = app.readStudentReport(CLASS, ASH, number, TERMS[number - 1].name, setup);
  return close(parseHTML(`<html><body>${renderToStaticMarkup(createElement(app.ReportToMeasure, { report }))}</body></html>`).document.body.textContent); // prettier-ignore
}

const OWN = {
  1: [
    ...['Fall begins.', 'Fall ends.', 'Fall comment.', 'Classes Absent 31', 'Times Late 12', 'Rarely'],
    ...['Progress: Planning', 'I forget to check on them.'],
  ],
  // 74 less Fall's 31, and 45 less its 12.
  2: [
    ...['Winter begins.', 'Winter comment.', 'Classes Absent 43', 'Times Late 33', 'Consistently'],
    ...['Progress: Questioning', 'I ask for help sooner.'],
  ],
};
const NEVER = ['Before the year.', 'After Winter.', 'Only for writing the comment.'];

it.each([
  ['Fall', 1, 2],
  ['Winter', 2, 1],
])('%s’s report has its own, and nothing of the other’s', async (_name, number, other) => {
  await openOnDoor({
    id: CLASS,
    fields: {
      name: 'Science 8',
      grade: '8',
      gradingStyle: 'proficiency',
      method: 'average',
      terms: TERMS,
      reflect: true,
    },
    things: THINGS,
    marks: MARKS,
  });
  const parts = ['header', 'term-attendance', 'progress', 'teacher-narrative', 'self-assessment', 'learner-dimensions'];
  const feedback = { rubrics: true, comments: true, observations: true };
  // Without the key to the four words, which has them all.
  const options = { 'learner-dimensions': { scale: false } };
  const words = paperOf(number, { ...app.madeSetup('grades'), parts, options, feedback });
  expect(OWN[number].filter(said => !words.includes(close(said)))).toEqual([]);
  expect([...OWN[other], ...NEVER].filter(said => words.includes(close(said)))).toEqual([]);
});
