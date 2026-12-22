import { expect, it } from 'vitest';
import { trendPlaces, trendWords } from '../model/trend.ts';

const at = (...fills: readonly number[]) => trendPlaces(fills.map(fill => ({ fill })));

it('stands each average in its own column, a better one higher (C9)', () => {
  expect(at(50, 90)).toEqual([
    { x: 71.5, y: 38 },
    { x: 214.5, y: 6 },
  ]);
});

it('draws a small change small, and no change level', () => {
  const [low, high] = at(70, 71);
  expect((low?.y ?? 0) - (high?.y ?? 0)).toBeCloseTo(3.2);
  expect(new Set(at(70, 70, 70).map(({ y }) => y))).toEqual(new Set([22]));
});

it('says the line in words', () => {
  const point = { day: '', fill: 0, isThis: false };
  const points = [
    { ...point, title: 'Lab 1', text: '2.9' },
    { ...point, title: 'Lab 2', text: '3.0', isThis: true },
  ];
  expect(trendWords('Earlier in Labs', points)).toBe('Earlier in Labs: Lab 1 2.9, this one 3.0');
});
