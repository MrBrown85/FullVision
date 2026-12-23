import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { readingShown } from '../model/reading.ts';

it('gives each window the levels someone is at, and counts the moves (G2 G3)', () => {
  const readers = [{ studentId: toStudentId('a'), words: '60 words', correct: 60 }];
  const levels = [
    { level: 1, name: 'Intensive', readers },
    { level: 3, name: 'Core', readers: [] },
  ];
  const latest = { name: 'Middle of Year', tested: 1, words: '60', accuracy: '', levels };
  const later = { ...latest, name: 'End of Year', tested: 0, levels: [] };
  const shown = readingShown({ total: 2, windows: [latest, later], latest, moves: { up: 1, same: 0, down: [] } });
  expect(shown?.windows.map(({ parts }) => parts.map(({ words }) => words))).toEqual([
    ['1 Intensive at Middle of Year'],
    [],
  ]);
  expect(shown?.moves).toEqual({ up: 1, same: 0, down: 0 });
  expect(readingShown({ total: 2, windows: [later], latest: null, moves: null })).toBeNull();
});
