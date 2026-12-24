// Whose reports print, and whose is on screen.
import type { StudentId } from '../../../data-api/ids.ts';

/** Null is everyone, so a student added later is in too. */
export type Picks = readonly StudentId[] | null;

export const pickedOf = <T extends { readonly id: StudentId }>(students: readonly T[], picks: Picks): readonly T[] =>
  picks ? students.filter(({ id }) => picks.includes(id)) : students;

/** Ticks a student, or takes the tick off. With the last one ticked it is everyone again. */
export function ticked(all: readonly StudentId[], picks: Picks, id: StudentId): Picks {
  const now = picks ?? all;
  const next = now.includes(id) ? now.filter(each => each !== id) : [...now, id];
  return all.every(each => next.includes(each)) ? null : next;
}

/** "All Students (27)", "3 of 27 Students", one student's name, or "No Students Selected". */
export function picksName(
  students: readonly { readonly id: StudentId; readonly name: string }[],
  picks: Picks,
): string {
  const picked = pickedOf(students, picks);
  if (!picks) return `All Students (${students.length})`;
  if (!picked.length) return 'No Students Selected';
  return picked.length === 1 ? (picked[0]?.name ?? '') : `${picked.length} of ${students.length} Students`;
}

/** Whose report Previous or Next opens, null at either end. `listed`: the class list as it stands, searched and sorted.
 * With several picked only those are stepped through. One the search hides still has their place. */
export function beside(
  listed: readonly StudentId[],
  shown: StudentId | null,
  picks: Picks,
  found: readonly StudentId[] | null,
  by: 1 | -1,
): StudentId | null {
  const isStop = (id: StudentId) =>
    (!found || found.includes(id)) && (!picks || picks.length < 2 || picks.includes(id));
  const at = shown ? listed.indexOf(shown) : -1;
  if (by > 0) return listed.slice(at + 1).find(isStop) ?? null;
  return (
    listed
      .slice(0, at < 0 ? listed.length : at)
      .filter(isStop)
      .at(-1) ?? null
  );
}
