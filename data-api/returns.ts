// Giving students their grades on a piece of work, and taking them back, in a class that holds grades until the teacher
// returns them. The rules, and the words, are the ones every screen has (shared/grade-state.ts, shared/grader.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { getStudents } from '../shared/data-roster.ts';
import { takeBackIds, takeBackReturn } from '../shared/data-take-back.ts';
import { displayNameFirst } from '../shared/data-utilities.ts';
import { GradeState } from '../shared/grade-state.ts';
import { Grader, GraderWork } from '../shared/grader.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { draftsAmong, holdsGrades } from './waiting.ts';

/** The grades a Return gives. */
export interface ToReturn {
  readonly students: readonly StudentId[];
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly who: string;
  /** Whose grade stays back, because an answer is still to be assessed. '' for nobody. */
  readonly leftOut: string;
}

/** What Return would give, asked about these students: their drafts, and those of anyone graded in a group with them.
 * Null when there is nothing to return. */
export const readToReturn = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): ToReturn | null => {
    if (!draftsAmong(classId, assessmentId, studentIds).length) return null;
    const students = listOf(GraderWork.draftsReturned(classId, assessmentId, [...studentIds])).map(toStudentId);
    const unassessed = QuizPiece.assessing(classId, assessmentId);
    return {
      students,
      who: textOf(GradeState.draftsSentence(classId, students)),
      leftOut: textOf(
        QuizPiece.leftOut(
          classId,
          assessmentId,
          studentIds.filter(id => unassessed[id]),
        ),
      ).trim(),
    };
  },
);

/** Returns the drafts these students hold on the work. They are counted again first, so an answer given late returns what is
 * waiting now. One on its way back stays returned. Answers whether there was any. */
export function returnGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean {
  if (!may(classId, 'edit') || !holdsGrades(classId)) return false;
  const waiting = GraderWork.draftsIn(classId, assessmentId, [...studentIds]);
  if (!waiting.length) return false;
  const students = GradeState.returnTogether(classId, assessmentId, waiting);
  const given = fieldsOf(Grader.returnGrades(classId, assessmentId, students))['enrollment_ids'];
  if (listOf(given).some(id => isTakingBack(classId, assessmentId, toStudentId(id)))) keepReturned();
  return true;
}

/** Those a returned grade can be taken back from. */
export interface Returned {
  readonly students: readonly StudentId[];
  /** Their first names, in the order asked. */
  readonly names: readonly string[];
}

/** One already on its way back is left out. */
export const readReturned = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): Returned => {
    const students = takeBackIds(classId, assessmentId, [...studentIds])
      .map(toStudentId)
      .filter(id => !isTakingBack(classId, assessmentId, id));
    const roster = listOf(getStudents(classId)).map(fieldsOf);
    const names = students.map(id => {
      const student = roster.find(each => each['id'] === id);
      return student ? displayNameFirst(student) : 'a student';
    });
    return { students, names };
  },
);

/** Takes the grade back from each of these students who has it: they stop seeing it until it is returned again. */
export function takeBackGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): void {
  if (may(classId, 'edit')) takeBackReturn(classId, assessmentId, [...studentIds]);
}

const TO_UNDO = 6000;
let onItsWay: {
  readonly grade: string;
  readonly send: () => void;
  readonly timer: ReturnType<typeof setTimeout>;
} | null = null;

const gradeOf = (...ids: readonly string[]): string => ids.join('|');

/** Whether this student's grade is on its way back, and can still be kept. */
export const isTakingBack = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean =>
    onItsWay?.grade === gradeOf(classId, assessmentId, studentId),
);

/** Takes one student's grade back in six seconds, unless `keepReturned` comes first. One already on its way goes now. */
export function takeBackSoon(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  takeBackNow();
  onItsWay = {
    grade: gradeOf(classId, assessmentId, studentId),
    send: () => takeBackGrades(classId, assessmentId, [studentId]),
    timer: setTimeout(takeBackNow, TO_UNDO),
  };
  noteChoice();
}

function stopWaiting(): (() => void) | null {
  if (!onItsWay) return null;
  const { send, timer } = onItsWay;
  clearTimeout(timer);
  onItsWay = null;
  noteChoice();
  return send;
}

/** Leaves the grade on its way back as it was. */
export function keepReturned(): void {
  stopWaiting();
}

/** Takes back the grade on its way without waiting: the teacher is leaving. */
export function takeBackNow(): void {
  stopWaiting()?.();
}

// Before the data layer's own last saves, which this must be part of.
window.addEventListener('pagehide', takeBackNow, { capture: true });
