import { expect, it } from 'vitest';
import { across, bars, stacked } from '../model/spread.ts';
import { ids } from './made.ts';

const level = (at: number) => ({ level: at, name: '', points: '', students: ids() });
const [up, down] = [
  [level(1), level(4)],
  [level(4), level(1)],
];
const bands = [
  { points: '0–1', students: ids('a'), parts: [{ level: 1, count: 1 }] },
  {
    points: '9–10',
    students: ids('b', 'c', 'd'),
    parts: [
      { level: 3, count: 1 },
      { level: 4, count: 2 },
    ],
  },
];

it('runs the way the class orders its levels (E4)', () => {
  expect([across({ levels: up }, 0.25), across({ levels: down }, 0.25)]).toEqual(['25%', '75%']);
  expect(bars({ levels: up, bands }).map(({ points }) => points)).toEqual(['0–1', '9–10']);
  expect(bars({ levels: down, bands }).map(({ points }) => points)).toEqual(['9–10', '0–1']);
  expect(bars({ levels: down, bands })[0]?.stack.map(part => part.level)).toEqual([4, 3]);
});

it('keeps the tallest bar inside the chart (E1)', () => {
  const [first] = bars({ levels: up, bands });
  expect(first).toMatchObject({ count: 1, stack: [{ level: 1, height: 14 }] });
  const many = [
    { points: '', students: ids(...Array.from({ length: 32 }, (_, at) => `${at}`)), parts: [{ level: 1, count: 32 }] },
  ];
  expect(bars({ levels: up, bands: many })[0]?.stack[0]?.height).toBe(128);
});

it('stacks the dots of students with the same score (E3)', () => {
  const dots = ids('a', 'b', 'c').map((studentId, at) => ({ studentId, at: at < 2 ? 0.5 : 0.6, level: 3, words: '' }));
  expect(stacked(dots).map(({ bottom }) => bottom)).toEqual([4, 19, 4]);
});
