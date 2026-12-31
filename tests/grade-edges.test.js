/**
 * Three lines in the grade math, a step to each side of each, worked by hand (layer/grades/).
 */
import { expect, it } from 'vitest';
import { exampleOf } from '../layer/grades/evidence.ts';
import { startAndNow } from '../layer/grades/over-time.ts';
import { colourLevel } from '../layer/grades/scale.ts';

it('a trend under 56 days compares its halves, and from 56 its first and last 28 days', () => {
  const between = (...scores) => startAndNow(scores.map(([day, value]) => ({ day, value })));
  // Halves of 27½ days: day 28 is in the second alone. 1, and (4 + 4) ÷ 2.
  expect(between([0, 1], [28, 4], [55, 4])).toEqual({ start: 1, now: 4 });
  // Day 28 is the last of the first 28 and the first of the last: (1 + 3) ÷ 2, and (3 + 4) ÷ 2.
  expect(between([0, 1], [28, 3], [56, 4])).toEqual({ start: 2, now: 3.5 });
  // Day 29 is in neither, where halves of 29 days would each have it.
  expect(between([0, 1], [29, 3], [58, 4])).toEqual({ start: 1, now: 4 });
});

it('a Decaying Average counts a newer score for 1% at the least', () => {
  const after = decay => exampleOf([1, 4], { method: 'decayingAvg', decay, recentLimit: 0 });
  expect(after(0)).toBeCloseTo(1.03, 10); // 1 × 0.99 + 4 × 0.01, and not the 1 that 0% would leave
  expect(after(0.01)).toBeCloseTo(1.03, 10);
  expect(after(0.02)).toBeCloseTo(1.06, 10); // 1 × 0.98 + 4 × 0.02
});

it('a figure on the phone has Extending’s colour up to 4.4 as it prints, and none from 4.5', () => {
  expect([4, 4.44].map(colourLevel)).toEqual([4, 4]);
  expect([4.45, 4.5].map(colourLevel)).toEqual([0, 0]); // 4.45 prints 4.5
});
