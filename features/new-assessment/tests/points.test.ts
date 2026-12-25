import { expect, it } from 'vitest';
import { pointsFrom } from '../model/points.ts';

it.each([
  ['25', 25],
  [' 12.5 ', 12.5],
  ['.5', 0.5],
  ['9999', 9999],
  ['10000', null],
  ['0', null],
  ['-5', null],
  ['', null],
  ['ten', null],
  ['1e2', 100],
  ['Infinity', null],
])('reads Max Points of "%s" as %s (K21)', (text, points) => {
  expect(pointsFrom(text)).toBe(points);
});
