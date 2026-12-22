import { expect, it } from 'vitest';
import { headingAfter, moved, NAME, stepInCompetencies, stepInScores, stepped, wayOf } from '../model/moves.ts';

it('moves one step and stops at the edges, with the name to the left of the first score', () => {
  const from = { row: 0, column: 0 };
  expect(moved(from, 'up', 3, 5)).toEqual(from);
  expect(moved(from, 'down', 3, 5)).toEqual({ row: 1, column: 0 });
  expect(moved(from, 'left', 3, 5)).toEqual({ row: 0, column: NAME });
  expect(moved({ row: 0, column: NAME }, 'right', 3, 5)).toEqual(from);
  expect(moved({ row: 2, column: 4 }, 'right', 3, 5)).toEqual({ row: 2, column: 4 });
});

it('reads the arrows and Tab', () => {
  const ways = [wayOf('Tab', false), wayOf('Tab', true), wayOf('ArrowUp', false), wayOf('a', false)];
  expect(ways).toEqual(['right', 'left', 'up', null]);
});

it('takes Tab along a row of Scores, and out of the grid at its ends', () => {
  expect(stepInScores({ row: 0, column: 4 }, 'Tab', false, 3, 5)).toBe('out');
  expect(stepInScores({ row: 1, column: 0 }, 'Tab', true, 3, 5)).toBe('out');
  expect(stepInScores({ row: 0, column: 3 }, 'Tab', false, 3, 5)).toEqual({ row: 0, column: 4 });
  expect(stepInScores({ row: 1, column: 4 }, 'ArrowRight', false, 3, 5)).toEqual({ row: 1, column: 4 });
  expect(stepInScores({ row: 1, column: 4 }, 'a', false, 3, 5)).toBeNull();
});

it('goes on to the next row of Competencies, and stops at the last score', () => {
  expect(stepInCompetencies({ row: 0, column: 4 }, 'Tab', false, 3, 5)).toEqual({ row: 1, column: 0 });
  expect(stepInCompetencies({ row: 0, column: 4 }, 'ArrowRight', false, 3, 5)).toEqual({ row: 1, column: 0 });
  expect(stepInCompetencies({ row: 2, column: 4 }, 'Tab', false, 3, 5)).toEqual({ row: 2, column: 4 });
  expect(stepInCompetencies({ row: 1, column: 0 }, 'Tab', true, 3, 5)).toEqual({ row: 0, column: 4 });
  expect(stepInCompetencies({ row: 1, column: 0 }, 'ArrowLeft', false, 3, 5)).toEqual({ row: 1, column: NAME });
});

it('moves along the headings, and stops at either end', () => {
  const from = (at: number) => ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'a'].map(key => headingAfter(at, key, 5));
  expect(from(2)).toEqual([1, 3, 0, 4, null]);
  expect(from(0)).toEqual([null, 1, null, 4, null]);
  expect(from(4)).toEqual([3, null, 0, null, null]);
});

it('gives a step in either view as one answer, for a screen in another engine', () => {
  expect(stepped('scores', { row: 0, column: 4 }, 'Tab', false, 3, 5)).toEqual({ place: null, leaves: true });
  expect(stepped('scores', { row: 0, column: 3 }, 'ArrowDown', false, 3, 5)).toEqual({
    place: { row: 1, column: 3 },
    leaves: false,
  });
  expect(stepped('competencies', { row: 0, column: 4 }, 'Tab', false, 3, 5)).toEqual({
    place: { row: 1, column: 0 },
    leaves: false,
  });
  expect(stepped('competencies', { row: 0, column: 4 }, 'a', false, 3, 5)).toEqual({ place: null, leaves: false });
  // With no cell chosen, ↓ or → takes the first score, Tab goes on past the grid, and nothing else is the grid's.
  expect(stepped('scores', null, 'ArrowRight', false, 3, 5)).toEqual({ place: { row: 0, column: 0 }, leaves: false });
  expect(stepped('scores', null, 'ArrowUp', false, 3, 5)).toEqual({ place: null, leaves: false });
  expect(stepped('competencies', null, 'Tab', true, 3, 5)).toEqual({ place: null, leaves: true });
});
