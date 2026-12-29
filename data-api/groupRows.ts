// One student of a pair or group on their own: graded separately on the whole piece, or apart on one row of it; and the
// rows graded for each of them. What is copied to whom is shared/data-group-rows.ts's.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import { gradedWith } from './groups.ts';
import type { Held } from './held.ts';
import { changedIn, holdNow, isAs, putBack } from './held.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _groupRowValue, backToGroupOnRowSource } from '../shared/data-group-rows-set.ts';
import {
  backToGroupGradeSource,
  collabGroupLabel,
  getCollabGroupOf,
  isGradedSeparately,
} from '../shared/data-scoring.ts';
import { Grader } from '../shared/grader.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { readStudents } from './students.ts';
import { remember } from './undo.ts';

/** A pair or group, everyone in it. */
export interface GroupOf {
  /** "Group 1". */
  readonly name: string;
  readonly isPair: boolean;
  readonly members: readonly StudentId[];
  /** Those graded separately on the whole piece. */
  readonly separate: readonly StudentId[];
}

/** Null for a student in no group. */
export const readGroupOf = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): GroupOf | null => {
    const piece = pieceOf(classId, assessmentId);
    const group: unknown = getCollabGroupOf(handBack(piece), studentId);
    if (!group) return null;
    const { kind, index, members: all } = fieldsOf(group);
    const here = readStudents(classId, 'lastName').map(({ id }) => id);
    const members = listOf(all).flatMap(id => here.filter(one => one === id));
    return {
      name: textOf(collabGroupLabel({ kind: textOf(kind), index: numberOf(index) ?? 0 })),
      isPair: kind === 'pair',
      members,
      separate: members.filter(id => isGradedSeparately(handBack(piece), id)),
    };
  },
);

/** Whose grade a student would take, back in the group. Null when there is nobody to copy: nothing is replaced. */
export const readGroupSource = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): StudentId | null => {
    const from: unknown = backToGroupGradeSource(classId, assessmentId, studentId);
    return from ? toStudentId(from) : null;
  },
);

/** The same for one row, and null too when they hold the same as the group there. */
export const readRowSource = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): StudentId | null => {
    const from = backToGroupOnRowSource(classId, assessmentId, studentId, rowId);
    const piece = pieceOf(classId, assessmentId) ?? {};
    const isSame =
      from &&
      _groupRowValue(classId, handBack(piece), studentId, rowId) ===
        _groupRowValue(classId, handBack(piece), from, rowId);
    return from && !isSame ? toStudentId(from) : null;
  },
);

/** The student keeps the grade they have as their own. Answers whether it was done. */
export function gradeSeparately({ classId, studentId, assessmentId }: Cell): boolean {
  return may(classId, 'edit') && Grader.gradeSeparately(classId, assessmentId, studentId) !== false;
}

/** The student keeps what they have on one row, and is graded there on their own. */
export function gradeRowSeparately({ classId, studentId, assessmentId }: Cell, rowId: RowId): boolean {
  return may(classId, 'edit') && Grader.apartOnRow(classId, assessmentId, studentId, rowId, true) !== false;
}

/** Makes a change that gives one student the group's marks, so that it can be undone: they go back to being on their own,
    with what they had. */
function rejoined(cell: Cell, rowId: RowId | null, join: () => unknown, leave: () => unknown): boolean {
  if (!may(cell.classId, 'edit')) return false;
  const own = [cell.studentId];
  const was: Held = holdNow(cell, own);
  if (join() === false) return false;
  const left = holdNow(cell, own);
  const changed = changedIn(was, left);
  remember({
    classId: cell.classId,
    cell: { ...cell, rowId },
    stands: () => gradedWith(cell).includes(cell.studentId) && isAs(cell, left, changed),
    takeBack: () => {
      // On their own first, or what is put back would be copied to the group.
      leave();
      putBack(cell, was, left, changed);
      return () => rejoined(cell, rowId, join, leave);
    },
  });
  return true;
}

/** The student takes the group's grade again, in place of their own. */
export function backToGroup(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  return rejoined(
    cell,
    null,
    () => Grader.backToGroupGrade(classId, assessmentId, studentId),
    () => Grader.gradeSeparately(classId, assessmentId, studentId),
  );
}

/** The student takes the group's mark on one row again. */
export function backToGroupOnRow(cell: Cell, rowId: RowId): boolean {
  const { classId, studentId, assessmentId } = cell;
  return rejoined(
    cell,
    rowId,
    () => Grader.apartOnRow(classId, assessmentId, studentId, rowId, false),
    () => Grader.apartOnRow(classId, assessmentId, studentId, rowId, true),
  );
}
