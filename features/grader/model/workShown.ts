// The work beside the grading, for whoever's is open: one student's, a group's, or one member's of a group.
import type { GradeUnit } from '../../../data-api/groups.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { UnsubmitAsk } from '../../../data-api/handIn.ts';
import { readPaperLevels, readSamePhoto, readUnsubmit } from '../../../data-api/handIn.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { keepsMarks, readWhoSees } from '../../../data-api/pageMarks.ts';
import { readRowsApart } from '../../../data-api/rowsApart.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { didWorkFail, readOwnWork, readStudentWork, whatIsIn } from '../../../data-api/studentWork.ts';
import { LABELS } from './labels.ts';
import { markUpOf } from './markUp.ts';
import type { GraderPlace } from './queue.ts';
import { studentsOf } from './queue.ts';
import type { GraderWorkSide } from './studentWork.ts';
import { workSideOf } from './studentWork.ts';

export const WORK_DOOR = {
  didWorkFail,
  keepsMarks,
  readGradeUnits,
  readMark,
  readPaperLevels,
  readSamePhoto,
  readStudents,
  readOwnWork,
  readRowsApart,
  readStudentWork,
  readUnsubmit,
  readWhoSees,
  whatIsIn,
};
type WorkReads = typeof WORK_DOOR;

export interface WorkShown {
  /** Null where there is no work to show beside the grading. The screen asks lookForHandIns once. */
  readonly work: GraderWorkSide | null;
  /** Said over the grading, with Try Again, where there is no such side and work may be in all the same. '' for nothing. */
  readonly workFailed: string;
  /** With no such side, said where the page keeps its room: it opened before the class's list came. '' until that is here. */
  readonly noWork: string;
  /** In ⋯: what it asks, before `unsubmit`. Null where there is no work of one student's own to put back. */
  readonly unsubmit: UnsubmitAsk | null;
}

/** With no work to show at all. */
export const NO_WORK: WorkShown = { work: null, workFailed: '', noWork: '', unsubmit: null };

/** A recording or a link of anyone in the group is not nothing. */
function noWorkOf(each: readonly ReturnType<WorkReads['whatIsIn']>[]): string {
  if (each.includes('unknown')) return '';
  return each.includes('recording') ? LABELS.mayBeOther : LABELS.nothingIn;
}

/** The work's side, with its own student's status, and what is said when work that takes none here may have some in. */
export function workOf(
  place: GraderPlace,
  cell: Cell,
  unit: GradeUnit,
  students: readonly Student[],
  door: WorkReads,
): WorkShown {
  const { classId, assessmentId, studentId } = cell;
  // Where some rows are each student's own, the work beside them is one student's too.
  const isSplit = unit.group !== '' && door.readRowsApart(classId, assessmentId) !== null;
  const read = isSplit ? door.readOwnWork : door.readStudentWork;
  const work = read(classId, studentId, assessmentId);
  if (!work) {
    const workFailed = door.didWorkFail(classId) ? LABELS.workFailed : '';
    const each = unit.members.map(id => door.whatIsIn({ ...cell, studentId: id }));
    return { work, workFailed, noWork: noWorkOf(each), unsubmit: null };
  }
  const isIn = (id: StudentId) => {
    const theirs = read(classId, id, assessmentId);
    return theirs !== null && (theirs.sent !== null || theirs.isOtherIn);
  };
  const isInGroup = unit.members.length > 1;
  const each = isInGroup && !work.isTogether ? unit.members : [];
  const addFor = (work.isTogether && unit.group) || (students.find(({ id }) => id === studentId)?.shortName ?? '');
  const whose = {
    students,
    isInGroup,
    each,
    areOthersIn: each.some(id => id !== studentId && isIn(id)),
    isSentByOther: isSplit && Boolean(door.readStudentWork(classId, studentId, assessmentId)?.sent),
    addFor,
    markUp: door.keepsMarks(classId) ? markUpOf(door.readWhoSees(classId, assessmentId), addFor) : null,
    // A level here is the whole group's.
    paperLevels: each.length ? [] : door.readPaperLevels(classId, studentId, assessmentId),
    samePhotos: work.sent ? door.readSamePhoto(classId, studentId, assessmentId, studentsOf(place, door)) : [],
  };
  return {
    work: workSideOf(work, door.readMark(cell).status, whose, place.isFirst),
    workFailed: '',
    noWork: '',
    unsubmit: work.sent && !place.isFirst ? door.readUnsubmit(classId, studentId, assessmentId) : null,
  };
}
