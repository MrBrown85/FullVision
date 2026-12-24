import { expect, it } from 'vitest';
import { columnsSaid, isKnown, leftOutColumns } from '../model/importColumns.ts';
import { planImport } from '../model/importPlan.ts';
import { rowsIn } from '../model/listCells.ts';
import { readColumnAs, readColumns } from '../model/listColumns.ts';

const read = (file: string) => readColumns(rowsIn(file));

it('goes straight through only when every heading is known (G1, G6)', () => {
  const known = read('Name,Grade,Student Email\nKit Marsh,8,k@school.example\n');
  expect([isKnown(known), leftOutColumns(known)]).toEqual([true, ['Grade', 'Student Email']]);
  expect(isKnown(read('Name,DOB\nKit Marsh,5/6/2012\n'))).toBe(false);
  expect(isKnown(read('Name,Thing\nKit Marsh,Q\nRowan Lee,P\n'))).toBe(false);
});

it('says why a column is read as it is, and swaps two (G7, G8, G28)', () => {
  const list = read('Name,Birthday,Notes\nKit Marsh,5/13/2012,Likes 1 thing\n');
  const notes = columnsSaid(list, planImport(list, new Map(), { roster: [], withdrawn: [] }, new Map(), new Map())).map(
    ({ note }) => note,
  );
  expect(notes[1]).toMatch(/^Read as month\/day\/year: 5\/13\/2012 can only be May 13\.$/);
  expect(notes[2]).toBe('FullVision has no place for notes. Add them as observations.');
  const swapped = readColumnAs(list, 2, 'fullName').columns.map(({ holds }) => holds);
  expect(swapped).toEqual([null, 'born', 'fullName']);
});
