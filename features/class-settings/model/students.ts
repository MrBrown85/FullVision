// The Students tab's words and rules: its boxes, who the table shows and where, and the note beside the search.
import type { ClassState } from '../../../data-api/classes.ts';
import type { StudentDetail, StudentRow } from '../../../data-api/classStudents.ts';
import { LABELS } from './labels.ts';

/** `says` is what a screen reader hears before the student's name. */
export interface StudentBox {
  readonly id: StudentDetail;
  readonly head: string;
  readonly says: string;
}

const BOXES: readonly StudentBox[] = [
  { id: 'lastName', head: 'Last Name', says: 'Last name' },
  { id: 'firstName', head: 'First Name', says: 'First name' },
  { id: 'preferred', head: 'Preferred', says: 'Preferred name' },
  { id: 'pronouns', head: 'Pronouns', says: 'Pronouns' },
  { id: 'number', head: 'Student Number', says: 'Student number' },
  { id: 'born', head: 'Date of Birth', says: 'Date of birth' },
];

/** A row's boxes, in order. */
export function studentBoxes(): readonly StudentBox[] {
  return BOXES;
}

/** "First name, Rowan Fairweather" */
export function says(what: string, of: StudentRow): string {
  return `${what}, ${of.fullName}`;
}

/** Which rows are in the table and which of them it shows, in order, each by its `key`. */
export interface Places {
  readonly all: readonly string[];
  readonly shown: readonly string[];
}

export interface StudentTable {
  readonly rows: readonly StudentRow[];
  readonly places: Places;
  /** "3 With Designations · 2 ELL", leaving out a count of none. */
  readonly note: string;
  /** The class is known to have no students: the page says how to add them. */
  readonly isEmpty: boolean;
  /** What it says in place of rows. '' when it has some. */
  readonly says: string;
}

/** The table, from every student in order and what is typed in Find a Student. Rows hold their `places`, so one being
    typed in stays under the cursor and in the search; a student who joins goes in where the order has them. Null
    places, for a new search or order, puts them afresh. */
export function studentTable(
  students: readonly StudentRow[],
  find: string,
  places: Places | null,
  state: ClassState,
): StudentTable {
  const now = placed(students, find, places);
  // Only a class that has loaded is said to have none.
  const isEmpty = !students.length && (state === 'here' || state === 'offline');
  const [designated, ell] = [students.filter(row => row.designations.length), students.filter(row => row.ell)];
  const counts = [
    designated.length && `${designated.length} With Designations`,
    ell.length && `${ell.length} ${LABELS.ell}`,
  ];
  return {
    rows: now.shown.flatMap(key => students.find(row => row.key === key) ?? []),
    places: now,
    note: counts.filter(Boolean).join(' · '),
    isEmpty,
    says: now.shown.length ? '' : whyNone(isEmpty, students.length, find, state),
  };
}

function placed(students: readonly StudentRow[], find: string, was: Places | null): Places {
  const order = students.map(keyOf);
  const joined = students.filter(({ key }) => !was?.all.includes(key));
  if (was && !joined.length && was.all.length === order.length) return was;
  const shown = [...(was?.shown ?? []), ...joined.filter(row => has(row, find)).map(keyOf)];
  const all = (was?.all ?? []).filter(key => order.includes(key));
  // Each after the one before them in the order.
  for (const { key } of joined) all.splice(all.indexOf(order[order.indexOf(key) - 1] ?? '') + 1, 0, key);
  return { all, shown: all.filter(key => shown.includes(key)) };
}

function whyNone(isEmpty: boolean, students: number, find: string, state: ClassState): string {
  if (students) return `No students match “${find.trim()}”.`;
  if (isEmpty) return LABELS.noStudents;
  return state === 'failed' ? LABELS.failed : LABELS.loading;
}

const keyOf = (row: StudentRow): string => row.key;

/** Whether the first, last or preferred name has what was typed in it. */
const has = ({ firstName, lastName, preferred }: StudentRow, typed: string): boolean =>
  `${firstName} ${lastName} ${preferred}`.toLowerCase().includes(typed.trim().toLowerCase());
