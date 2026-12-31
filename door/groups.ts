// Work done in pairs or groups: whose grade is given together.
import type { Cell } from './marks.ts';
import { isWithheld } from '../layer/limits.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isSeparate, markOn, rowsSeparate } from './separate.ts';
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

interface Group {
  /** "Group 1". */
  readonly label: string;
  readonly members: readonly StudentId[];
  /** Those still graded with it, none when each is graded separately. */
  readonly graded: readonly StudentId[];
  /** Whose mark shows it: the first of them who isn't Missing or Excused. */
  readonly source: StudentId | null;
}

/** The groups these students are in, in the work's own order. Null for work that isn't graded by group. */
export function groupsAmong(
  classId: ClassId,
  assessmentId: AssessmentId,
  students: readonly StudentId[],
): readonly Group[] | null {
  const work = layer().work.read(classId, assessmentId);
  const groups = work && work.scoring !== 'reading' ? layer().teams.on(classId, assessmentId) : [];
  if (!work || !groups.length) return null;
  return groups.map((group, place) => {
    const members = group.members.filter(id => students.includes(id));
    const cellOf = (studentId: StudentId) => ({ classId, studentId, assessmentId });
    const graded = members.filter(id => !isSeparate(cellOf(id)));
    const source = graded.find(id => !isWithheld(markOn(cellOf(id)))) ?? graded[0] ?? null;
    return { label: `${work.way === 'pair' ? 'Pair' : 'Group'} ${place + 1}`, members, graded, source };
  });
}

/** Each group in its own order, then its members graded separately, then students in no group. Null for work that isn't
    graded by group. */
export const readGradeUnits = kept((classId: ClassId, assessmentId: AssessmentId): readonly GradeUnit[] | null => {
  const students = everyone(classId).map(({ id }) => id);
  const groups = groupsAmong(classId, assessmentId, students);
  if (!groups) return null;
  const alone = (studentId: StudentId): GradeUnit => ({ studentId, group: '', members: [studentId] });
  // Where some rows are a member's own, one who is with the group on every row: what is saved for them is copied.
  const isWhole = (studentId: StudentId): boolean => {
    const cell = { classId, studentId, assessmentId };
    return !rowsSeparate(cell).length && !isWithheld(markOn(cell));
  };
  const inGroups = groups.flatMap(({ label, members, graded, source }) => [
    ...(source ? [{ studentId: graded.find(isWhole) ?? source, group: label, members: graded }] : []),
    ...members.filter(id => !graded.includes(id)).map(alone),
  ]);
  return [...inGroups, ...students.filter(id => !groups.some(({ members }) => members.includes(id))).map(alone)];
});

/** Everyone a save or a Return for this student reaches: the group still graded with them, or the student alone. */
export const gradedWith = ({ classId, studentId, assessmentId }: Cell): readonly StudentId[] =>
  readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.members ?? [studentId];

/** Whether their grade is a group's, though everyone else in it is graded separately. A group of one is none. */
export const isWithGroup = ({ classId, studentId, assessmentId }: Cell): boolean =>
  groupsAmong(
    classId,
    assessmentId,
    everyone(classId).map(({ id }) => id),
  )?.some(({ members, graded }) => members.length > 1 && graded.includes(studentId)) ?? false;
