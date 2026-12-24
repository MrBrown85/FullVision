import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Sort } from '../model/order.ts';
import { headingOf, inOrder, isFound, pressHeading } from '../model/order.ts';

const student = (firstName: string, lastName: string): Student => ({
  id: toStudentId(firstName),
  name: `${firstName} ${lastName}`,
  shortName: firstName,
  firstName,
  lastName,
  pronouns: '',
  number: `n-${lastName}`,
  flagged: firstName === 'Cal',
  initials: '',
  colour: '',
  designations: [],
});
const class3 = [student('Dee', 'Ames'), student('Bo', 'Brown'), student('Cal', 'Chen')];
const overall: Readonly<Record<string, number>> = { Dee: 2.1, Cal: 3.4 };
const days: Readonly<Record<string, number>> = { Dee: 3, Bo: 30 };

const names = (sort: Sort) =>
  inOrder(
    class3,
    [...class3].sort((a, b) => a.firstName.localeCompare(b.firstName)),
    sort,
    [],
    {
      overall: ({ firstName }) => overall[firstName] ?? null,
      levels: () => [],
      days: ({ firstName }) => days[firstName] ?? null,
    },
  ).map(({ firstName }) => firstName);

it('puts a student with no grade last both ways (X6 X8 Z11)', () => {
  expect(names('overall-desc')).toEqual(['Cal', 'Dee', 'Bo']);
  expect(names('overall-asc')).toEqual(['Dee', 'Cal', 'Bo']);
  expect(names('flagged')).toEqual(['Cal', 'Dee', 'Bo']);
  expect(names('first-asc')).toEqual(['Bo', 'Cal', 'Dee']);
  expect(names('last-desc')).toEqual(['Cal', 'Bo', 'Dee']);
  // Never observed goes first in Longest Ago First.
  expect(names('obs:desc')).toEqual(['Cal', 'Bo', 'Dee']);
  expect(names('obs:asc')).toEqual(['Dee', 'Bo', 'Cal']);
});

it('sorts by a heading, and turns it round on a second press (Z9 Z10)', () => {
  expect(pressHeading('last-asc', 'name')).toBe('last-desc');
  expect(pressHeading('first-desc', 'name')).toBe('last-asc');
  expect(pressHeading('last-asc', 'col:g:1-2')).toBe('col:g:1-2:desc');
  expect(pressHeading('col:g:1-2:desc', 'col:g:1-2')).toBe('col:g:1-2:asc');
  expect(headingOf('col:g:1-2:asc')).toEqual({ heading: 'col:g:1-2', isUp: true });
});

it('finds a student by name or number (X3)', () => {
  const [dee] = class3;
  expect(['ames', 'DEE', 'dee am', 'N-AMES', 'zed'].map(text => dee && isFound(dee, text))).toEqual([
    true,
    true,
    true,
    true,
    false,
  ]);
});
