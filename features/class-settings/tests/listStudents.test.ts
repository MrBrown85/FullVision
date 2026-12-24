import { expect, it } from 'vitest';
import { rowsIn } from '../model/listCells.ts';
import { readColumns } from '../model/listColumns.ts';
import { studentsIn } from '../model/listStudents.ts';

const read = (text: string) => studentsIn(readColumns(rowsIn(text)));

it('splits a name in one column either way, and says which rows have none (F12, F16)', () => {
  const { students, unnamed } = read('Name,Pupil #\n"Marsh, Kit",1\nRowan Lee Fairweather,2\n,3');
  expect(students.map(({ line, firstName, lastName }) => [line, firstName, lastName])).toEqual([
    [2, 'Kit', 'Marsh'],
    [3, 'Rowan', 'Lee Fairweather'],
  ]);
  expect(unnamed).toEqual([4]);
});

it('suggests pronouns from Gender, and a Pronouns column wins (F20)', () => {
  const { students } = read('Name,Gender,Pronouns\nKit Marsh,X,\nRowan Lee,M,she/her');
  expect(students.map(({ pronouns, isFromGender }) => [pronouns, isFromGender])).toEqual([
    ['they/them', true],
    ['she/her', false],
  ]);
});

it('reads ELL from yes, y, true, 1, x, ELL or ESL, and from nothing else (F19)', () => {
  const said = ['yes', 'Y', 'true', '1', 'x', 'ELL', 'esl', 'no', '', 'Yes please'];
  const { students } = read(['Name,ELL', ...said.map(cell => `Kit Marsh,${cell}`)].join('\n'));
  expect(students.map(({ codes }) => codes.includes('ELL'))).toEqual(said.map((_, at) => at < 7));
});

it('keeps no email address, and says what it left out (F14, F17, F18)', () => {
  const list = read('Name,Email,DOB,Designations\nKit Marsh,k@home.example,5/6/2012,Q ZZ\nRowan Lee,,2012-02-30,ELL');
  expect(JSON.stringify(list)).not.toContain('@');
  expect(list.leftOut).toEqual([
    { line: 2, what: 'date that waits', text: '5/6/2012' },
    { line: 2, what: 'code', text: 'ZZ' },
    { line: 3, what: 'date', text: '2012-02-30' },
  ]);
  expect(list.students.map(({ born, codes }) => [born, codes])).toEqual([
    ['', ['Q']],
    ['', ['ELL']],
  ]);
});
