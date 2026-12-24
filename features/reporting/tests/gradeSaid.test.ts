import { expect, it } from 'vitest';
import { saysAnotherGrade } from '../model/gradeSaid.ts';

const B = { mode: 'letter', letter: 'B', pct: 75.2, basis: 'grade' };
const says = (text: string, grade: Parameters<typeof saysAnotherGrade>[1] = B) =>
  saysAnotherGrade(text, grade, 'History 12');

it('finds a course grade the gradebook doesn’t show (M14 M28)', () => {
  expect(says('She has a C- in History 12.')).toBe(true);
  expect(says('Her average is 82%.')).toBe(true);
  expect(says('She has a B overall, an average of 75%.')).toBe(false);
});

it('leaves a piece’s grade and an initial alone, and a Proficiency class', () => {
  expect(says('She earned an A on the essay this term.')).toBe(false);
  expect(says('This term she worked with A. Singh.')).toBe(false);
  expect(says('She has a C overall.', { ...B, mode: 'proficiency' })).toBe(false);
});

it('takes IE for the grade of a student reported as IE, and no letter for one on goals', () => {
  const ie = { ...B, pct: null, basis: 'ie' };
  expect([says('She is receiving an IE this term.', ie), says('She has a C- overall.', ie)]).toEqual([false, true]);
  expect(says('She has a B overall.', { ...ie, basis: 'iep_goals' })).toBe(true);
});
