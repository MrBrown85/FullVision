// The Students tab's words and rules: its boxes, who the table shows and where, and the note beside the search.
import type { ClassState } from '../../../data-api/classes.ts';
import type { StudentDetail, StudentRow } from '../../../data-api/classStudents.ts';
import { NOT_READ } from './words.ts';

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
  /** "3 with designations · 2 ELL", leaving out a count of none. */
  readonly note: string;
  /** The class is known to have no students: the page says how to add them. */
  readonly isEmpty: boolean;
  /** What it says in place of rows. '' when it has some. */
  readonly says: string;
}

/** The table, from every student in order and what is typed in Find a Student. Rows hold their `places`, so one whose
    name is being changed stays under the cursor and in the search. Null places, for a new search or order, or a student
    who joined or left, puts them afresh. */
export function studentTable(
  students: readonly StudentRow[],
  find: string,
  places: Places | null,
  state: ClassState,
): StudentTable {
  const isSame = places?.all.length === students.length && students.every(({ key }) => places.all.includes(key));
  const now = isSame ? places : { all: students.map(keyOf), shown: students.filter(row => has(row, find)).map(keyOf) };
  // Only a class that has loaded is said to have none.
  const isEmpty = !students.length && (state === 'here' || state === 'offline');
  const [designated, ell] = [students.filter(row => row.designations.length), students.filter(row => row.ell)];
  const counts = [designated.length && `${designated.length} with designations`, ell.length && `${ell.length} ELL`];
  return {
    rows: now.shown.flatMap(key => students.find(row => row.key === key) ?? []),
    places: now,
    note: counts.filter(Boolean).join(' · '),
    isEmpty,
    says: now.shown.length ? '' : whyNone(isEmpty, students.length, find, state),
  };
}

function whyNone(isEmpty: boolean, students: number, find: string, state: ClassState): string {
  if (students) return `No students match “${find.trim()}”.`;
  if (isEmpty) return 'No students in this class yet.';
  return state === 'failed' ? NOT_READ.failed : 'Loading this class…';
}

const keyOf = (row: StudentRow): string => row.key;

/** Whether the first, last or preferred name has what was typed in it. */
const has = ({ firstName, lastName, preferred }: StudentRow, typed: string): boolean =>
  `${firstName} ${lastName} ${preferred}`.toLowerCase().includes(typed.trim().toLowerCase());
