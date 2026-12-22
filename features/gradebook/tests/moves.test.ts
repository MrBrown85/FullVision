import { expect, it } from 'vitest';
import { leaves, moved, NAME, wayOf } from '../model/moves.ts';

it('moves one step and stops at the edges, with the name to the left of the first score', () => {
  const from = { row: 0, column: 0 };
  expect(moved(from, 'up', 3, 5)).toEqual(from);
  expect(moved(from, 'down', 3, 5)).toEqual({ row: 1, column: 0 });
  expect(moved(from, 'left', 3, 5)).toEqual({ row: 0, column: NAME });
  expect(moved({ row: 0, column: NAME }, 'right', 3, 5)).toEqual(from);
  expect(moved({ row: 2, column: 4 }, 'right', 3, 5)).toEqual({ row: 2, column: 4 });
});

it('takes Tab along the row, and out of the grid at its ends', () => {
  expect([wayOf('Tab', false), wayOf('Tab', true), wayOf('ArrowUp', false), wayOf('a', false)]).toEqual([
    'right',
    'left',
    'up',
    null,
  ]);
  expect(leaves({ row: 0, column: 4 }, 'Tab', false, 5)).toBe(true);
  expect(leaves({ row: 0, column: 3 }, 'Tab', false, 5)).toBe(false);
  expect(leaves({ row: 1, column: 0 }, 'Tab', true, 5)).toBe(true);
  expect(leaves({ row: 1, column: 4 }, 'ArrowRight', false, 5)).toBe(false);
});
