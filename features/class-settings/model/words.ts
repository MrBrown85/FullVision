// What the class list and the header say of a class.
import type { ClassDetails } from '../../../data-api/classDetails.ts';

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const line = (...parts: readonly (string | false)[]): string => parts.filter(Boolean).join(' · ');

/** Why a class picked here shows nothing. */
export const NOT_READ = {
  offline: 'This class needs a connection to open the first time after the update.',
  failed: 'This class could not be loaded.',
} as const;

/** On its picture: the block when it is short, or the first letters of its name. */
export function classBadge(of: ClassDetails): string {
  const { name, block } = of;
  if (/^[A-Z0-9]{1,2}$/.test(block)) return block;
  const [first = '?', second = ''] = name.split(/\s+/).filter(Boolean);
  return (first.charAt(0) + second.charAt(0)).toUpperCase();
}

/** "Block A · 27 Students". An archived class isn't read until it is picked, so until then it has no count. */
export function classLine(of: ClassDetails): string {
  const { blockLabel, students, archived, problem } = of;
  const waits = problem ? 'Not Loaded' : !archived && 'Loading…';
  const said = students === null ? waits : count(students, 'Student');
  return archived ? line(said, 'Archived') : line(blockLabel, said);
}

export function classHeader(of: ClassDetails, assessments: number, competencies: number): string {
  return line(
    of.blockLabel,
    of.grade && `Grade ${of.grade}`,
    count(of.students ?? 0, 'Student'),
    count(assessments, 'Assessment'),
    count(competencies, 'Competency', 'Competencies'),
  );
}
