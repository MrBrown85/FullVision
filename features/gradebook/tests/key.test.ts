import { expect, it } from 'vitest';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { keyEntries } from '../model/key.ts';
import { madeAssessment } from './made.ts';

const NOTHING = { toGrade: null, toReturn: null, questions: null };
const some = { total: 1, students: [toStudentId('s1')], assessments: [toAssessmentId('a1')] };
const names = (...given: Parameters<typeof keyEntries>) => keyEntries(...given).map(({ name }) => name);

it('always has the four levels, the three statuses and No Score', () => {
  expect(names([madeAssessment('a1')], NOTHING, false)).toEqual([
    'Emerging',
    'Developing',
    'Proficient',
    'Extending',
    'Missing',
    'Excused',
    'Late',
    'No Score',
  ]);
});

it('adds only the marks this class can have, in their place', () => {
  const separate = [madeAssessment('a1', { someSeparate: true })];
  expect(names(separate, NOTHING, false).slice(6)).toEqual(['Late', 'Graded Separately', 'No Score']);
  expect(names([], { ...NOTHING, toReturn: some }, false).at(-1)).toBe('Draft: graded, not returned');
  expect(names([], { ...NOTHING, toGrade: some }, false).slice(-2)).toEqual(['To Grade', 'Has photos']);
  expect(names([], { toGrade: some, toReturn: some, questions: some }, true).slice(-5)).toEqual([
    'Draft: graded, not returned',
    'To Grade',
    'Has photos',
    'Returned for revision',
    'Question waiting',
  ]);
});

it('draws each with its own mark', () => {
  const marks = keyEntries([], { toGrade: some, toReturn: some, questions: some }, true).map(({ mark }) => mark);
  expect(marks).toEqual([
    'level1',
    'level2',
    'level3',
    'level4',
    'missing',
    'excused',
    'late',
    'none',
    'draft',
    'toGrade',
    'photos',
    'revising',
    'asked',
  ]);
});
