import { expect, it } from 'vitest';
import type { CellShown } from '../../../data-api/grades.ts';
import { boxStart, digitTyped, refusedWords, scoreTyped } from '../model/typing.ts';
import { madeAssessment } from './made.ts';

const cell = (more: Partial<CellShown> = {}): CellShown => ({
  kind: 'none',
  text: '',
  lines: [],
  level: 0,
  word: '',
  late: false,
  outOf: null,
  outOfRange: false,
  separate: false,
  ...more,
});

it('opens on 1 to 4 for a level and on any digit for points', () => {
  expect(digitTyped('3', madeAssessment('a'), cell())).toEqual({ opensWith: '3' });
  expect(digitTyped('7', madeAssessment('a'), cell())).toEqual({ tip: 'Type a level from 1 to 4.' });
  expect(digitTyped('0', madeAssessment('a', { scoring: 'points' }), cell())).toEqual({ opensWith: '0' });
});

it('says what to do where a digit is not a score', () => {
  const tip = (more: Parameters<typeof madeAssessment>[1], shown = cell()) =>
    digitTyped('3', madeAssessment('a', more), shown);
  expect(tip({ scoring: 'complete' })).toHaveProperty('tip', expect.stringContaining('marked in the grader'));
  expect(tip({ scoring: 'dibels' })).toHaveProperty('tip', 'Press Return to enter the scores.');
  expect(tip({ onRubric: true })).toHaveProperty('tip', expect.stringContaining('Scored on the rubric'));
  expect(tip({}, cell({ kind: 'status', text: 'M' }))).toHaveProperty('tip', expect.stringMatching(/^Marked Missing/));
  expect(tip({}, cell({ kind: 'status', text: 'EXC' }))).toHaveProperty('tip', expect.stringMatching(/^Excused/));
});

it('starts the box with the points, or the whole level', () => {
  expect(boxStart(cell({ kind: 'points', text: '8.5', level: 3 }))).toBe('8.5');
  expect(boxStart(cell({ kind: 'level', text: '3.3 · 78%', level: 3 }))).toBe('3');
  expect(boxStart(cell())).toBe('');
});

it('saves what was typed, clears on blank, and leaves a typo or an unchanged box alone', () => {
  expect(scoreTyped('8,255', '', 'points')).toEqual({ scoring: 'points', points: 8.26 });
  expect(scoreTyped('0', '', 'points')).toEqual({ scoring: 'points', points: 0 });
  expect(scoreTyped(' ', '8', 'points')).toEqual({ scoring: 'points', points: null });
  expect(scoreTyped('4', '3', 'levels')).toEqual({ scoring: 'levels', level: 4 });
  expect(scoreTyped('', '3', 'levels')).toEqual({ scoring: 'levels', level: null });
  for (const typo of ['3', '3.5', '9', '3x']) expect(scoreTyped(typo, '3', 'levels')).toBeNull();
});

it('says why a score was not saved, and leaves a full device to the sync dot', () => {
  expect(refusedWords({ saved: true })).toBe('');
  expect(refusedWords({ saved: false, why: 'no room' })).toBe('');
  expect(refusedWords({ saved: false, why: 'not allowed' })).toMatch(/^Not saved\. You can look/);
  expect(refusedWords({ saved: false, why: 'locked' })).toMatch(/Missing or Excused/);
  expect(refusedWords({ saved: false, why: 'not found' })).toBe('Not saved.');
});
