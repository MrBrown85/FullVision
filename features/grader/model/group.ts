// Students in This Group, under the cards: each one's own status and grade, grading one of them separately, and going back to
// the group's grade.
import type { GroupOf } from '../../../data-api/groupRows.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { backToGroup, gradeSeparately, readGroupOf, readGroupSource } from '../../../data-api/groupRows.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Marking } from '../../../data-api/marking.ts';
import { readBoxes, readMarking } from '../../../data-api/marking.ts';
import type { Cell, Level, Mark, Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { Recording } from '../../../data-api/recordings.ts';
import { readRecording } from '../../../data-api/recordings.ts';
import type { RowsApart } from '../../../data-api/rowsApart.ts';
import { readRowsApart } from '../../../data-api/rowsApart.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import type { GraderTold } from './act.ts';
import { SAVES_AFTER } from './act.ts';
import type { GraderGrade } from './grade.ts';
import { GRADE_DOOR, gradeOf } from './grade.ts';
import { LABELS } from './labels.ts';
import { inWords } from './inWords.ts';
import { notRecorded } from './recording.ts';
import type { GraderQuestion } from './returning.ts';

export const GROUP_DOOR = {
  ...GRADE_DOOR,
  readAssessment,
  readBoxes,
  readRecording,
  readGroupOf,
  readMark,
  readMarking,
  readRowsApart,
};
type GroupReads = typeof GROUP_DOOR;

/** The line for one student alone, beside the group's Overall Comment. It saves as that does (ownLineLeft). */
interface OwnLine {
  /** "Leo Only:". */
  readonly label: string;
  readonly spoken: string;
  readonly placeholder: string;
  readonly text: string;
  readonly savesAfter: number;
}

export interface GroupMember {
  readonly studentId: StudentId;
  readonly name: string;
  /** "Status for Leo Chen". */
  readonly statusName: string;
  readonly status: Status | null;
  readonly isSeparate: boolean;
  /** "Same as group". '' where their own grade shows. */
  readonly same: string;
  readonly grade: GraderGrade | null;
  /** "Roles: Emerging · changed for Leo", for each row that differs from the group's. */
  readonly changes: readonly string[];
  /** Null for one graded separately, whose Overall Comment is their own, and on a reading benchmark, which has none. */
  readonly line: OwnLine | null;
}

export interface GraderGroup {
  /** "Students in This Group", or Pair. */
  readonly title: string;
  readonly hint: string;
  readonly members: readonly GroupMember[];
  /** Whom Change One Student offers: those still with the group, while two are. */
  readonly changeOne: readonly StudentId[];
}

const COUNTS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

/** For a group's recording, who has no part in it. */
function hintOf(count: number, recording: Recording | null): string {
  if (recording?.parts.length) {
    const missing = notRecorded(recording);
    return [`One grade for ${count === 2 ? 'both' : `all ${count}`}.`, missing].filter(Boolean).join(' ');
  }
  const all = count === 2 ? 'One grade for both' : `One grade for all ${COUNTS[count] ?? count}`;
  return `${all}. Change one student only when their part was different.`;
}

/** "Developing +", or a rubric's own name for it. */
function levelName(marking: Marking, { level, plusMinus }: Level): string {
  const own = marking.levels.find(at => at.level === level && at.plusMinus === plusMinus);
  const four = marking.levels.find(at => at.level === level);
  if (marking.hasOwnLevels) return own?.name ?? '';
  return `${four?.name ?? ''}${plusMinus === 1 ? ' +' : plusMinus === -1 ? ' −' : ''}`;
}

function changesOf(marking: Marking | null, theirs: Mark, groups: Mark, name: string): readonly string[] {
  if (!marking) return [];
  return marking.rows.flatMap(({ id, name: row }) => {
    const [own, group] = [theirs.levels[id], groups.levels[id]];
    if (!own || (group?.level === own.level && group.plusMinus === own.plusMinus)) return [];
    return `${row}: ${levelName(marking, own)} · changed for ${name}`;
  });
}

const lineFor = ({ name, shortName }: Student, text: string): OwnLine => ({
  label: `${shortName} Only:`,
  spoken: `${name} Only`,
  placeholder: `Only on ${shortName}’s sheet and page`,
  text,
  savesAfter: SAVES_AFTER,
});

/** Null for a student on their own. */
export function groupOf(
  cell: Cell,
  unit: GradeUnit,
  students: readonly Student[],
  door: GroupReads = GROUP_DOOR,
): GraderGroup | null {
  const { classId, assessmentId } = cell;
  const group = unit.group ? door.readGroupOf(classId, unit.studentId, assessmentId) : null;
  if (!group) return null;
  const marking = door.readMarking(classId, assessmentId);
  const recording = door.readRecording(classId, unit.studentId, assessmentId);
  const isSplit = door.readRowsApart(classId, assessmentId) !== null;
  const groups = door.readMark(cell);
  const takesComment = door.readAssessment(classId, assessmentId)?.scoring !== 'dibels';
  const members = group.members.flatMap(id => {
    const student = students.find(each => each.id === id);
    if (!student) return [];
    const mark = door.readMark({ ...cell, studentId: id });
    const isSeparate = group.separate.includes(id);
    const { own } = door.readBoxes(classId, id, assessmentId);
    return {
      studentId: id,
      name: student.name,
      statusName: `Status for ${student.name}`,
      status: mark.status,
      isSeparate,
      same: isSeparate || isSplit ? '' : LABELS.sameAsGroup,
      grade: isSeparate || isSplit ? gradeOf({ ...cell, studentId: id }, mark, door) : null,
      changes: isSeparate ? changesOf(marking, mark, groups, student.shortName) : [],
      line: own === null || !takesComment ? null : lineFor(student, own),
    };
  });
  const linked = members.filter(({ isSeparate }) => !isSeparate).map(({ studentId }) => studentId);
  return {
    title: group.isPair ? LABELS.inThisPair : LABELS.inThisGroup,
    hint: isSplit ? '' : hintOf(members.length, recording),
    members,
    changeOne: linked.length > 1 ? linked : [],
  };
}

/** Whom a group's grade goes to, for the top of the page: not one graded separately, who is no part of `unit`, nor one
    Missing or Excused, who is given nothing. By first name, or the whole name where the class has two. Empty for one
    student. */
export function goesTo(
  cell: Cell,
  unit: GradeUnit,
  students: readonly Student[],
  door: Pick<GroupReads, 'readMark'>,
): readonly string[] {
  if (!unit.group) return [];
  return unit.members.flatMap(id => {
    const student = students.find(each => each.id === id);
    if (!student || door.readMark({ ...cell, studentId: id }).locked) return [];
    const isAlone = students.filter(({ shortName }) => shortName === student.shortName).length === 1;
    return isAlone ? student.shortName : student.name;
  });
}

/** Over the cards of a student graded separately: "Graded Separately From Group 1". '' for anyone else. */
export function separateFrom(group: GroupOf | null, studentId: StudentId): string {
  return group?.separate.includes(studentId) ? `${LABELS.gradedSeparately} From ${group.name}` : '';
}

const ACTS = { ...GROUP_DOOR, backToGroup, gradeSeparately, lastChange, readGroupSource, readStudents };
type GroupActs = typeof ACTS;

/** The rows that stay theirs, in words. */
function stays(rows: RowsApart | null, marking: Marking | null, studentId: StudentId, name: string): string {
  const apart = rows?.apart[studentId] ?? [];
  const names = marking?.rows.filter(({ id }) => apart.includes(id)).map(row => row.name) ?? [];
  const each = Boolean(rows?.each.length);
  const where = names.length ? `${inWords(names)}, where ${name} is graded separately,` : '';
  if (each && where) return ` Rows graded for each student, and ${where} stay ${name}’s own.`;
  if (each) return ` Rows graded for each student stay ${name}’s own.`;
  return where && ` ${where} ${names.length > 1 ? 'stay' : 'stays'} ${name}’s own.`;
}

/** What Back to Group Grade asks first. Null when there is nobody to copy: nothing is replaced. */
export function backQuestion(cell: Cell, door: GroupActs = ACTS): GraderQuestion | null {
  const { classId, studentId, assessmentId } = cell;
  const group = door.readGroupOf(classId, studentId, assessmentId);
  const name = door.readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.shortName;
  if (!group || !name || !door.readGroupSource(classId, studentId, assessmentId)) return null;
  const rows = door.readRowsApart(classId, assessmentId);
  const what = rows
    ? `${name}’s levels and comments on the group’s rows, and Overall Comment,`
    : `${name}’s own levels, comments and Overall Comment`;
  const own = stays(rows, door.readMarking(classId, assessmentId), studentId, name);
  return {
    title: `${LABELS.backToGroup}?`,
    message: `${what} will be replaced by ${group.name}’s.${own}`,
    yes: LABELS.backToGroup,
    isDanger: false,
  };
}

/** Back to Group Grade, once agreed. Its message has an Undo. */
export function rejoined(cell: Cell, door: GroupActs = ACTS): GraderTold | null {
  const { did, change } = changeIn(
    () => door.lastChange(cell.classId),
    () => door.backToGroup(cell),
  );
  if (!did) return null;
  const name = door.readStudents(cell.classId, 'lastName').find(({ id }) => id === cell.studentId)?.name;
  return { words: `${name ?? ''} ${LABELS.backToGroup}`, lasts: 5000, change };
}

/** Grade Separately: the student keeps the group's grade as their own. */
export const separated = (cell: Cell, door: Pick<GroupActs, 'gradeSeparately'> = ACTS): boolean =>
  door.gradeSeparately(cell);
