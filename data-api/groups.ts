// Work done in pairs or groups: whose grade is given together.
import { kept } from './changes.ts';
import { fieldsOf, handBack, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _groupRowSplit } from '../shared/data-group-rows.ts';
import { collabGroupLabel, groupGradingUnits, isGroupWithheld } from '../shared/data-scoring.ts';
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
    handBack(pieceOf(classId, assessmentId)),
    everyone(classId).map(({ id }) => id),
  );
  if (!units) return null;
  const found: unknown = _groupRowSplit(classId, handBack(pieceOf(classId, assessmentId)));
  const split = fieldsOf(found);
  return units.map(unit => {
    if (!unit.group) return { studentId: toStudentId(unit.sid), group: '', members: [toStudentId(unit.sid)] };
    const members = unit.linked.map(toStudentId);
    // Where some rows are a member's own, one who is with the group on every row: what is saved for them is copied.
    const isApart = (id: StudentId) => Object.keys(fieldsOf(fieldsOf(split['apart'])[id])).length > 0;
    const lead = members.find(id => found && !isApart(id) && !isGroupWithheld(classId, id, assessmentId));
    return { studentId: lead ?? toStudentId(unit.source), group: textOf(collabGroupLabel(unit.group)), members };
  });
});

/** Whether a student graded with a group has a grade of their own that isn't the group's. The old layer can't tell. */
export const hasOwnGrade = (_cell: Cell): boolean => false;

/** Everyone a save or a Return for this student reaches: the group still graded with them, or the student alone. */
export const gradedWith = ({ classId, studentId, assessmentId }: Cell): readonly StudentId[] =>
  readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.members ?? [studentId];

/** Whether their grade is a group's, though everyone else in it is graded separately. */
export const isWithGroup = ({ classId, studentId, assessmentId }: Cell): boolean =>
  Boolean(readGradeUnits(classId, assessmentId)?.some(({ group, members }) => group && members.includes(studentId)));
