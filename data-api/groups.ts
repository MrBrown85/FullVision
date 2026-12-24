// Work done in pairs or groups: whose grade is given together.
import { kept } from './changes.ts';
import { textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _groupRowSplit } from '../shared/data-group-rows.ts';
import { collabGroupLabel, groupGradingUnits } from '../shared/data-scoring.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

/** One grade to give: a group's, or a student's own. */
export interface GradeUnit {
  /** Whose mark shows it. A group's is the first member's who isn't Missing or Excused, and saving it saves them all. */
  readonly studentId: StudentId;
  /** "Group 1", '' for a student on their own. */
  readonly group: string;
  /** Everyone the grade goes to. */
  readonly members: readonly StudentId[];
}

/** Each group in its own order, then its members graded separately, then students in no group. Null for work that isn't
    graded by group. */
export const readGradeUnits = kept((classId: ClassId, assessmentId: AssessmentId): readonly GradeUnit[] | null => {
  const units = groupGradingUnits(
    classId,
    pieceOf(classId, assessmentId),
    everyone(classId).map(({ id }) => id),
  );
  if (!units) return null;
  return units.map(unit => {
    if (!unit.group) return { studentId: toStudentId(unit.sid), group: '', members: [toStudentId(unit.sid)] };
    const members = unit.linked.map(toStudentId);
    return { studentId: toStudentId(unit.source), group: textOf(collabGroupLabel(unit.group)), members };
  });
});

/** Everyone a save or a Return for this student reaches: the group still graded with them, or the student alone. */
export const gradedWith = ({ classId, studentId, assessmentId }: Cell): readonly StudentId[] =>
  readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.members ?? [studentId];

/** Some of a group's rows are graded for each student, or a member is apart on one. */
export const hasRowsApart = kept(
  (classId: ClassId, assessmentId: AssessmentId): boolean =>
    _groupRowSplit(classId, pieceOf(classId, assessmentId)) !== null,
);
