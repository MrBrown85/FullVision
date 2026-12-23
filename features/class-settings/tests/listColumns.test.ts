import { expect, it } from 'vitest';
import { rowsIn } from '../model/listCells.ts';
import { codesIn, hasNames, readColumns, withNames } from '../model/listColumns.ts';

const read = (text: string) => readColumns(rowsIn(text));

it('knows columns by their headings, in any order, and leaves out what is not kept (F13)', () => {
  const { columns, isMyEd } = read('Pupil #,Homeroom,Legal Surname\n1234567,12A,Marsh');
  expect(columns.map(({ holds }) => holds)).toEqual(['number', null, 'lastName']);
  expect(isMyEd).toBe(true);
});

it('knows a column of email addresses by its heading or its values, so it can be left out (F14)', () => {
  const { columns } = read('Name,Student Email,Reach\nKit Marsh,,k@home.example\nRowan Lee,,r@home.example');
  expect(columns.map(({ holds, knownBy }) => [holds, knownBy])).toEqual([
    ['fullName', 'heading'],
    ['email', 'heading'],
    ['email', 'guess'],
  ]);
});

it('only suggests designations (F14)', () => {
  const { columns } = read('Name,Codes\nKit Marsh,Q\nRowan Lee,P');
  expect(columns[1]).toMatchObject({ holds: null, knownBy: null, mayBeDesignations: true });
  expect(codesIn('q; p')).toEqual(['Q', 'P']);
});

it('takes a column the teacher chooses as the names', () => {
  const list = read('Homeroom,Pupil #\nMarsh,1234567');
  expect(hasNames(list)).toBe(false);
  expect(hasNames(withNames(list, 0))).toBe(true);
  expect(withNames(list, 0).columns.map(({ holds, knownBy }) => [holds, knownBy])).toEqual([
    ['fullName', 'chosen'],
    ['number', 'heading'],
  ]);
});
