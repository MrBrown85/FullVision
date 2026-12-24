import { expect, it } from 'vitest';
import { ranked } from '../model/strongest.ts';
import { standing } from './made.ts';

const names = (all: Parameters<typeof ranked>[0]) => {
  const { strongest, next } = ranked(all);
  return [strongest.map(({ name }) => name), next.map(({ name }) => name)];
};

it('ranks a third each way, ties to the one with more scores, and none that rests on one score (G1 G2)', () => {
  const all = [
    standing('a', 3.5, 3),
    standing('b', 2, 3),
    standing('c', 3.5, 3, 5),
    standing('once', 4),
    standing('d', 2.5, 2),
    standing('e', 3, 2),
    standing('f', 3, 2),
  ];
  expect(names(all)).toEqual([
    ['c', 'a'],
    ['b', 'd'],
  ]);
});

it('never has one level on both sides (G2)', () => {
  expect(names([standing('a', 3, 2), standing('b', 3, 3), standing('c', 3, 3)])).toEqual([['a'], []]);
  expect(names([standing('once', 3)])).toEqual([[], []]);
});
