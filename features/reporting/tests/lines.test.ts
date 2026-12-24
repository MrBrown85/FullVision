import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { gapsIn, inGroups, inList, sheetOf } from '../model/lines.ts';
import { classRow, typedRow } from '../model/rows.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);
const lines = () => sheetOf(madeDesk({ rows: ['A.', 'B.', 'C.', 'D.'].map(text => typedRow(text)) })).lines;

it('a sentence passes only another in its list, or a whole list beside it (F9 F11)', () => {
  const [a, b, c, d] = lines();
  if (!a || !b || !c || !d) return;
  expect(inList([a]).map(({ up, down }) => [up, down])).toEqual([[null, null]]);
  expect(inList([a, c]).map(({ up, down }) => [up, down])).toEqual([
    [null, 2],
    [0, null],
  ]);
  expect(
    inGroups([[a], [], [b, c], [d]])
      .flat()
      .map(({ up, down }) => [up, down]),
  ).toEqual([
    [null, 2],
    [null, 2],
    [1, null],
    [1, null],
  ]);
});

it('says whose each sentence is, and tells two that read alike apart (F2)', () => {
  const rows = [typedRow('Mine.'), classRow('closer', 'Bye.'), classRow('closer', 'Bye.')];
  const drawn = sheetOf(madeDesk({ rows })).lines;
  expect(drawn.map(({ isYours, classLine }) => [isYours, classLine])).toEqual([
    [true, null],
    [false, 'closing'],
    [false, 'closing'],
  ]);
  expect(new Set(drawn.map(({ key }) => key)).size).toBe(3);
});

it('keeps the comment’s own paragraphs (K28)', () => {
  const said = ['A.', 'B.', 'C.'].map(text => ({ text }));
  expect(gapsIn('A. B.\nC.', said)).toEqual(['', ' ', '\n']);
});
