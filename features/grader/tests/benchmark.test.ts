import { expect, it } from 'vitest';
import { benchmarkOf } from '../model/benchmark.ts';
import { madeReadings } from './made.ts';

it('gives each measure its boxes, its cut points in the open window and what the numbers come to (L46, L47)', () => {
  const { window, measures } = benchmarkOf(madeReadings());
  expect(window).toBe('moy');
  expect(measures[0]).toEqual({
    name: 'Oral Reading Fluency',
    hint: 'Words read correctly and errors in the one-minute passage. Grade 8 cut points: Above 160, Core 138, Strategic 109.',
    boxes: [
      { field: 'orfWrc', label: 'Words Correct', spoken: 'Words correct', text: '98' },
      { field: 'orfErrors', label: 'Errors', spoken: 'Errors', text: '3' },
    ],
    figures: [
      { label: 'Accuracy', text: '97%', level: 0 },
      { label: 'Level', text: 'Strategic', level: 2 },
    ],
  });
  expect(measures[1]?.hint).toBe(
    'Correct and incorrect answers. Adjusted = correct − incorrect ÷ 2. Cut points: Above 24, Core 18, Strategic 12.',
  );
});

it('has both levels at the foot, with a dash until there is one', () => {
  expect(benchmarkOf(madeReadings()).foot).toEqual([
    { label: 'ORF', text: 'Strategic', level: 2 },
    { label: 'Maze', text: '—', level: 0 },
  ]);
});
