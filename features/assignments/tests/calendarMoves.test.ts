import { expect, it } from 'vitest';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import { moved, moveWords } from '../model/calendarMoves.ts';
import { madePiece } from './made.ts';

const day = (iso: string) => dayOf(iso) ?? 0;

it('never puts Due before Assigned, nor Assigned after Due (Y14)', () => {
  const lab = madePiece('2026-12-01', '2026-12-04');
  expect(moved(lab, 'assigned', 9).a).toBe(day('2026-12-04'));
  expect(moved(lab, 'due', -9).d).toBe(day('2026-12-01'));
  expect(moved(madePiece('2026-12-01', ''), 'setDue', -3).d).toBe(day('2026-12-01'));
});

it('turns Late Work to Yes when Due passes its last day, and to No when that day comes back to Due (Y15 Y16)', () => {
  const lab = madePiece('2026-12-01', '2026-12-04', { late: 'until', until: day('2026-12-07') });
  const later = moved(lab, 'due', 5);
  expect(later).toMatchObject({ late: 'keep', until: null });
  expect(moveWords(lab, 'due', later)).toBe('Set Due for “Lab” to Wed, Dec 9; Late Work is Yes, Marked Late.');
  expect(moved(lab, 'until', -3)).toMatchObject({ late: 'stop', until: null });
  const term = madePiece('2026-12-01', '2026-12-04', { late: 'term', close: day('2027-01-26') });
  expect(moved(term, 'due', 5).late).toBe('term');
  expect(moved(term, 'until', -1)).toMatchObject({ late: 'until', until: day('2027-01-25') });
  // Where the class takes no work, its setting is left as it is stored.
  expect(moved({ ...lab, takesWork: false }, 'due', 5).late).toBe('until');
});
