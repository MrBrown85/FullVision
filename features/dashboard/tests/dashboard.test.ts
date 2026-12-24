import { expect, it } from 'vitest';
import type { ClassState } from '../../../data-api/classes.ts';
import type { MissingLate } from '../../../data-api/glance.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { WorkLoad, WorkSummary } from '../../../data-api/work.ts';
import type { readStudents } from '../../../data-api/students.ts';
import type { CardNote } from '../model/dashboard.ts';
import { readDashboard } from '../model/dashboard.ts';

const NONE: WorkSummary = {
  toGrade: 0,
  groups: 0,
  revised: 0,
  notReturned: 0,
  questions: 0,
  returnedThisWeek: 27,
  oldestDays: 0,
  start: null,
};
const START = { assessmentId: toAssessmentId('lab'), studentIds: [toStudentId('s1')] };
const NOBODY: MissingLate = { missing: 0, late: 0, students: [], assessments: [] };

interface Has {
  readonly work?: Partial<WorkSummary> | null;
  readonly load?: WorkLoad;
  readonly marked?: Partial<MissingLate>;
  readonly grade?: string;
  readonly state?: ClassState;
  readonly problem?: 'offline' | 'failed';
  readonly students?: ReturnType<typeof readStudents>;
}
const page = (has: Has = {}) =>
  readDashboard(toClassId('eng'), {
    readClassProblem: () => has.problem ?? null,
    readClassState: () => has.state ?? 'here',
    readStudents: () => has.students ?? [],
    readClassGrade: () => ({ text: has.grade ?? '', level: has.grade ? 3 : 0, word: has.grade ? 'Proficient' : '' }),
    takesSentWork: () => false,
    readGradeBands: () => [],
    readGradeChange: () => null,
    readNextReport: () => null,
    readWorkSummary: () => (has.work === null ? null : { ...NONE, ...has.work }),
    readWorkLoad: () => has.load ?? 'ready',
    readMissingLate: () => ({ ...NOBODY, ...has.marked }),
  });
const line = (notes: readonly CardNote[] | undefined) =>
  notes?.map(({ count, words }) => (count === null ? words : `${count} ${words}`)).join(' · ');
const toGrade = (work: Partial<WorkSummary>) => page({ work }).toGrade;

it('says what waits under To Grade, and leaves out what there is none of (C8)', () => {
  const all = { toGrade: 9, revised: 1, notReturned: 4, questions: 2, oldestDays: 11, start: START };
  expect(line(toGrade(all)?.notes)).toBe('1 Revised · 4 Not Returned · Oldest 11 Days · 2 Questions');
  expect(toGrade(all)?.spoken).toBe(
    '9 to grade, 1 revised, 4 not returned, oldest 11 days, 2 questions: start grading',
  );
  expect(line(toGrade({ toGrade: 4, groups: 4, notReturned: 1 })?.notes)).toBe('4 Groups · 1 Not Returned');
  expect(toGrade({ toGrade: 4, groups: 4 })?.spoken).toBe('4 to grade, 4 groups, 0 not returned: open Assignments');
  expect(line(toGrade({ toGrade: 4, groups: 3 })?.notes)).toBe('0 Not Returned');
  expect(line(toGrade({ questions: 1 })?.notes)).toBe('0 Not Returned · 1 Question');
});

it('says how old the oldest work is from the seventh day, in amber (C8)', () => {
  expect(line(toGrade({ toGrade: 1, oldestDays: 6 })?.notes)).toBe('0 Not Returned');
  expect(toGrade({ toGrade: 1, oldestDays: 7 })?.notes.at(-1)).toEqual({
    count: null,
    words: 'Oldest 7 Days',
    isOld: true,
  });
});

it('says All Caught Up with nothing waiting, and offers no grading (C9 C10)', () => {
  expect(line(toGrade({})?.notes)).toBe('All Caught Up · 27 Returned This Week');
  expect(toGrade({})?.spoken).toBe('0 to grade, all caught up, 27 returned this week: open Assignments');
  expect(page({ work: null }).toGrade).toBe(null);
  expect(page({ load: 'failed' }).toGrade?.load).toBe('failed');
});

