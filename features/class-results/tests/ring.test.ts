import { expect, it } from 'vitest';
import { arcs, shareOf } from '../model/ring.ts';

it('gives each count its share of the ring, one after another (C6 E2)', () => {
  const [half, none, rest] = arcs([1, 0, 1], 50 / Math.PI, 2);
  expect(half).toEqual({ dashes: '48 52', offset: -0 });
  expect(none).toBeNull();
  expect(rest).toEqual({ dashes: '48 52', offset: -50 });
  expect(arcs([0, 0], 10, 2)).toEqual([null, null]);
});

it('says a share of the class', () => {
  expect([shareOf(7, 25), shareOf(0, 0)]).toEqual(['28%', '0%']);
});
