// The words round a student's name.
import type { Student } from '../../../data-api/students.ts';

/** "G — Autism Spectrum Disorder · IEP Required", under the pointer. Its own tag beside it says IEP alone. */
export const designationTip = ({ code, name, needsIep, isModified }: Student['designations'][number]): string =>
  [`${code} — ${name}`, needsIep && 'IEP Required', isModified && 'Modified Program'].filter(Boolean).join(' · ');

/** The students either side of this one, in the order given. Null at an end. */
export function neighbours<T extends { readonly id: string }>(students: readonly T[], id: string) {
  const at = students.findIndex(student => student.id === id);
  return { before: students[at - 1] ?? null, after: students[at + 1] ?? null };
}
