// Which rows of a pair's or group's work are each student's own (docs/decisions/2026-12-02-group-rows-and-student-rows.md).
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, handBack } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _groupRowSplit } from '../shared/data-group-rows.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';

/** Whose own some rows are. */
export interface RowsApart {
  /** The rows can't be told apart: the rubric hasn't come. Nothing may be graded until they can. */
  readonly isUnknown: boolean;
  /** Graded for each student. */
  readonly each: readonly RowId[];
  /** The rows of the group's each student is apart on. */
  readonly apart: Readonly<Record<StudentId, readonly RowId[]>>;
}

/** Null when every row is the whole group's. */
export const readRowsApart = kept((classId: ClassId, assessmentId: AssessmentId): RowsApart | null => {
  const found: unknown = _groupRowSplit(classId, handBack(pieceOf(classId, assessmentId)));
  if (!found) return null;
  const split = fieldsOf(found);
  const rows = readAssessment(classId, assessmentId)?.rows.map(({ id }) => id) ?? [];
  const among = (those: unknown) => rows.filter(id => fieldsOf(those)[id]);
  return {
    isUnknown: split['unknown'] === true,
    each: among(split['each']),
    apart: Object.fromEntries(
      Object.entries(fieldsOf(split['apart'])).map(([id, those]) => [toStudentId(id), among(those)]),
    ),
  };
});

/** Whether what is saved on this row for this student is theirs alone, though they are in a group. */
export function isOwnRow({ classId, studentId, assessmentId }: Cell, rowId: RowId): boolean {
  const rows = readRowsApart(classId, assessmentId);
  return (
    rows !== null && !rows.isUnknown && (rows.each.includes(rowId) || Boolean(rows.apart[studentId]?.includes(rowId)))
  );
}
