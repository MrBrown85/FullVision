import { expect, it } from 'vitest';
import { boxStart, digitTyped, refusedWords, scoreTyped } from '../model/typing.ts';
import { madeAssessment, madeShown } from './made.ts';

it('opens on 1 to 4 for a level and on any digit for points', () => {
  expect(digitTyped('3', madeAssessment('a'), madeShown())).toEqual({ opensWith: '3' });
  expect(digitTyped('7', madeAssessment('a'), madeShown())).toEqual({ tip: 'Type a level from 1 to 4.' });
  expect(digitTyped('0', madeAssessment('a', { scoring: 'points' }), madeShown())).toEqual({ opensWith: '0' });
});

it('says what to do where a digit is not a score', () => {
  const tip = (more: Parameters<typeof madeAssessment>[1], shown = madeShown()) =>
    digitTyped('3', madeAssessment('a', more), shown);
  expect(tip({ scoring: 'complete' })).toHaveProperty(
    'tip',
    'Complete or Incomplete work is marked in the grader. Press Return to open it.',
  );
  expect(tip({ scoring: 'dibels' })).toHaveProperty('tip', 'Press Return to enter the scores.');
  expect(tip({ onRubric: true })).toHaveProperty('tip', 'Scored on the rubric. Press Return to open it.');
  expect(tip({}, madeShown({ kind: 'missing', text: 'M' }))).toHaveProperty(
    'tip',
    expect.stringMatching(/^Marked Missing/),
  );
  expect(tip({}, madeShown({ kind: 'excused', text: 'EXC' }))).toHaveProperty('tip', expect.stringMatching(/^Excused/));
});

it('starts the box with the points, or the whole level', () => {
  expect(boxStart(madeShown({ kind: 'points', text: '8.5', level: 3 }))).toBe('8.5');
  expect(boxStart(madeShown({ kind: 'level', text: '3.3 · 78%', level: 3 }))).toBe('3');
  expect(boxStart(madeShown())).toBe('');
});

it('saves what was typed, clears on blank, and leaves alone a typo or a box nobody typed in (E14)', () => {
  expect(scoreTyped('8,255', true, 'points')).toEqual({ scoring: 'points', points: 8.26 });
  expect(scoreTyped('0', true, 'points')).toEqual({ scoring: 'points', points: 0 });
  expect(scoreTyped(' ', true, 'points')).toEqual({ scoring: 'points', points: null });
  expect(scoreTyped('4', true, 'levels')).toEqual({ scoring: 'levels', level: 4 });
  expect(scoreTyped('3', false, 'levels')).toBeNull();
  expect(scoreTyped('', true, 'levels')).toEqual({ scoring: 'levels', level: null });
  for (const typo of ['3.5', '9', '3x']) expect(scoreTyped(typo, true, 'levels')).toBeNull();
});

it('says why a score was not saved, and leaves a full device to the sync dot', () => {
  expect(refusedWords({ saved: true })).toBe('');
  expect(refusedWords({ saved: false, why: 'no room' })).toBe('');
  expect(refusedWords({ saved: false, why: 'not allowed' })).toMatch(/^Not saved\. You can look/);
  expect(refusedWords({ saved: false, why: 'locked' })).toMatch(/Missing or Excused/);
  expect(refusedWords({ saved: false, why: 'not found' })).toBe('Not saved.');
});

it('opens no box on Missing or Excused work, however it is scored (I4)', () => {
  for (const kind of ['missing', 'excused'] as const)
    for (const scoring of ['levels', 'points', 'complete', 'dibels'] as const)
      expect(digitTyped('3', madeAssessment('a', { scoring }), madeShown({ kind }))).toHaveProperty(
        'tip',
        expect.stringMatching(/^(Marked Missing|Excused)\. Take it off/),
      );
});

it('reads a typo as nothing to save, never as a blank box (I1)', () => {
  for (const typo of ['8..5', '7-', '1e', 'eight']) {
    expect(scoreTyped(typo, true, 'points'), typo).toBeNull();
    expect(scoreTyped(typo, true, 'levels'), typo).toBeNull();
  }
  for (const level of ['0', '5', '-1']) expect(scoreTyped(level, true, 'levels'), level).toBeNull();
});
