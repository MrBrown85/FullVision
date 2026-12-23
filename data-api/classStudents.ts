// Class Settings' Students tab: each student as the table shows them, and what is typed there. Every save goes out as
// the whole class list (saveStudents), which sends only what changed.
import { may } from './access.ts';
import { kept, rowKeyOf } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import { BC_DESIGNATIONS, fullName, getStudents, PRONOUNS_OPTIONS, saveStudents, sortStudents } from './layer.ts';
import type { Designation } from './students.ts';
import { toDesignations } from './students.ts';

const ELL = 'ELL';

/** What is typed about a student, and where the data layer keeps each. */
const TYPED = {
  lastName: 'lastName',
  firstName: 'firstName',
  preferred: 'preferred',
  pronouns: 'pronouns',
  number: 'studentNumber',
  born: 'dateOfBirth',
} as const;
export type StudentDetail = 'lastName' | 'firstName' | 'preferred' | 'pronouns' | 'number' | 'born';
export type StudentSort = 'lastName' | 'firstName';
/** 'not saved': the student is not in the class, or its list can't be read whole. */
export type StudentRefusal = 'not allowed' | 'blank first name' | 'not saved';

export interface StudentRow {
  readonly id: StudentId;
  /** The row's own name, which stays when the server names a new student (rowKeyOf). */
  readonly key: string;
  /** "Rowan Fairweather": the first name, then the last. */
  readonly fullName: string;
  readonly lastName: string;
  readonly firstName: string;
  readonly preferred: string;
  readonly pronouns: string;
  readonly number: string;
  /** The day they were born, as 2012-03-04. '' when not set. */
  readonly born: string;
  /** The Ministry's, in the order they were given. */
  readonly designations: readonly Designation[];
  readonly ell: boolean;
}

export interface StudentChoices {
  /** The Ministry's designations. */
  readonly designations: readonly Designation[];
  /** The listed pronouns. Any other words can be typed. */
  readonly pronouns: readonly string[];
}

/** What a student's boxes offer. */
export const readStudentChoices = kept((): StudentChoices => ({
  designations: toDesignations(Object.keys(BC_DESIGNATIONS)),
  pronouns: PRONOUNS_OPTIONS,
}));

function toRow(row: unknown): StudentRow {
  const student = fieldsOf(row);
  const id = toStudentId(student['id']);
  const codes = listOf(student['designations']);
  const [lastName, firstName] = [textOf(student['lastName']), textOf(student['firstName'])];
  return {
    id,
    key: rowKeyOf(id),
    fullName: fullName({ firstName, lastName }),
    lastName,
    firstName,
    preferred: textOf(student['preferred']),
    pronouns: textOf(student['pronouns']),
    number: textOf(student['studentNumber']),
    born: textOf(student['dateOfBirth']),
    designations: toDesignations(codes.filter(code => code !== ELL)),
    ell: codes.includes(ELL),
  };
}

/** The class's students in the table's order. Withdrawn students are not among them. */
export const readStudentRows = kept((classId: ClassId, order: StudentSort): readonly StudentRow[] =>
  listOf(sortStudents(listOf(getStudents(classId)).filter(isKept), order)).map(toRow),
);

/** A student as the data layer keeps them: an id, and whatever else it holds of them. */
type Kept = Readonly<Record<string, unknown>> & { readonly id: string };
const isKept = (row: unknown): row is Kept => typeof fieldsOf(row)['id'] === 'string';

/** Saves the class list with one student changed. `to` answers why not, or null when there is nothing to save. */
function change(
  classId: ClassId,
  studentId: StudentId,
  to: (student: Kept) => Kept | StudentRefusal | null,
): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const all = listOf(getStudents(classId));
  const students = all.filter(isKept);
  // When studentIdNow is on main (pull request 2977), it takes rowKeyOf's place here.
  const was = students.find(({ id }) => id === studentId || rowKeyOf(id) === studentId);
  // A student left out of the list that is saved is withdrawn.
  if (!was || students.length < all.length) return 'not saved';
  const now = to(was);
  if (now === null || typeof now === 'string') return now;
  // The outbox sends it, and the sync dot says if it can't.
  saveStudents(
    classId,
    students.map(student => (student === was ? now : student)),
  )?.catch(() => {});
  return null;
}

/** Null when it is saved, trimmed, or was the same already. Everything but the first name can be emptied. */
export function saveStudentDetail(
  classId: ClassId,
  studentId: StudentId,
  detail: StudentDetail,
  typed: string,
): StudentRefusal | null {
  const [text, key] = [typed.trim(), TYPED[detail]];
  return change(classId, studentId, was => {
    if (text === textOf(was[key])) return null;
    if (detail === 'firstName' && !text) return 'blank first name';
    const now = { ...was, [key]: text };
    if (detail !== 'firstName' && detail !== 'lastName') return now;
    return { ...now, sortName: `${textOf(now['lastName'])} ${textOf(now['firstName'])}`.trim() };
  });
}

/** Gives a student a designation or a language support, or takes it away. One they have is not given twice. */
export const setDesignation = (
  classId: ClassId,
  studentId: StudentId,
  code: string,
  has: boolean,
): StudentRefusal | null =>
  change(classId, studentId, ({ designation: old, ...was }) => {
    const others = listOf(was['designations']).filter(each => each !== code);
    const now = { ...was, designations: has ? [...others, code] : others };
    // As today: the tick for ELL leaves the old single designation where it is, and the chips drop it.
    return code === ELL && old !== undefined ? { ...now, designation: old } : now;
  });
