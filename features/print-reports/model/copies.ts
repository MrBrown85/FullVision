// Whose report a printed copy shows. It is always the student the page names, or everyone the copy has.
import type { StudentId } from '../../../data-api/ids.ts';

interface Printed {
  readonly students: readonly { readonly studentId: StudentId }[];
}

export const isIn = ({ students }: Printed, id: StudentId | null): boolean =>
  students.some(({ studentId }) => studentId === id);

/** Whom a copy opens on: the student on screen, else its first who is picked, else its first in the class. Null when all of
 * them have left the class, and then only Everyone can show it. */
export function openOn(
  copy: Printed,
  shown: StudentId | null,
  picked: readonly StudentId[],
  inClass: readonly StudentId[],
): StudentId | null {
  if (shown && isIn(copy, shown)) return shown;
  const firstOf = (ids: readonly StudentId[]) => copy.students.find(({ studentId }) => ids.includes(studentId));
  return (firstOf(picked) ?? firstOf(inClass))?.studentId ?? null;
}
