// Marking a student's whole row Missing or Excused, or clearing it, and taking the last one back.
import type { BlankStatus } from './blanks.ts';
import { kept } from './changes.ts';
import { fill, isFilled, kindOf, takesStatus, unfill } from './fill.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';

/** What a cell holds that a mark on the row can change. Blank is nothing at all: no score, mark, status or comment. */
export type RowKind = 'blank' | 'missing' | 'excused' | 'late';

const keyOf = (classId: ClassId, studentId: StudentId): string => `row ${classId} ${studentId}`;

/** Of these pieces of work, the ones where the student's cell holds one of these kinds. */
export const readRowCells = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    assessmentIds: readonly AssessmentId[],
    kinds: readonly RowKind[],
  ): readonly AssessmentId[] =>
    assessmentIds.filter(assessmentId => {
      const cell = { classId, studentId, assessmentId };
      const kind = kindOf(cell);
      return kind !== null && kinds.includes(kind) && takesStatus(cell, null);
    }),
);

/** Marks the student's cells on these pieces of work, where they still hold one of these kinds. Null takes the status
 * off. Answers with how many changed. */
export function markRowCells(
  classId: ClassId,
  studentId: StudentId,
  assessmentIds: readonly AssessmentId[],
  kinds: readonly RowKind[],
  status: BlankStatus | null,
): number {
  const cells = readRowCells(classId, studentId, assessmentIds, kinds)
    .map(assessmentId => ({ classId, studentId, assessmentId }))
    .filter(cell => takesStatus(cell, status));
  return fill(classId, keyOf(classId, studentId), cells, status);
}

/** Whether the last marking of this student's row, on this device, is still to be taken back. */
export const hasMarkedRow = kept((classId: ClassId, studentId: StudentId): boolean =>
  isFilled(keyOf(classId, studentId)),
);

/** Takes back the last marking of this student's row, except where a cell has changed since. */
export const unmarkRowCells = (classId: ClassId, studentId: StudentId): void =>
  unfill(classId, keyOf(classId, studentId));
