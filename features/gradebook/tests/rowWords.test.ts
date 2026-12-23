import { expect, it } from 'vitest';
import type { RowScore } from '../model/rowWords.ts';
import { rowSpoken, rowTip } from '../model/rowWords.ts';
import { madeAssessment, madeColumn, madeShown, madeStudent } from './made.ts';

const NONE = { text: '', level: 0, word: '', mixed: false, wholePercent: '' };
const made = (more: Partial<RowScore> = {}): RowScore => ({
  piece: madeShown(),
  level: NONE,
  points: null,
  isDraft: false,
  ...more,
});
const say = (cell: RowScore, column = madeColumn('QP1')) =>
  rowSpoken(madeStudent('Mateo Cruz'), madeAssessment('Lab'), column, cell);
const three = { ...NONE, text: '3+', level: 3, word: 'Proficient +' };

it('reads out the student, the work, the competency, the score and its marks (K8)', () => {
  expect(say(made())).toBe('Mateo Cruz, Lab, QP1: No score');
  const late = madeShown({ kind: 'level', late: true });
  expect(say(made({ level: three, piece: late, isDraft: true }))).toBe(
    'Mateo Cruz, Lab, QP1: 3+, Proficient +, Late, Draft, not returned yet',
  );
  expect(say(made({ level: three, piece: madeShown({ kind: 'missing', text: 'M' }) }))).toBe(
    'Mateo Cruz, Lab, QP1: Missing',
  );
  const whole = madeColumn('p', { takes: 'piece' });
  expect(say(made({ piece: madeShown({ text: '—' }) }), whole)).toBe('Mateo Cruz, Lab: No score');
  const points = { points: '8', outOf: '10', percent: '80.0%', bonus: false };
  expect(say(made({ points }), whole)).toBe('Mateo Cruz, Lab: 8 out of 10');
});

it('says what a mark and points come to, and why a rubric’s competency has the level it has (H6 H7)', () => {
  const marked = made({ piece: madeShown({ kind: 'incomplete', text: '✗' }) });
  expect(rowTip(madeColumn('p', { takes: 'piece' }), marked)).toBe('Incomplete');
  const byRubric = madeColumn('QP1', { takes: 'nothing' });
  expect(rowTip(byRubric, made({ level: { ...three, mixed: true } }))).toMatch(/disagree, so the lowest is shown/);
  expect(rowTip(byRubric, made({ level: { ...three, wholePercent: '81%' } }))).toMatch(/come to 81%/);
  expect(rowTip(madeColumn('QP1'), made({ level: three }))).toBe('');
  const points = { points: '8', outOf: '10', percent: '80.0%', bonus: false };
  expect(rowTip(madeColumn('p', { takes: 'piece' }), made({ points }))).toBe('8/10 (80.0%)');
});
