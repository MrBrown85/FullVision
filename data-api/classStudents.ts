// Class Settings' Students tab: each student as the table shows them, and what is typed there or in Add Student. Every
// save goes out as the whole class list (saveStudents), which sends only what changed. A student added here has a local
// id until the server names them, and the data layer holds back whatever waits on that (shared/data-roster.ts).
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import {
  BC_DESIGNATIONS,
  courseToday,
  fullName,
  getStudents,
  PRONOUNS_OPTIONS,
  saveStudents,
  sortStudents,
  SUPPORT_FLAGS,
  uid,
} from './layer.ts';

/** A Ministry designation, or a language support. */
export interface Designation {
  readonly code: string;
  readonly name: string;
  /** What it means, for a tip. */
  readonly about: string;
  readonly iep: boolean;
  readonly modified: boolean;
}

const toDesignations = (all: unknown): readonly Designation[] =>
  Object.entries(fieldsOf(all)).map(([code, row]) => {
    const { name, desc, iep, modified } = fieldsOf(row);
    return { code, name: textOf(name), about: textOf(desc), iep: Boolean(iep), modified: Boolean(modified) };
  });

export const DESIGNATIONS = toDesignations(BC_DESIGNATIONS);
/** Kept with the designations, and never one of them. */
export const SUPPORTS = toDesignations(SUPPORT_FLAGS);
/** The listed pronouns. Any other words can be typed. */
export const PRONOUNS: readonly string[] = PRONOUNS_OPTIONS;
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
export type StudentDetail = keyof typeof TYPED;
export type StudentOrder = 'lastName' | 'firstName';
export type StudentRefusal = 'not allowed' | 'blank first name';

export interface StudentRow {
  readonly id: StudentId;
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

function toRow(row: unknown): StudentRow {
  const student = fieldsOf(row);
  const codes = listOf(student['designations']);
  const [lastName, firstName] = [textOf(student['lastName']), textOf(student['firstName'])];
  return {
    id: toStudentId(student['id']),
    fullName: fullName({ firstName, lastName }),
    lastName,
    firstName,
    preferred: textOf(student['preferred']),
    pronouns: textOf(student['pronouns']),
    number: textOf(student['studentNumber']),
    born: textOf(student['dateOfBirth']),
    designations: codes.flatMap(code => DESIGNATIONS.find(each => each.code === code) ?? []),
    ell: codes.includes(ELL),
  };
}

/** The class's students in the table's order. Withdrawn students are not among them. */
export const readStudentRows = kept((classId: ClassId, order: StudentOrder): readonly StudentRow[] =>
  listOf(sortStudents([...keptStudents(classId)], order)).map(toRow),
);

/** A student as the data layer keeps them: an id, and whatever else it holds of them. */
type Kept = Readonly<Record<string, unknown>> & { readonly id: string };

const isKept = (row: unknown): row is Kept => typeof fieldsOf(row)['id'] === 'string';
const keptStudents = (classId: ClassId): readonly Kept[] => listOf(getStudents(classId)).filter(isKept);
const sortName = (lastName: unknown, firstName: unknown): string => `${textOf(lastName)} ${textOf(firstName)}`.trim();

function save(classId: ClassId, students: readonly Kept[]): void {
  // The outbox sends it, and the sync dot says if it can't.
  saveStudents(classId, [...students])?.catch(() => {});
}

/** Saves the class list with one student changed. */
const change = (classId: ClassId, studentId: StudentId, to: (student: Kept) => Kept): void =>
  save(
    classId,
    keptStudents(classId).map(student => (student.id === studentId ? to(student) : student)),
  );

/** Null when it is saved, trimmed, or was the same already. Everything but the first name can be emptied. */
export function saveStudentDetail(
  classId: ClassId,
  studentId: StudentId,
  detail: StudentDetail,
  typed: string,
): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const [text, key] = [typed.trim(), TYPED[detail]];
  const student = keptStudents(classId).find(({ id }) => id === studentId);
  if (!student || text === textOf(student[key])) return null;
  if (detail === 'firstName' && !text) return 'blank first name';
  const isName = detail === 'firstName' || detail === 'lastName';
  change(classId, studentId, was => {
    const now = { ...was, [key]: text };
    return isName ? { ...now, sortName: sortName(now['lastName'], now['firstName']) } : now;
  });
  return null;
}

/** Gives a student a designation or a language support, or takes it away. One they have is not given twice. */
export function setDesignation(classId: ClassId, studentId: StudentId, code: string, has: boolean): void {
  if (!may(classId, 'manage')) return;
  change(classId, studentId, ({ designation: old, ...was }) => {
    const others = listOf(was['designations']).filter(each => each !== code);
    const now = { ...was, designations: has ? [...others, code] : others };
    // As today: the tick for ELL leaves the old single designation where it is, and the chips drop it.
    return code === ELL && old !== undefined ? { ...now, designation: old } : now;
  });
}

/** A student as Add Student takes them. */
export interface NewStudent {
  readonly firstName: string;
  readonly lastName: string;
  readonly preferred: string;
  readonly pronouns: string;
  readonly number: string;
  readonly born: string;
  /** Codes of `DESIGNATIONS` and `SUPPORTS`. */
  readonly designations: readonly string[];
}

/** Adds a student to the class, enrolled today by the class's own day. Null when they are added. */
export function addStudent(classId: ClassId, typed: NewStudent): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const firstName = typed.firstName.trim();
  if (!firstName) return 'blank first name';
  const lastName = typed.lastName.trim();
  const student: Kept = {
    id: uid(),
    firstName,
    lastName,
    preferred: typed.preferred.trim(),
    pronouns: typed.pronouns.trim(),
    studentNumber: typed.number.trim(),
    dateOfBirth: typed.born.trim(),
    email: '',
    designations: [...DESIGNATIONS, ...SUPPORTS]
      .map(({ code }) => code)
      .filter(code => typed.designations.includes(code)),
    attendance: [],
    sortName: sortName(lastName, firstName),
    enrolledDate: courseToday(classId),
  };
  save(classId, [...keptStudents(classId), student]);
  return null;
}
