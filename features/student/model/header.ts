// The words round a student's name.
import type { StudentHeader } from '../../../data-api/studentPage.ts';

type Designation = StudentHeader['designations'][number];

/** "G — Autism Spectrum Disorder · IEP Required", under the pointer. */
export const designationTip = ({ code, name, needsIep, isModified }: Designation): string =>
  [`${code} — ${name}`, needsIep && 'IEP Required', isModified && 'Modified Program'].filter(Boolean).join(' · ');

/** The students either side of this one, in the order given. Null at an end. */
export function neighbours<T extends { readonly id: string }>(students: readonly T[], id: string) {
  const at = students.findIndex(student => student.id === id);
  return { before: students[at - 1] ?? null, after: students[at + 1] ?? null };
}
