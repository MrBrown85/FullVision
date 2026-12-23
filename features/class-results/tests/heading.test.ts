import { expect, it } from 'vitest';
import type { Assessment } from '../../../data-api/assessments.ts';
import { subtitle, titleOf } from '../model/heading.ts';
import { madeWork } from './made.ts';

const line = (work: Partial<Assessment>, more: Partial<Parameters<typeof subtitle>[0]> = {}) =>
  subtitle({ assessment: madeWork(work), category: '', share: null, window: null, ...more });

it('says what the work is and what it counts for, each only if it has one (C1)', () => {
  expect(line({ scoring: 'points', outOf: 10, dueShort: 'Jun 28' }, { category: 'Quizzes', share: 4 })).toBe(
    'Quizzes · Out of 10 · 4% of the course grade · Due Jun 28',
  );
  expect(line({ scoring: 'points' })).toBe('Out of 100');
  expect(line({ scoring: 'points', outOf: 0 })).toBe('Out of 100');
  expect(line({ scoring: 'complete', assignedShort: 'Aug 7' })).toBe('Complete/Incomplete · Due Aug 7');
  expect(line({ scoring: 'dibels', dueShort: 'Oct 1' }, { window: 'Fall' })).toBe('Fall window');
  expect(line({})).toBe('');
});

it('calls untitled work an assessment', () => {
  expect([titleOf({ title: '' }), titleOf({ title: 'Lab' })]).toEqual(['Assessment', 'Lab']);
});
