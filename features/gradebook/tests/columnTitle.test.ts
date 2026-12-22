import { expect, it } from 'vitest';
import { titleLine } from '../model/columnTitle.ts';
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
