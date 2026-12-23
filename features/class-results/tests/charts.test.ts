import { expect, it } from 'vitest';
import { toRowId } from '../../../data-api/ids.ts';
import { rowsShown, spreadShown } from '../model/charts.ts';
import { ids } from './made.ts';

const level = (at: number, name: string, ...students: readonly string[]) => ({
  level: at,
  name,
  students: ids(...students),
});

it('gives each count in the grid its words, its key and its strength (D1 D3)', () => {
  const levels = [level(1, 'Emerging'), level(2, 'Developing', 'a', 'b')];
  const row = { id: toRowId('r'), name: 'Voice', levels, average: { text: '', level: 0 } };
  const shown = rowsShown('rubric', [row], true);
  expect(shown).toMatchObject({ name: 'by Rubric', rows: [{ name: 'Voice', average: { text: '—' } }] });
  expect(shown?.ways).toHaveLength(2);
  expect(shown?.rows[0]?.cells[1]).toMatchObject({ count: 2, words: '2 Developing on Voice', strength: 40 });
  expect(rowsShown('rubric', [], false)).toBeNull();
});

it('places the scores the way the class orders its levels, and names each part (E1 E2 E3 E4)', () => {
  const [a, b] = ids('a', 'b');
  const spread = {
    levels: [
      { ...level(4, 'Extending', 'b'), points: '9–10' },
      { ...level(1, 'Emerging', 'a'), points: '0–4' },
    ],
    bands: [
      { points: '2', students: a ? [a] : [], parts: [{ level: 1, count: 1 }] },
      { points: '9', students: b ? [b] : [], parts: [{ level: 4, count: 1 }] },
    ],
    dots: ids('a').map(studentId => ({ studentId, level: 1, at: 0.2, words: '2/10' })),
    ticks: [{ at: 0, words: '0' }],
    median: { at: 0.25, words: '5.5/10' },
  };
  const shown = spreadShown(spread, 'donut', () => 'Ada');
  expect(shown).toMatchObject({
    name: 'as a Donut',
    total: '2',
    median: { at: 0.75, words: 'Median 5.5/10' },
    bars: [{ points: '9' }, { points: '2', words: '1 student scored 2' }],
    slices: [{ name: 'Extending', points: '9–10', count: 1, share: '50%' }, { name: 'Emerging' }],
    dots: [{ at: 0.8, words: 'Ada, 2/10' }],
    ticks: [{ at: 1 }],
  });
});
