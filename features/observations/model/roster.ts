// The class list beside Observations: how long since each student was last observed, in place of a grade.
import { readClassObservations, readMayHaveOlder, readToday } from '../../../data-api/classObservations.ts';
import { kept } from '../../../data-api/changes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';

/** Three weeks. */
const OVERDUE = 21;

const DOOR = { readClassObservations, readClassState, readMayHaveOlder, readStudents, readToday };

export interface LastObserved {
  readonly studentId: StudentId;
  /** "Today", "12d" or "None". '' says nothing. */
  readonly text: string;
  readonly tip: string;
  readonly isOverdue: boolean;
}

function wordsFor(days: number): Pick<LastObserved, 'text' | 'tip'> {
  if (days === 0) return { text: 'Today', tip: 'Last observed today' };
  return { text: `${days}d`, tip: days === 1 ? 'Last observed yesterday' : `Last observed ${days} days ago` };
}

/** Everyone in the class. Nobody is overdue in a class with no observations at all, and nobody is said to have none while
 * some may still be on their way. */
export function lastObserved(classId: ClassId, door = DOOR): readonly LastObserved[] {
  const last = new Map<StudentId, string>();
  for (const { studentId, day } of door.readClassObservations(classId))
    if (day > (last.get(studentId) ?? '')) last.set(studentId, day);
  const students = door.readStudents(classId, 'lastName');
  const isBegun = students.some(({ id }) => last.has(id));
  const isAllHere = door.readClassState(classId) === 'here' && !door.readMayHaveOlder(classId);
  const today = Date.parse(door.readToday(classId));
  return students.map(({ id: studentId }) => {
    const day = last.get(studentId);
    if (!day) {
      const isNone = isBegun && isAllHere;
      return { studentId, text: isNone ? 'None' : '', tip: isNone ? 'Not observed yet' : '', isOverdue: isNone };
    }
    const days = Math.max(0, Math.round((today - Date.parse(day)) / 86_400_000));
    return { studentId, ...wordsFor(days), isOverdue: days >= OVERDUE };
  });
}

export const readLastObserved = kept((classId: ClassId): readonly LastObserved[] => lastObserved(classId));
