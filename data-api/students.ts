import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import { displayName, displayNameFirst, getStudents, sortStudents } from './layer.ts';

export interface Student {
  readonly id: StudentId;
  /** "Teddy Okafor": the preferred name, then the last name. */
  readonly name: string;
  readonly shortName: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly pronouns: string;
}

export type StudentOrder = 'lastName' | 'firstName' | 'proficiency';

function toStudent(row: unknown): Student {
  const student = fieldsOf(row);
  const firstName = textOf(student['firstName']);
  const lastName = textOf(student['lastName']);
  const names = { firstName, lastName, preferred: textOf(student['preferred']) };
  return {
    id: toStudentId(student['id']),
    name: textOf(displayName(names)),
    shortName: textOf(displayNameFirst(names)),
    firstName,
    lastName,
    pronouns: textOf(student['pronouns']),
  };
}

export const readStudents = kept((classId: ClassId, order: StudentOrder): readonly Student[] =>
  listOf(sortStudents([...listOf(getStudents(classId))], order, classId)).map(toStudent),
);
