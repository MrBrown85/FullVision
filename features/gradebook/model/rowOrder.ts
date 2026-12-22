// The order of the Gradebook's rows, and what its Student and Overall buttons do and say.
import type { Overall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';

export type RowOrder = 'lastUp' | 'lastDown' | 'firstUp' | 'firstDown' | 'overallLow' | 'overallHigh';

/** The order the page opens in. */
export const FIRST_ORDER: RowOrder = 'lastUp';

const NAME_ORDERS = ['lastUp', 'lastDown', 'firstUp', 'firstDown'] as const;
type NameOrder = (typeof NAME_ORDERS)[number];

const NAME_WORDS: Readonly<Record<NameOrder, string>> = {
  lastUp: 'Last Name A–Z',
  lastDown: 'Last Name Z–A',
  firstUp: 'First Name A–Z',
  firstDown: 'First Name Z–A',
};

const nameOrder = (order: RowOrder): NameOrder | null => NAME_ORDERS.find(name => name === order) ?? null;

/** The Student button turns through four orders. From Overall it goes back to the first. */
export function nextNameOrder(order: RowOrder): NameOrder {
  const now = nameOrder(order);
  return (now && NAME_ORDERS[NAME_ORDERS.indexOf(now) + 1]) ?? 'lastUp';
}

/** The Overall button: lowest first, then highest. */
export const nextOverallOrder = (order: RowOrder): RowOrder => (order === 'overallLow' ? 'overallHigh' : 'overallLow');

export interface SortButton {
  /** The order beside "Student"; '' while Overall sorts. */
  readonly order: string;
  readonly tip: string;
}

export function studentButton(order: RowOrder): SortButton {
  const now = nameOrder(order);
  const next = NAME_WORDS[nextNameOrder(order)];
  if (!now) return { order: '', tip: `Click to sort by ${next}.` };
  return { order: NAME_WORDS[now], tip: `Sorted by ${NAME_WORDS[now]}. Click for ${next}.` };
}

export function overallTip(order: RowOrder): string {
  if (order === 'overallLow') return 'Sorted by Overall, lowest first. Click for highest first.';
  if (order === 'overallHigh') return 'Sorted by Overall, highest first. Click for lowest first.';
  return 'Click to sort by Overall, lowest first.';
}

const byLast = (a: Student, b: Student): number =>
  a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);
const byFirst = (a: Student, b: Student): number =>
  a.firstName.localeCompare(b.firstName) || a.lastName.localeCompare(b.lastName);

/** The rows in `order`. A student with no grade yet counts as the lowest. Ties keep last-name order. */
export function inOrder(
  students: readonly Student[],
  order: RowOrder,
  overallOf: (student: Student) => Pick<Overall, 'sortsBy'>,
): readonly Student[] {
  const rows = [...students].sort(byLast);
  if (order === 'lastUp') return rows;
  if (order === 'lastDown') return rows.sort((a, b) => byLast(b, a));
  if (order === 'firstUp') return rows.sort(byFirst);
  if (order === 'firstDown') return rows.sort((a, b) => byFirst(b, a));
  const grades = new Map(rows.map(student => [student.id, overallOf(student).sortsBy ?? 0]));
  const difference = (a: Student, b: Student): number => (grades.get(a.id) ?? 0) - (grades.get(b.id) ?? 0);
  return rows.sort(order === 'overallLow' ? difference : (a, b) => difference(b, a));
}
