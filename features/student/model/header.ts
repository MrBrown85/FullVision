// The words round a student's name.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Designation, Student } from '../../../data-api/students.ts';

/** "G — Autism Spectrum Disorder · IEP Required", under the pointer. Its own tag beside it says IEP alone. */
export function designationTip(of: Designation): string {
  const full = `${of.code} — ${of.name}`;
  return [full, of.needsIep && 'IEP Required', of.isModified && 'Modified Program'].filter(Boolean).join(' · ');
}

/** The students either side of one, in the order given. Null at an end. */
interface Neighbours {
  readonly before: Student | null;
  readonly after: Student | null;
}

export function neighbours(students: readonly Student[], id: StudentId): Neighbours {
  const at = students.findIndex(student => student.id === id);
  return { before: students[at - 1] ?? null, after: students[at + 1] ?? null };
}
