import { expect, it } from 'vitest';
import { headingBadges, titleLine } from '../model/columnTitle.ts';
import { madeAssessment } from './made.ts';

it('has the day, the total and pair or group, each only when there is one', () => {
  const line = (more: Parameters<typeof madeAssessment>[1]) => titleLine(madeAssessment('Lab', more));
  expect(line({})).toBe('');
  expect(line({ assignedShort: 'Oct 10' })).toBe('Oct 10');
  expect(line({ assignedShort: 'Oct 10', scoring: 'points', outOf: 45, together: 'pair' })).toBe(
    'Oct 10 · Out of 45 · Pair',
  );
  expect(line({ scoring: 'points', together: 'group' })).toBe('Out of 100 · Group');
  // Complete work is out of 1, which says nothing.
  expect(line({ assignedShort: 'Oct 10', scoring: 'complete', outOf: 1 })).toBe('Oct 10');
});

it('badges what the work is out of and how many times it counts (H1)', () => {
  const badges = (more: Parameters<typeof madeAssessment>[1]) => headingBadges(madeAssessment('Lab', more));
  expect(badges({})).toEqual([]);
  expect(badges({ scoring: 'points', outOf: 45 })).toEqual(['/ 45']);
  expect(badges({ scoring: 'points' })).toEqual(['/ 100']);
  expect(badges({ scoring: 'complete', outOf: 1, factor: '×2' })).toEqual(['✓/✗', '×2']);
});
