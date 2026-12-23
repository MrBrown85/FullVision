import { expect, it } from 'vitest';
import { isSpreadsheet, rowsIn } from '../model/listCells.ts';

it('knows a spreadsheet by its name, or by what is in one named .csv (F9)', () => {
  for (const name of ['list.xlsx', 'LIST.XLS', 'list.numbers', 'list.ods']) expect(isSpreadsheet(name)).toBe(true);
  expect(isSpreadsheet('list.csv', 'Name\nKit Marsh')).toBe(false);
  expect(isSpreadsheet('list.csv', 'PK\u0003\u0004and the rest')).toBe(true);
  expect(isSpreadsheet('list.csv', 'N\u0000a\u0000m\u0000e')).toBe(true);
});

it('reads quoted cells and Windows line ends, and numbers rows as the spreadsheet does (F11, F12)', () => {
  expect(rowsIn('\uFEFFa,"b ""c"", d"\r\n\r\n1,2')).toEqual([
    { line: 1, cells: ['a', 'b "c", d'] },
    { line: 3, cells: ['1', '2'] },
  ]);
});
