import { expect, it } from 'vitest';
import { effectSaid, firstOf, scoresSaid } from '../model/checkWords.ts';

it('lists the scores that count, the last six of many (W4)', () => {
  expect(scoresSaid([], null)).toBe('No scores yet');
  expect(scoresSaid(['1', '2', '2', '3', '4'], 3)).toBe('Last 3 of 5 scores: 2, 3, 4');
  expect(scoresSaid(['1', '2', '3', '4', '1', '2', '3'], null)).toBe('7 scores: …, 2, 3, 4, 1, 2, 3');
});

it('names the student and how many letters change (V19, W8)', () => {
  const check = { name: 'Cece Adeyemi', checked: { overall: 'A 86%' }, was: 'Was B 78.9%', changes: [1, 2] };
  expect(effectSaid(check)).toBe('Cece Adeyemi A 86%, was B 78.9% · 2 letter grades change');
  expect(firstOf([1, 2, 3, 4, 5, 6, 7, 8]).more).toBe('and 2 more');
});
