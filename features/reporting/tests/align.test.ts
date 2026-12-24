import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { alignRows, isReword } from '../model/align.ts';
import { classRow, earlierRow, typedRow } from '../model/rows.ts';

beforeAll(loadCommentEngine);
const none = new Set<string>();
const bank = (id: string, text: string) => ({ ...typedRow(text), id, step: id, drafted: text, isEdited: false });
const ROWS = [
  bank('grade', 'Noor has a B.'),
  bank('overall', 'She explains why events mattered.'),
  typedRow('She is kind.'),
];
const read = (text: string, earlier = none) =>
  alignRows(ROWS, text, earlier).map(row => [row.step, row.isEdited, row.text]);

it('leaves a sentence nobody touched as it was, and a new one is the teacher’s (K20)', () => {
  const next = alignRows(ROWS, 'Noor has a B. A new one. She explains why events mattered. She is kind.', none);
  expect([next[0], next[2], next[3]]).toEqual(ROWS);
  expect(next[1]).toMatchObject({ step: null, isEdited: true, text: 'A new one.' });
});

it('keeps a reworded sentence in its part, and makes it the teacher’s (K35)', () => {
  expect(read('Noor has a B. She explains well why events mattered. She is kind.')[1]).toEqual([
    'overall',
    true,
    'She explains well why events mattered.',
  ]);
  expect(isReword('Something else altogether.', 'She explains why events mattered.')).toBe(false);
});

it('knows a sentence cut and pasted elsewhere (K34)', () => {
  expect(read('She explains why events mattered. Noor has a B. She is kind.').map(([step]) => step)).toEqual([
    'overall',
    'grade',
    null,
  ]);
});

it('gives nobody a sentence Generate took out and Undo brought back, and keeps a class line of two whole', () => {
  expect(alignRows([], 'An old one.', new Set(['An old one.']))[0]?.isEarlier).toBe(true);
  const line = classRow('closer', 'Extra help is on Tuesday. Come by.');
  expect(alignRows([line, earlierRow('Old.')], 'Extra help is on Tuesday. Come by. Old.', none)[0]).toBe(line);
});
