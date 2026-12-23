import { expect, it } from 'vitest';
import { dayColumns, titleLines, workColumns } from '../model/columns.ts';
import { choicesOf, madeClass, NOW } from './made.ts';

it('goes by category, then date, with no category last', () => {
  const columns = workColumns(madeClass(), choicesOf(), null, 22);
  expect(columns.map(({ work, group, under }) => [work, group.name, ...under])).toEqual([
    ['first', 'Labs', 'Sep 9', '/10'],
    ['second', 'Labs', 'Nov 2', ''],
    ['poem', 'No Category', 'Sep 10', ''],
  ]);
});

it('fits a title on two lines, and keeps a number with its word', () => {
  expect(titleLines('Density Lab', 22)).toEqual(['Density Lab']);
  expect(titleLines('Reading Response Quiz 10', 22)).toEqual(['Reading Response', 'Quiz 10']);
  expect(titleLines('One of the Very Longest Titles a Teacher Has Typed', 22)).toEqual([
    'One of the Very',
    'Longest Titles a…',
  ]);
  expect(titleLines('Supercalifragilisticexpialidocious', 22)).toEqual(['Supercalifragilistice…']);
});

it('names a week only when enough of it fits (M11)', () => {
  const weeks = dayColumns(7, NOW).map(({ group }) => group.name);
  expect(weeks).toEqual([...Array<string>(5).fill('Week of Dec 21'), '', '']);
});
