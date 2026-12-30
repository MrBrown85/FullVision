// Work done in pairs or groups: whose grade is given together.
import type { Cell } from '../data-api/marks.ts';
import type { GradeUnit } from '../data-api/groups.ts';
import { GroupGrade } from '../layer/group-grade.ts';
import { isWithheld } from '../layer/limits.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isSeparate, markOn, rowsSeparate, saidOn } from './separate.ts';
import { everyone } from './students.ts';

export type { GradeUnit } from '../data-api/groups.ts';

interface Group {
  /** "Group 1". */
  readonly label: string;
  readonly members: readonly StudentId[];
  /** Those still graded with it, none when each is graded separately. */
  readonly graded: readonly StudentId[];
}

/** Those of a group, or of the ones still graded with it, who have its grade: not one who has just come in with nothing, or
    with a grade of their own. All of them, where nobody's is plainly the group's. */
export function withItsGrade(
  classId: ClassId,
  assessmentId: AssessmentId,
  graded: readonly StudentId[],
): readonly StudentId[] {
  const work = layer().work.workOf(classId, assessmentId);
  if (!work || graded.length < 2) return graded;
  const cellOf = (studentId: StudentId): Cell => ({ classId, studentId, assessmentId });
  const holders = new GroupGrade(work, graded, id => saidOn(cellOf(id))).holders();
  return holders.length && holders.every(id => !isWithheld(markOn(cellOf(id)))) ? holders : graded;
}

/** Whose mark shows a group's grade, and takes what is given on its card: one who has it, who `isBest` if there is one, and
    isn't Missing or Excused. Null for nobody. */
export function leadOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  graded: readonly StudentId[],
  isBest: (student: StudentId) => boolean = () => false,
): StudentId | null {
  const among = withItsGrade(classId, assessmentId, graded);
  const isHere = (studentId: StudentId): boolean => !isWithheld(markOn({ classId, studentId, assessmentId }));
  return among.find(isBest) ?? among.find(isHere) ?? among[0] ?? null;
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
    return { label: `${work.way === 'pair' ? 'Pair' : 'Group'} ${place + 1}`, members, graded };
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
  const inGroups = groups.flatMap(({ label, members, graded }) => {
    const lead = leadOf(classId, assessmentId, graded, isWhole);
    return [
      ...(lead ? [{ studentId: lead, group: label, members: graded }] : []),
      ...members.filter(id => !graded.includes(id)).map(alone),
    ];
  });
  return [...inGroups, ...students.filter(id => !groups.some(({ members }) => members.includes(id))).map(alone)];
});

/** Whether a student graded with a group has a grade of their own that isn't the group's: nothing given to the group goes on
    their mark first. */
export function hasOwnGrade(cell: Cell): boolean {
  const { classId, assessmentId, studentId } = cell;
  const work = layer().work.workOf(classId, assessmentId);
  const students = everyone(classId).map(({ id }) => id);
  const group = groupsAmong(classId, assessmentId, students)?.find(({ members }) => members.includes(studentId));
  if (!work || !group) return false;
  return new GroupGrade(work, group.graded, id => saidOn({ ...cell, studentId: id })).isOwn(studentId);
}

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
