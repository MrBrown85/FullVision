import { expect, it } from 'vitest';
import type { GradeLine } from '../../../data-api/gradeLine.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { chartOf } from '../model/overYear.ts';
import { OUTLOOK, pieceCalled } from './made.ts';

const day = (at: string, value: number, ...pieces: string[]) => ({
  day: at,
  value,
  text: `B ${value}%`,
  word: '',
  level: 3,
  pieces: pieces.map(toAssessmentId),
});
const marks = [
  { value: 86, name: 'A' },
  { value: 73, name: 'B' },
  { value: 50, name: 'C-' },
  { value: 0, name: 'F' },
];
const line = (...days: GradeLine['days']): GradeLine => ({ days, today: '2026-10-05', isByLevel: false, marks });

it('puts each day on a scale that holds the lowest grade, and the missing work’s grade ahead of today (F1 F2 F7)', () => {
  const withAll = { letter: 'A', percent: '88%', value: 88, cost: 10 };
  const days = [day('2026-09-25', 40, 'a'), day('2026-10-05', 78)];
  const chart = chartOf(line(...days), [pieceCalled('a', { score: '40%' })], { ...OUTLOOK, withAll });
  expect(chart?.lines.map(({ name }) => name)).toEqual(['A', 'B', 'C-']);
  expect(chart?.points.map(({ said, across }) => [said, across])).toEqual([
    ['Sep 25: B 40%. a 40%', 0],
    ['Today: B 78%', 96],
  ]);
  expect(chart?.ahead?.words).toBe('If missing work is in: A 88%');
  expect(chart?.ahead?.down).toBeLessThan(chart?.points[1]?.down ?? 0);
  expect(chart?.months.map(({ name }) => name)).toEqual(['Oct']);
});

it('is nothing with nothing assessed (F3)', () => {
  expect(chartOf(line(), [], OUTLOOK)).toBeNull();
});
