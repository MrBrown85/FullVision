// The order the Dashboard's students are in, and who a search and Show let through.
import type { ColumnLevel, ClassColumn } from '../../../data-api/classColumns.ts';
import type { Student } from '../../../data-api/students.ts';

/** 'last-asc', 'first-desc', 'overall-desc', 'flagged', 'obs:asc', or a column by its key: 'col:g:12:desc'. */
export type Sort = string;

export const FIRST_SORT: Sort = 'last-asc';

export interface SortChoice {
  readonly id: Sort;
  readonly name: string;
}

const SORTS: readonly SortChoice[] = [
  { id: 'last-asc', name: 'Last Name A→Z' },
  { id: 'last-desc', name: 'Last Name Z→A' },
  { id: 'first-asc', name: 'First Name A→Z' },
  { id: 'first-desc', name: 'First Name Z→A' },
  { id: 'overall-desc', name: 'Overall High→Low' },
  { id: 'overall-asc', name: 'Overall Low→High' },
  { id: 'flagged', name: 'Flagged First' },
];

/** A heading of the grid, and which way it is sorted. */
export interface HeadingSort {
  readonly heading: string;
  readonly isUp: boolean;
}

/** The heading a sort belongs to: 'name', 'overall', 'obs' or 'col:<key>'. Null for one only the menu has. */
export function headingOf(sort: Sort): HeadingSort | null {
  const [, start = '', way] = /^(.+)[-:](asc|desc)$/.exec(sort) ?? [];
  const heading = start === 'last' ? 'name' : start;
  return !way || start === 'first' ? null : { heading, isUp: way === 'asc' };
}

/** A press on a heading: names A→Z, the rest highest or longest ago first, and a second press turns it round. */
export function pressHeading(sort: Sort, heading: string): Sort {
  const now = headingOf(sort);
  const isUp = now?.heading === heading ? !now.isUp : heading === 'name';
  const start = heading === 'name' ? 'last-' : heading === 'overall' ? 'overall-' : `${heading}:`;
  return start + (isUp ? 'asc' : 'desc');
}

/** The menu's lines. A heading it has none for is given one while it is the order. */
export function sortChoices(sort: Sort, columns: readonly ClassColumn[]): readonly SortChoice[] {
  const now = headingOf(sort);
  if (!now || SORTS.some(({ id }) => id === sort)) return SORTS;
  if (now.heading === 'obs')
    return [{ id: sort, name: `Last Observed, ${now.isUp ? 'Most Recent' : 'Longest Ago'} First` }, ...SORTS];
  const column = columns.find(({ key }) => `col:${key}` === now.heading);
  return column ? [{ id: sort, name: `${column.name} ${now.isUp ? 'Low→High' : 'High→Low'}` }, ...SORTS] : SORTS;
}

/** What the order goes by, for one student. */
export interface SortFacts {
  readonly overall: (student: Student) => number | null;
  readonly levels: (student: Student) => readonly ColumnLevel[];
  /** Days since they were last observed. */
  readonly days: (student: Student) => number | null;
}

/** What a student is placed by. Null goes last, either way. */
function figureFor(sort: HeadingSort, columns: readonly ClassColumn[], facts: SortFacts) {
  if (sort.heading === 'overall') return facts.overall;
  if (sort.heading === 'obs') return (student: Student) => facts.days(student) ?? Infinity;
  const at = columns.findIndex(({ key }) => `col:${key}` === sort.heading);
  return (student: Student) => facts.levels(student)[at]?.value || null;
}

/** `students` come by last name, `byFirst` by first name. A tie keeps last-name order. */
export function inOrder(
  students: readonly Student[],
  byFirst: readonly Student[],
  sort: Sort,
  columns: readonly ClassColumn[],
  facts: SortFacts,
): readonly Student[] {
  if (sort === 'flagged') return [...students].sort((a, b) => Number(b.flagged) - Number(a.flagged));
  if (sort.startsWith('first-')) return sort === 'first-asc' ? byFirst : [...byFirst].reverse();
  const by = headingOf(sort);
  if (!by || by.heading === 'name') return by?.isUp === false ? [...students].reverse() : students;
  const figure = figureFor(by, columns, facts);
  const placed = students.map(student => ({ student, at: figure(student) }));
  const way = by.isUp ? 1 : -1;
  return placed
    .sort((a, b) => {
      if (a.at === b.at) return 0;
      if (a.at === null) return 1;
      return b.at === null ? -1 : (a.at - b.at) * way;
    })
    .map(({ student }) => student);
}

/** By the name shown, the first or last name, or the student number. */
export function isFound({ name, firstName, lastName, number }: Student, search: string): boolean {
  const wanted = search.trim().toLowerCase();
  return [name, firstName, lastName, number].some(each => each.toLowerCase().includes(wanted));
}
