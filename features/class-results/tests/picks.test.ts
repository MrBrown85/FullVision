import { expect, it } from 'vitest';
import { toRowId } from '../../../data-api/ids.ts';
import { bandKey, levelKey, picked, readingPicks, rowKey, rowPicks, spreadPicks, windowKey } from '../model/picks.ts';
import { ids } from './made.ts';

const levels = [
  { level: 2, name: 'Developing', students: ids('ana') },
  { level: 3, name: 'Proficient', students: ids() },
];

const rows = rowPicks('rubric', [
  { id: toRowId('talk'), name: 'Communication', levels, average: { text: '', level: 0 } },
]);

it('names the students behind a count (D3 E1 E2)', () => {
  expect(picked(rows, rowKey('rubric', 'talk', 2))).toMatchObject({
    title: 'Developing on Communication',
    students: ids('ana'),
  });
  const spread = spreadPicks({
    levels: levels.map(level => ({ ...level, points: '' })),
    bands: [{ points: '5–6', students: ids('ben'), parts: [] }],
    dots: [],
    ticks: [],
    median: { at: 0, words: '' },
  });
  expect(picked(spread, bandKey('5–6'))?.title).toBe('Scored 5–6');
  expect(picked(spread, levelKey(2))?.title).toBe('Developing');
});

it('lets go of a pick that holds no one now', () => {
  expect(picked(rows, rowKey('rubric', 'talk', 3))).toBeNull();
  expect(picked(rows, rowKey('competency', 'talk', 2))).toBeNull();
  expect(picked(rows, null)).toBeNull();
});

it('names a reading window’s level (G2)', () => {
  const [ana] = ids('ana');
  const readers = ana ? [{ studentId: ana, words: '41 words', correct: 41 }] : [];
  const windows = [
    { name: 'Fall', tested: 1, words: '41', accuracy: '', levels: [{ level: 1, name: 'Intensive', readers }] },
  ];
  expect(picked(readingPicks(windows), windowKey('Fall', 1))).toMatchObject({
    title: 'Intensive at Fall',
    students: ids('ana'),
  });
});
