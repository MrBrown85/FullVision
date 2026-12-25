import { expect, it } from 'vitest';
import { toCategoryId } from '../../../data-api/ids.ts';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import { assessmentList } from '../model/assessments.ts';
import type { AssessmentChoices } from '../model/choices.ts';
import { firstReportChoices } from '../model/choices.ts';
import { madeCard, madeWork, TESTS } from './made.ts';

const { assessments: first } = firstReportChoices();
const work = [
  madeWork('Undated Lab', { day: '', categoryId: toCategoryId('gone') }),
  madeWork('Quiz', { day: '2026-10-20', categoryId: TESTS, score: '12', outOf: '15', isLate: true }),
  madeWork('Lab', { day: '2026-11-02', score: '', percent: '', status: 'missing', isLate: true }),
];
const list = (choices: Partial<AssessmentChoices> = {}, more: Partial<ReportCard> = {}) =>
  assessmentList(madeCard({ work, ...more }), { ...first, ...choices });
const heads = (...of: Parameters<typeof list>) => list(...of)?.columns.map(({ title }) => title);
const rows = (...of: Parameters<typeof list>) => list(...of)?.groups.flatMap(group => group.rows.map(row => row.cells));

it('lists each piece with its result, Missing in place of a mark, and Late beside one', () => {
  expect(heads()).toEqual(['Date', 'Assessment', 'Category', 'Result', 'Percent', '']);
  expect(rows()).toEqual([
    ['', 'Undated Lab', '', 'Proficient', '75%', ''],
    ['Oct 20', 'Quiz', 'Tests', '12 / 15', '75%', 'Late'],
    ['Nov 2', 'Lab', 'Labs', 'Missing', '', ''],
  ]);
});

it('gives a Letter class Score, Out Of and %, joined side by side, and the note Missing when Score is off', () => {
  const letter = { gradingStyle: 'letter' } as const;
  expect(heads({}, letter)).toEqual(['Date', 'Assessment', 'Category', 'Score', 'Out Of', '%', '']);
  expect(heads({ twoColumns: true }, letter)).toEqual(['Date', 'Assessment', 'Score', '%', '']);
  expect(rows({ score: false, twoColumns: true }, letter)?.at(-1)).toEqual(['Nov 2', 'Lab', '', 'Missing']);
});

it('always prints a word class’s Result, and no percent in a Proficiency class', () => {
  expect(heads({ score: false }, { gradingStyle: 'proficiency' })).toEqual([
    'Date',
    'Assessment',
    'Category',
    'Result',
    '',
  ]);
});

it('groups by category in the class’s order, numbered as they print', () => {
  const made = list({ organize: 'category', numbers: true });
  expect(made?.groups.map(({ heading, grade }) => [heading, grade])).toEqual([
    ['Labs', '40% of grade · Proficient · B 75%'],
    ['Tests', '60% of grade'],
    ['No Category', ''],
  ]);
  expect(made?.groups.flatMap(group => group.rows.map(({ number }) => number))).toEqual([1, 2, 3]);
  expect(made?.columns.map(({ key }) => key)).not.toContain('category');
});

it('groups by month, with undated work under Undated', () => {
  const months = (order: AssessmentChoices['order']) =>
    list({ organize: 'month', order })?.groups.map(({ heading }) => heading);
  expect(months('oldest')).toEqual(['Undated', 'October', 'November']);
  expect(months('newest')).toEqual(['November', 'October', 'Undated']);
});

it('says None and the day when no work is missing, and prints nothing when there is none to list', () => {
  expect(list({ onlyMissing: true }, { work: [] })).toMatchObject({
    title: 'Missing Work',
    groups: [],
    noneAsOf: 'As of Dec 22, 2026',
  });
  expect(list({}, { work: [] })).toBeNull();
});
