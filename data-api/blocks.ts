// Who an open card on the Assignments page grades: a block for each pair or group still graded together, one for each
// member graded separately, and one for each student in none. On work whose rows split between the group and each student,
// whose line each row has (docs/decisions/2026-12-02-group-rows-and-student-rows.md; teacher/assign-group-lines.ts).
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _groupRowsBlocked, _groupRowSplit } from '../shared/data-group-rows.ts';
import {
  backToGroupGradeSource,
  collabGroupLabel,
  groupGradingUnits,
  isGradedSeparately,
  isGroupWithheld,
} from '../shared/data-scoring.ts';
import { Grader } from '../shared/grader.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

interface BlockMember {
  readonly studentId: StudentId;
  /** Graded on their own, in a block below. */
  readonly isSeparate: boolean;
}

export interface Block {
  /** Whose mark it shows. A group's is the first member's who isn't Missing or Excused, and saving it saves them all. */
  readonly studentId: StudentId;
  /** "Group 1". '' for one student. */
  readonly group: string;
  /** Everyone in the group. None for one student. */
  readonly members: readonly BlockMember[];
  /** Those a save reaches: the members graded together, or the one. */
  readonly graded: readonly StudentId[];
  /** "Group 1", for a member graded on their own. */
  readonly separateFrom: string;
}

/** The students the work was given to: all but those left out by Choose Students. A left-out student has no row and can't
 * be marked (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 3). */
export const readGivenTo = kept((classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] => {
  const leftOut = listOf(pieceOf(classId, assessmentId)?.['excludedStudents']);
  return everyone(classId).flatMap(({ id }) => (leftOut.includes(id) ? [] : [id]));
});

export const readBlocks = kept((classId: ClassId, assessmentId: AssessmentId): readonly Block[] => {
  const piece = pieceOf(classId, assessmentId);
  const given = readGivenTo(classId, assessmentId);
  const alone = (studentId: StudentId, separateFrom = ''): Block => ({
    studentId,
    group: '',
    members: [],
    graded: [studentId],
    separateFrom,
  });
  const units = groupGradingUnits(classId, handBack(piece), [...given]);
  if (!units) return given.map(id => alone(id));
  return units.map(unit => {
    if (!unit.linked)
      return alone(toStudentId(unit.sid), unit.separateFrom ? textOf(collabGroupLabel(unit.separateFrom)) : '');
    return {
      studentId: toStudentId(unit.source),
      group: textOf(collabGroupLabel(unit.group)),
      members: listOf(unit.members).map(id => ({
        studentId: toStudentId(id),
        isSeparate: Boolean(isGradedSeparately(handBack(piece), textOf(id))),
      })),
      graded: listOf(unit.linked).map(toStudentId),
      separateFrom: '',
    };
  });
});

/** Whose lines a group's row has. */
export interface RowLines {
  /** Graded for each student: every member has a line, and the group has none. */
  readonly isForEach: boolean;
  /** Whose mark the group's line shows and saves. Null when nobody is left to grade as the group. */
  readonly group: StudentId | null;
  /** The members with a line of their own. */
  readonly own: readonly StudentId[];
}

/** 'waiting': its rubric hasn't loaded, so nobody can tell which rows are the group's, and none can be graded. Null where
 * every row is the group's, or it is one student's block. */
export function readRowLines(
  classId: ClassId,
  assessmentId: AssessmentId,
  block: Block,
  rowId: RowId,
): RowLines | 'waiting' | null {
  const piece = pieceOf(classId, assessmentId);
  if (!block.group || !piece || !(piece['eachStudent'] || piece['apart'])) return null;
  if (_groupRowsBlocked(classId, handBack(piece))) return 'waiting';
  const split = fieldsOf(_groupRowSplit(classId, handBack(piece)));
  if (split['unknown'] || !split['each']) return null;
  if (fieldsOf(split['each'])[rowId]) return { isForEach: true, group: null, own: block.graded };
  const apart = fieldsOf(split['apart']);
  const isApart = (id: StudentId) => Boolean(fieldsOf(apart[id])[rowId]);
  const isAway = (id: StudentId) => Boolean(isGroupWithheld(classId, id, assessmentId));
  // Someone with the group on every row where there is one, so their marks are the group's all through.
  const lead = block.graded.find(id => !apart[id] && !isAway(id)) ?? block.studentId;
  const group = isApart(lead) ? block.graded.find(id => !isApart(id) && !isAway(id)) : lead;
  return { isForEach: false, group: group ?? null, own: block.graded.filter(isApart) };
}

/** Gives a member of a group a grade of their own. It starts as the group's. */
export function gradeSeparately({ classId, studentId, assessmentId }: Cell): void {
  if (may(classId, 'edit')) Grader.gradeSeparately(classId, assessmentId, studentId);
}

/** Whether going back would replace marks of their own, so it asks first. */
export const isReplacedByGroup = ({ classId, studentId, assessmentId }: Cell): boolean =>
  Boolean(backToGroupGradeSource(classId, assessmentId, studentId));

export function backToGroup({ classId, studentId, assessmentId }: Cell): void {
  if (may(classId, 'edit')) Grader.backToGroupGrade(classId, assessmentId, studentId);
}
