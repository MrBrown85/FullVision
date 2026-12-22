import { expect, it } from 'vitest';
import type { Student } from '../../../data-api/students.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { FIRST_ORDER, inOrder, nextNameOrder, nextOverallOrder, overallTip, studentButton } from '../model/rowOrder.ts';

function student(firstName: string, lastName: string): Student {
  const name = `${firstName} ${lastName}`;
  const rest = { pronouns: '', number: '', flagged: false, initials: '', colour: '' };
  return { id: toStudentId(name), name, shortName: firstName, firstName, lastName, ...rest };
}
const CLASS = [student('Zoe', 'Adams'), student('Ann', 'Élie'), student('Bo', 'Zed'), student('Al', 'Adams')];
const GRADES: Readonly<Record<string, number | null>> = {
  'Zoe Adams': 2,
  'Ann Élie': 3.4,
  'Bo Zed': null,
  'Al Adams': 2,
};
const names = (order: RowOrder) =>
  inOrder(CLASS, order, ({ name }) => ({ sortsBy: GRADES[name] ?? null })).map(({ name }) => name);

it('orders by last name, then first, with É beside E', () => {
  expect(names(FIRST_ORDER)).toEqual(['Al Adams', 'Zoe Adams', 'Ann Élie', 'Bo Zed']);
  expect(names('lastDown')).toEqual(['Bo Zed', 'Ann Élie', 'Zoe Adams', 'Al Adams']);
  expect(names('firstUp')).toEqual(['Al Adams', 'Ann Élie', 'Bo Zed', 'Zoe Adams']);
  expect(names('firstDown')).toEqual(['Zoe Adams', 'Bo Zed', 'Ann Élie', 'Al Adams']);
});

it('orders by Overall, no grade lowest, and ties by last name both ways', () => {
  expect(names('overallLow')).toEqual(['Bo Zed', 'Al Adams', 'Zoe Adams', 'Ann Élie']);
  expect(names('overallHigh')).toEqual(['Ann Élie', 'Al Adams', 'Zoe Adams', 'Bo Zed']);
});

it('leaves the list it was given as it was', () => {
  names('firstDown');
  expect(CLASS[0]?.name).toBe('Zoe Adams');
});

it('turns through the four name orders, and back to the first from Overall', () => {
  const turned: RowOrder[] = [FIRST_ORDER];
  for (let i = 0; i < 4; i += 1) turned.push(nextNameOrder(turned.at(-1) ?? FIRST_ORDER));
  expect(turned).toEqual(['lastUp', 'lastDown', 'firstUp', 'firstDown', 'lastUp']);
  expect(nextNameOrder('overallHigh')).toBe('lastUp');
  expect([nextOverallOrder('firstUp'), nextOverallOrder('overallLow'), nextOverallOrder('overallHigh')]).toEqual([
    'overallLow',
    'overallHigh',
    'overallLow',
  ]);
});

it('says the order it is in and what a click does', () => {
  expect(studentButton('firstDown')).toEqual({
    order: 'First Name Z–A',
    tip: 'Sorted by First Name Z–A. Click for Last Name A–Z.',
  });
  expect(studentButton('overallLow')).toEqual({ order: '', tip: 'Click to sort by Last Name A–Z.' });
  expect(overallTip('lastUp')).toBe('Click to sort by Overall, lowest first.');
  expect(overallTip('overallHigh')).toBe('Sorted by Overall, highest first. Click for lowest first.');
});
