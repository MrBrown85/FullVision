// Who an open card on the Assignments page grades: a block for each pair or group still graded together, one for each
// member graded separately, and one for each student in none. On work whose rows split between the group and each student,
// whose line each row has (docs/decisions/2026-12-02-group-rows-and-student-rows.md).
import { kept } from './changes.ts';
import { keyOf } from './classGrades.ts';
import { may } from './access.ts';
import { groupsAmong } from './groups.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { isLocked, separate } from './pressed.ts';
import { rowsSeparate } from './separate.ts';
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

/** Whose lines a group's row has. */
export interface RowLines {
  /** Graded for each student: every member has a line, and the group has none. */
  readonly isForEach: boolean;
  /** Whose mark the group's line shows and saves. Null when nobody is left to grade as the group. */
  readonly group: StudentId | null;
  /** The members with a line of their own. */
  readonly own: readonly StudentId[];
}

/** The students the work was given to: all but those left out by Choose Students. A left-out student has no row and can't
 * be marked (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 3). */
export const readGivenTo = kept((classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] => {
  const leftOut = layer().work.read(classId, assessmentId)?.leftOut ?? [];
  return everyone(classId).flatMap(({ id }) => (leftOut.includes(id) ? [] : [id]));
});

const alone = (studentId: StudentId, separateFrom = ''): Block => ({
  studentId,
  group: '',
  members: [],
  graded: [studentId],
  separateFrom,
});

export const readBlocks = kept((classId: ClassId, assessmentId: AssessmentId): readonly Block[] => {
  const given = readGivenTo(classId, assessmentId);
  const groups = groupsAmong(classId, assessmentId, given);
  if (!groups) return given.map(id => alone(id));
  const inGroups = groups.flatMap(({ label, members, graded, source }): readonly Block[] => {
    const all = members.map(studentId => ({ studentId, isSeparate: !graded.includes(studentId) }));
    return [
      ...(source ? [{ studentId: source, group: label, members: all, graded, separateFrom: '' }] : []),
      ...all.filter(({ isSeparate }) => isSeparate).map(({ studentId }) => alone(studentId, label)),
    ];
  });
  const isIn = (id: StudentId): boolean => groups.some(({ members }) => members.includes(id));
  return [...inGroups, ...given.filter(id => !isIn(id)).map(id => alone(id))];
});

/** Null where every row is the group's, or it is one student's block. */
export function readRowLines(
  classId: ClassId,
  assessmentId: AssessmentId,
  block: Block,
  rowId: RowId,
): RowLines | null {
  const each = layer().work.read(classId, assessmentId)?.eachStudent ?? [];
  const cellOf = (studentId: StudentId): Cell => ({ classId, studentId, assessmentId });
  const apart = new Map(block.graded.map(id => [id, rowsSeparate(cellOf(id))]));
  const isSplit = each.length > 0 || [...apart.values()].some(rows => rows.length > 0);
  if (!block.group || !isSplit) return null;
  if (each.includes(keyOf(rowId))) return { isForEach: true, group: null, own: block.graded };
  const isApart = (id: StudentId): boolean => apart.get(id)?.includes(keyOf(rowId)) ?? false;
  const isAway = (id: StudentId): boolean => isLocked(cellOf(id));
  // Someone with the group on every row where there is one, so their marks are the group's all through.
  const lead = block.graded.find(id => !apart.get(id)?.length && !isAway(id)) ?? block.studentId;
  const group = isApart(lead) ? block.graded.find(id => !isApart(id) && !isAway(id)) : lead;
  return { isForEach: false, group: group ?? null, own: block.graded.filter(isApart) };
}

/** Gives a member of a group a grade of their own. It starts as the group's. */
export function gradeSeparately(cell: Cell): void {
  if (may(cell.classId, 'edit')) separate(cell, true);
}

/** Whether going back would replace marks of their own, so it asks first. */
export function isReplacedByGroup(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const groups = groupsAmong(classId, assessmentId, readGivenTo(classId, assessmentId));
  const mates = groups?.find(({ members }) => members.includes(studentId))?.graded ?? [];
  return !isLocked(cell) && mates.some(id => id !== studentId && !isLocked({ ...cell, studentId: id }));
}
