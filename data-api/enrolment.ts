// Who is in a class: adding a student, withdrawing one and putting one back. Deleting one for good is not here:
// it waits for Colin's review.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { StudentRefusal } from './classStudents.ts';
import type { ClassId, StudentId } from './ids.ts';
import { studentIdNow, toStudentId } from './ids.ts';
import './layer.ts';
import { courseToday } from '../shared/data.ts';
import { getStudents, saveStudents } from '../shared/data-roster.ts';
import { fullName, uid } from '../shared/data-utilities.ts';
import { getWithdrawnStudents, reenrolStudent, withdrawStudent } from '../shared/data-withdrawn.ts';

/** What Add Student asks. Only the first name is needed. */
export interface NewStudent {
  readonly firstName: string;
  readonly lastName: string;
  readonly preferred: string;
  readonly pronouns: string;
  readonly number: string;
  /** As 2012-03-04, or ''. */
  readonly born: string;
  /** The Ministry's codes, and ELL. */
  readonly codes: readonly string[];
}

/** A new row for the class list, under an id of this device's own until the server names it. */
export function rowOf(classId: ClassId, typed: NewStudent) {
  const [firstName, lastName] = [typed.firstName.trim(), typed.lastName.trim()];
  return {
    id: uid(),
    firstName,
    lastName,
    preferred: typed.preferred.trim(),
    pronouns: typed.pronouns.trim(),
    studentNumber: typed.number.trim(),
    dateOfBirth: typed.born,
    email: '',
    designations: [...typed.codes],
    attendance: [],
    sortName: `${lastName} ${firstName}`.trim(),
    enrolledDate: courseToday(classId),
  };
}

/** Null when the student is in the class. */
export function addStudent(classId: ClassId, typed: NewStudent): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  if (!typed.firstName.trim()) return 'blank first name';
  // The outbox sends it, and the sync dot says if it can't.
  saveStudents(classId, [...listOf(getStudents(classId)).map(fieldsOf), rowOf(classId, typed)])?.catch(() => {});
  return null;
}

export interface Withdrawn {
  readonly id: StudentId;
  /** "Rowan Fairweather" */
  readonly name: string;
  readonly number: string;
  /** When, as the server or this device wrote it. '' when not known. */
  readonly when: string;
}

/** The latest first. */
export const readWithdrawn = kept((classId: ClassId): readonly Withdrawn[] =>
  listOf(getWithdrawnStudents(classId)).flatMap(entry => {
    const { student, withdrawnAt } = fieldsOf(entry);
    const { id, firstName, lastName, studentNumber } = fieldsOf(student);
    if (!id) return [];
    const name = fullName({ firstName: textOf(firstName), lastName: textOf(lastName) });
    return { id: toStudentId(id), name, number: textOf(studentNumber), when: textOf(withdrawnAt) };
  }),
);

/** They leave every list and average, and everything of theirs is kept. False when it was refused. */
export const withdraw = (classId: ClassId, studentId: StudentId): boolean =>
  may(classId, 'manage') && withdrawStudent(classId, studentIdNow(studentId)) !== null;

/** Back where they were, with every score. */
export const reenrol = (classId: ClassId, studentId: StudentId): boolean =>
  may(classId, 'manage') && reenrolStudent(classId, studentIdNow(studentId));