it('gives the count so far when some quiz answers didn’t load, and never says All Caught Up (C9)', () => {
  const some = page({ load: 'partial' }).toGrade;
  expect([some?.value, line(some?.notes)]).toEqual(['0', '0 Not Returned']);
  expect(some?.spoken).toBe('0 to grade so far, 0 not returned: open Assignments');
});

it('gives the count so far while quizzes are still to be asked about, and never says All Caught Up (C9)', () => {
  const some = page({ load: 'more' }).toGrade;
  expect([some?.load, some?.value, line(some?.notes)]).toEqual(['more', '0', '0 Not Returned']);
  expect(some?.spoken).toBe('0 to grade so far, 0 not returned: open Assignments');
});

it('says how much is Missing and how much Late (C11 C12 C13)', () => {
  const words = (marked: Partial<MissingLate>) => line(page({ marked }).missingLate.notes);
  expect(words({ missing: 3, late: 2 })).toBe('3 Missing · 2 Late');
  expect(words({ missing: 3 })).toBe('All Missing');
  expect(words({ late: 2 })).toBe('All Late');
  expect(words({})).toBe('Nothing is missing or late.');
  expect(page({ marked: { missing: 3, late: 2 } }).missingLate).toMatchObject({
    value: '5',
    spoken: '5 missing or late, 3 missing, 2 late: open the Gradebook',
  });
  expect(page().missingLate.spoken).toBe('Nothing is missing or late: open the Gradebook');
});

it('gives the class’s grade with its word, or says there are no scores (C2 A17)', () => {
  expect(page({ grade: '3.1' }).average).toMatchObject({ value: '3.1', word: 'Proficient', level: 3, notes: [] });
  expect(page().average).toMatchObject({ value: '—', word: '' });
  expect(line(page().average.notes)).toBe('No scores yet.');
  expect(page()).toMatchObject({ problem: '', hasNoStudents: true });
});

const ANA = {
  id: toStudentId('ana'),
  name: 'Ana Ruiz',
  shortName: 'Ana',
  firstName: 'Ana',
  lastName: 'Ruiz',
  pronouns: '',
  number: '',
  flagged: false,
  initials: 'AR',
  colour: '',
  designations: [],
};
const lines = (has: Has) => {
  const { average, toGrade: work, missingLate } = page({ students: [ANA], ...has });
  return [average, work, missingLate].map(card => `${card?.value} ${line(card?.notes)}`);
};

it.each(['here', 'offline'] as const)('says there is none in a class that is %s (A17)', state => {
  expect(lines({ state })).toEqual([
    '— No scores yet.',
    '0 All Caught Up · 27 Returned This Week',
    '0 Nothing is missing or late.',
  ]);
  expect(page({ state })).toMatchObject({ problem: '', hasNoStudents: true });
});

it.each([
  ['coming', 'Checking for updates…', 'Checking for updates…'],
  ['unchecked', 'Checking for updates…', 'Checking for updates…'],
  ['failed', 'This class could not be loaded.', 'This Class Didn’t Load'],
] as const)('never says there is none in a class that is %s, and shows what there is', (state, words, title) => {
  expect(lines({ state })).toEqual([`— ${words}`, `— ${words}`, `— ${words}`]);
  expect(page({ state })).toMatchObject({ problem: title, hasNoStudents: false });
  expect(page({ state, students: [ANA] })).toMatchObject({ problem: '', hasNoStudents: false });
  const some = { grade: '3.1', work: { toGrade: 2 }, marked: { late: 1 } };
  expect(lines({ state, ...some })).toEqual(['3.1 ', '2 0 Not Returned', '1 All Late']);
});

it('gives why a class could not be opened under the title, and whether asking again could help', () => {
  const problem = 'This class needs a connection to open the first time after the update.';
  const says = { problem: 'This Class Didn’t Load', problemText: problem, hasNoStudents: false };
  expect(page({ state: 'failed', problem: 'offline' })).toMatchObject({ ...says, canTryAgain: true });
  for (const state of ['coming', 'unchecked', 'here', 'offline'] as const)
    expect(page({ state }).canTryAgain).toBe(false);
});
