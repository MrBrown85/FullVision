// The Students tab's words and rules: its boxes, who the table shows and where, and the note beside the search.
import { may } from '../../../data-api/access.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { StudentDetail, StudentRefusal, StudentRow, StudentSort } from '../../../data-api/classStudents.ts';
import { readDesignations, readStudentRows } from '../../../data-api/classStudents.ts';
import type { NewStudent } from '../../../data-api/enrolment.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Designation } from '../../../data-api/students.ts';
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

export interface StudentsTab {
  readonly shows: 'not loaded' | 'add students' | 'table';
  readonly canChange: boolean;
  readonly rows: readonly StudentRow[];
  readonly places: Places;
  /** "3 With Designations · 2 ELL", leaving out a count of none. */
  readonly note: string;
  /** What it says in place of rows. '' when it has some. */
  readonly says: string;
}

/** All the tab shows, for what is typed in Find a Student. Rows hold their places (`all`, `shown`: the last answer's),
    so one being typed in stays under the cursor and in the search; a student who joins goes in where the order has
    them. Empty places, for a new search or order, puts them afresh. */
export const readStudentTab = kept(
  (classId: ClassId, order: StudentSort, all: readonly string[], shown: readonly string[], find: string): StudentsTab =>
    studentTab(readStudentRows(classId, order), find, { all, shown }, readClassState(classId), may(classId, 'manage')),
);

export function studentTab(
  students: readonly StudentRow[],
  find: string,
  was: Places,
  state: ClassState,
  canChange: boolean,
): StudentsTab {
  const places = placed(students, find, was);
  // Only a class that has loaded is said to have none.
  const isEmpty = !students.length && (state === 'here' || state === 'offline');
  const [designated, ell] = [students.filter(row => row.designations.length), students.filter(row => row.ell)];
  const counts = [
    designated.length && `${designated.length} With Designations`,
    ell.length && `${ell.length} ${LABELS.ell}`,
  ];
  const instead = isEmpty && canChange ? 'add students' : 'table';
  const isLost = !students.length && state === 'failed';
  const none = isEmpty ? LABELS.noStudents : isLost ? LABELS.failed : LABELS.loading;
  return {
    shows: isLost ? 'not loaded' : instead,
    canChange,
    rows: places.shown.flatMap(key => students.find(row => row.key === key) ?? []),
    places,
    note: counts.filter(Boolean).join(' · '),
    says: places.shown.length ? '' : students.length ? `No students match “${find.trim()}”.` : none,
  };
}

function placed(students: readonly StudentRow[], find: string, was: Places): Places {
  const order = students.map(keyOf);
  const joined = students.filter(({ key }) => !was.all.includes(key));
  const all = was.all.filter(key => order.includes(key));
  if (!joined.length && all.length === was.all.length) return was;
  const shown = [...was.shown, ...joined.filter(row => has(row, find)).map(keyOf)];
  // Each after the one before them in the order.
  for (const { key } of joined) all.splice(all.indexOf(order[order.indexOf(key) - 1] ?? '') + 1, 0, key);
  return { all, shown: all.filter(key => shown.includes(key)) };
}

export interface DesignationCell {
  /** The ones + offers. */
  readonly others: readonly Designation[];
  readonly needsIep: boolean;
  readonly isModified: boolean;
}

export function designationCell(of: StudentRow): DesignationCell {
  const has = of.designations;
  return {
    others: readDesignations().filter(({ code }) => !has.some(each => each.code === code)),
    needsIep: has.some(({ needsIep }) => needsIep),
    isModified: has.some(({ isModified }) => isModified),
  };
}

/** A box, or 'given' for a designation or English Language Learner. Written out in full, for Swift. */
export type StudentChange = 'lastName' | 'firstName' | 'preferred' | 'pronouns' | 'number' | 'born' | 'given';

/** A change to a student that was refused. */
export interface Refused {
  readonly what: StudentChange;
  readonly reason: StudentRefusal;
  /** What was saved then. */
  readonly over: string;
}

const savedIn = (row: StudentRow, what: StudentChange): string => (what === 'given' ? '' : row[what]);

/** A row's refusals after another try. Null: it saved, or nothing in the box is left to save. */
export function refusalsAfter(
  refusals: readonly Refused[],
  row: StudentRow,
  what: StudentChange,
  reason: StudentRefusal | null,
): readonly Refused[] {
  const others = refusals.filter(each => each.what !== what && each.what !== 'given');
  return reason ? [...others, { what, reason, over: savedIn(row, what) }] : others;
}

/** A row's refusals as the row is now. Another device's change to a box takes the place of what was typed in it, so its
    refusal is dropped, for good: keep this answer. The same list when none is. */
export function refusalsLeft(refusals: readonly Refused[], row: StudentRow): readonly Refused[] {
  const left = refusals.filter(({ what, over }) => over === savedIn(row, what));
  return left.length === refusals.length ? refusals : left;
}

/** What a row says when changes to it were refused. '' when none was. */
export function refusalSays(reasons: readonly StudentRefusal[]): string {
  if (!reasons.length) return '';
  return reasons.every(reason => reason === 'blank first name') ? LABELS.needsFirstName : LABELS.notSaved;
}

const keyOf = (row: StudentRow): string => row.key;

/** Whether the first, last or preferred name has what was typed in it. */
const has = ({ firstName, lastName, preferred }: StudentRow, typed: string): boolean =>
  `${firstName} ${lastName} ${preferred}`.toLowerCase().includes(typed.trim().toLowerCase());

/** Add Student's form, empty. */
export const NO_STUDENT: NewStudent = {
  firstName: '',
  lastName: '',
  preferred: '',
  pronouns: '',
  number: '',
  born: '',
  codes: [],
};

export const isBlankStudent = ({ codes, ...words }: NewStudent): boolean =>
  !codes.length && Object.values(words).every(word => !word.trim());

/** After Save and Add Another. */
export function addedSays(added: NewStudent): string {
  const { preferred, firstName, lastName } = added;
  const name = `${preferred.trim() || firstName.trim()} ${lastName.trim()}`.trim();
  return `Added ${name}. Type the next student, or press Escape to close.`;
}
