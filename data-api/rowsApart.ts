// Which rows of a pair's or group's work are each student's own (docs/decisions/2026-12-02-group-rows-and-student-rows.md).
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { keyOf } from './classGrades.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { rowsSeparate } from './separate.ts';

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
  const members = layer()
    .teams.on(classId, assessmentId)
    .flatMap(group => group.members);
  const each = layer().work.read(classId, assessmentId)?.eachStudent ?? [];
  if (!members.length) return null;
  const rows = readAssessment(classId, assessmentId)?.rows.map(({ id }) => id) ?? [];
  const among = (keys: readonly string[]): readonly RowId[] => rows.filter(id => keys.includes(keyOf(id)));
  const apart = members.flatMap((studentId): [StudentId, readonly RowId[]][] => {
    const own = among(rowsSeparate({ classId, studentId, assessmentId }));
    return own.length ? [[studentId, own]] : [];
  });
  if (!each.length && !apart.length) return null;
  return { isUnknown: false, each: among(each), apart: Object.fromEntries(apart) };
});

/** Whether what is saved on this row for this student is theirs alone, though they are in a group. */
export function isOwnRow({ classId, studentId, assessmentId }: Cell, rowId: RowId): boolean {
  const rows = readRowsApart(classId, assessmentId);
  return Boolean(rows?.each.includes(rowId) || rows?.apart[studentId]?.includes(rowId));
}
