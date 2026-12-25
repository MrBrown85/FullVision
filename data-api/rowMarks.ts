// Marking a student's whole row Missing or Excused, or clearing it, and taking the last one back.
import { may } from './access.ts';
import type { BlankStatus } from './blanks.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { getSaveProblem } from '../shared/data-sync-status.ts';
import { markRow, rowCells, rowMarked, rowStands, unmarkRow } from '../shared/row-marks.ts';
import { forget, remember } from './undo.ts';

const keyOf = (classId: ClassId, studentId: StudentId) => `row ${classId} ${studentId}`;

/** What a cell holds that a mark on the row can change. Blank is nothing at all: no score, mark, status or comment. */
export type RowKind = 'blank' | 'missing' | 'excused' | 'late';

const cellsOf = (
  classId: ClassId,
  studentId: StudentId,
  assessmentIds: readonly AssessmentId[],
  kinds: readonly RowKind[],
): readonly AssessmentId[] =>
  rowCells(classId, studentId, assessmentIds, kinds)
    .map(({ id }: { id: unknown }) => toAssessmentId(id))
    // Work not given to them has no blank to mark. A mark already there can still come off.
    .filter(
      (id: AssessmentId) =>
        readGivenTo(classId, id).includes(studentId) || rowCells(classId, studentId, [id], ['blank']).length === 0,
    );

/** Of these pieces of work, the ones where the student's cell holds one of these kinds. */
export const readRowCells = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    assessmentIds: readonly AssessmentId[],
    kinds: readonly RowKind[],
  ): readonly AssessmentId[] => cellsOf(classId, studentId, assessmentIds, kinds),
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
  if (!may(classId, 'edit')) return 0;
  const cells = cellsOf(classId, studentId, assessmentIds, kinds);
  const changes = markRow(classId, studentId, cells, status && (status === 'missing' ? 'NS' : 'EXC'));
  if (!changes.length || getSaveProblem()) return 0;
  remember({
    classId,
    cell: null,
    key: keyOf(classId, studentId),
    stands: () => may(classId, 'edit') && rowStands(classId, studentId, changes),
    takeBack: () => {
      unmarkRow(classId, studentId, changes);
      const back = changes.map(change => ({ ...change, now: change.was }));
      return () => rowStands(classId, studentId, back) && markRowCells(classId, studentId, cells, kinds, status) > 0;
    },
  });
  return changes.length;
}

/** Whether the last marking of this student's row, on this device, is still to be taken back. */
export const hasMarkedRow = kept((classId: ClassId, studentId: StudentId): boolean =>
  Boolean(rowMarked(classId, studentId).length),
);

/** Takes back the last marking of this student's row, except where a cell has changed since. */
export function unmarkRowCells(classId: ClassId, studentId: StudentId): void {
  if (!may(classId, 'edit')) return;
  unmarkRow(classId, studentId, rowMarked(classId, studentId));
  forget(keyOf(classId, studentId));
}
