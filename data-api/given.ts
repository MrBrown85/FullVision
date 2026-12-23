// How often each grade has been returned since the app opened. Undo asks (held.ts): a change made before a Return is not
// taken back after it, so nothing alters what the student was just given.
import type { Cell } from './marks.ts';
import type { StudentId } from './ids.ts';

const times = new Map<string, number>();
const keyOf = ({ classId, assessmentId }: Omit<Cell, 'studentId'>, studentId: StudentId) =>
  [classId, assessmentId, studentId].join('|');

export const timesGiven = (cell: Cell): number => times.get(keyOf(cell, cell.studentId)) ?? 0;

export function noteGiven(work: Omit<Cell, 'studentId'>, students: readonly StudentId[]): void {
  for (const id of students) times.set(keyOf(work, id), (times.get(keyOf(work, id)) ?? 0) + 1);
}
