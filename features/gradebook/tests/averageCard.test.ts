import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { Scoring } from '../../../data-api/assessments.ts';
import { averageCardAt } from '../model/averageCard.ts';
import { madeAssessment } from './made.ts';

type Door = NonNullable<Parameters<typeof averageCardAt>[2]>;
const [ada, ben] = [toStudentId('a'), toStudentId('b')];
const door = (scoring: Scoring): Door => ({
  readAssessment: () => madeAssessment('w', { scoring }),
  readClassFigure: () => ({ text: '7.3/10', level: 2, word: 'Developing', fill: 73 }),
  readCompletion: () => ({ complete: [ada], incomplete: [], unmarked: [ben], missing: [], excused: [] }),
  readLevelCounts: () => [{ level: 2, name: 'Developing', students: [ada, ben] }],
  readSpan: () => ({ median: '8', lowest: '0', highest: '10', range: '0–10' }),
  readStanding: () => ({ scored: 2, total: 2, missing: [], excused: [], late: [] }),
});
const card = (scoring: Scoring) => averageCardAt(toClassId('c'), toAssessmentId('w'), door(scoring));
const figures = (scoring: Scoring) => card(scoring)?.figures.map(({ name, value }) => `${name} ${value}`);

it('says the figures that fit each kind of work (A2 A4 A5)', () => {
  expect(card('levels')).toMatchObject({ scored: '2 of 2 scored', levels: [{ level: 2 }] });
  expect(figures('levels')).toEqual(['Median 8', 'Range 0–10']);
  expect(figures('points')).toEqual(['Median 8', 'Lowest 0', 'Highest 10']);
  expect(figures('complete')).toEqual(['Complete 1', 'Incomplete 0', 'Unmarked 1']);
  expect(card('complete')?.levels).toEqual([]);
});

it('has none for a reading benchmark (A6)', () => {
  expect(card('dibels')).toBeNull();
});
