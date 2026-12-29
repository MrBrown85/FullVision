// Who is in a class: adding a student, withdrawing one and putting one back.
import type { NewStudent, Withdrawn } from '../data-api/enrolment.ts';
import { fullName } from '../shared/data-utilities.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { StudentRefusal } from './classStudents.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export type { NewStudent, Withdrawn } from '../data-api/enrolment.ts';

/** What Add Student asks, as the layer keeps it. */
export const newRow = ({ firstName, lastName, preferred, pronouns, number, born, codes }: NewStudent) => ({
  firstName: firstName.trim(),
  lastName: lastName.trim(),
  preferred: preferred.trim(),
  pronouns: pronouns.trim(),
  schoolNumber: number.trim(),
  born: born || null,
  designations: [...codes],
});

/** Null when the student is in the class. */
export function addStudent(classId: ClassId, typed: NewStudent): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  return layer().students.add(classId, [newRow(typed)]) ? null : 'blank first name';
}

/** The latest first. */
export const readWithdrawn = kept((classId: ClassId): readonly Withdrawn[] =>
  layer()
    .students.withdrawn(classId)
    .map(row => ({ id: row.id, name: fullName(row), number: row.schoolNumber, when: row.withdrawnAt ?? '' })),
);

/** They leave every list and average, and everything of theirs is kept. False when it was refused. */
export function withdraw(classId: ClassId, studentId: StudentId): boolean {
  const isHere = layer()
    .students.list(classId)
    .some(({ id }) => id === studentId);
  if (!may(classId, 'manage') || !isHere) return false;
  layer().students.withdraw(classId, [studentId]);
  return true;
}

/** Back where they were, with every score. */
export function reenrol(classId: ClassId, studentId: StudentId): boolean {
  if (!may(classId, 'manage') || !readWithdrawn(classId).some(({ id }) => id === studentId)) return false;
  layer().students.reEnrol(classId, [studentId]);
  return true;
}
