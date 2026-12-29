// Marking a piece of work's blank cells Missing or Excused all at once, and taking that back.
import type { BlankStatus } from '../data-api/blanks.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import { fill, isFilled, kindOf, takesStatus, unfill } from './fill.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';

export type { BlankStatus } from '../data-api/blanks.ts';

const keyOf = (classId: ClassId, assessmentId: AssessmentId): string => `blanks ${classId} ${assessmentId}`;

/** Marks each of these students given the work, with no score, mark or status on it. Answers with how many. */
export function markBlankCells(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
  status: BlankStatus,
): number {
  const cells = readGivenTo(classId, assessmentId)
    .filter(id => studentIds.includes(id))
    .map(studentId => ({ classId, studentId, assessmentId }))
    .filter(cell => kindOf(cell) === 'blank' && takesStatus(cell, status));
  return fill(classId, keyOf(classId, assessmentId), cells, status);
}

/** Whether any marked this way, on this device, are still to be taken back. */
export const hasMarkedBlanks = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  isFilled(keyOf(classId, assessmentId)),
);

/** Takes off every mark given this way, except where the cell has changed since. */
export const unmarkBlankCells = (classId: ClassId, assessmentId: AssessmentId): void =>
  unfill(classId, keyOf(classId, assessmentId));
