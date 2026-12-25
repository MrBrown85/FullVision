import { expect, it } from 'vitest';
import type { CellShown } from '../../../data-api/grades.ts';
import type { CellWaiting } from '../../../data-api/waiting.ts';
import { cellSpoken, cellTip } from '../model/cellWords.ts';
import { madeAssessment, madeShown, madeStudent } from './made.ts';

const QUIET: CellWaiting = { draft: false, toGrade: false, revising: false, asked: null, cameIn: null };
const spoken = (shown: Partial<CellShown>, waiting: Partial<CellWaiting> = {}, outOf: number | null = null) =>
  cellSpoken(madeStudent('Teddy'), madeAssessment('Lab', { outOf }), madeShown(shown), { ...QUIET, ...waiting });

it('reads out each kind of score', () => {
  expect(spoken({})).toBe('Teddy, Lab: no score');
  expect(spoken({ kind: 'level', text: '3.5', word: 'Proficient', late: true })).toBe(
    'Teddy, Lab: 3.5, Proficient, Late',
  );
  expect(spoken({ kind: 'level', text: 'B' })).toBe('Teddy, Lab: B');
  expect(spoken({ kind: 'points', text: '8' }, {}, 10)).toBe('Teddy, Lab: 8 out of 10');
  expect(spoken({ kind: 'points', text: '8', outOf: 9 }, {}, 10)).toBe('Teddy, Lab: 8 out of 9');
  expect(spoken({ kind: 'incomplete', text: '✗' })).toBe('Teddy, Lab: Incomplete');
  expect(spoken({ kind: 'missing', text: 'M', late: true })).toBe('Teddy, Lab: Missing');
  expect(spoken({ kind: 'dibels', text: 'Strategic' })).toBe('Teddy, Lab: Strategic');
  // A benchmark not taken yet draws the same dash as any blank cell.
  expect(spoken({ kind: 'dibels', text: '—' })).toBe('Teddy, Lab: no score');
});

const PHOTOS = { how: 'student', day: 'Oct 30', photos: 2, what: '2 photos' } as const;

it('reads out what is waiting after it', () => {
  const all = { draft: true, toGrade: true, revising: true, asked: 'Nov 4', cameIn: PHOTOS };
  expect(spoken({}, all)).toBe(
    'Teddy, Lab: no score, Draft, not returned yet, sent, not graded, has photos, returned for revision, question waiting',
  );
});

it('says what came in, and the question first', () => {
  expect(cellTip(QUIET)).toBe('');
  expect(cellTip({ ...QUIET, cameIn: PHOTOS })).toBe('Sent Oct 30 · 2 photos. Click to open in the grader.');
  expect(cellTip({ ...QUIET, cameIn: { ...PHOTOS, how: 'teacher', day: '' } })).toBe(
    'Added by you · 2 photos. Click to open in the grader.',
  );
  expect(cellTip({ ...QUIET, asked: 'Nov 4', cameIn: { ...PHOTOS, how: 'paper' } })).toBe(
    'Asked you a question Nov 4. Handed in on paper. Click to open in the grader.',
  );
  expect(cellTip({ ...QUIET, asked: '' })).toBe('Asked you a question. Click to open in the grader.');
});
