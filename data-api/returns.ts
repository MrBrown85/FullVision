// Giving students their grades on a piece of work, and taking them back, in a class that holds grades until the teacher
// returns them. The rules, and the words, are the ones every screen has (shared/grade-state.ts, shared/grader.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import { readAssessment } from './assessments.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { getGradeReturn } from '../shared/data-draft-returned.ts';
import { getStudents } from '../shared/data-roster.ts';
import { takeBackIds, takeBackReturn } from '../shared/data-take-back.ts';
import { displayNameFirst, formatShortDate } from '../shared/data-utilities.ts';
import { courseDayOf } from '../shared/data.ts';
import { GradeState } from '../shared/grade-state.ts';
import { Grader, GraderWork } from '../shared/grader.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { dropChange, lastChange, remember } from './undo.ts';
import { draftsAmong, holdsGrades, takesWork } from './waiting.ts';

/** "Nov 3", by the class's own day: an evening in BC is already the next day in the time the server keeps. */
const classDay = (classId: ClassId, time: string): string => textOf(formatShortDate(courseDayOf(classId, time)));

const STANDS = ['empty', 'draft', 'marks', 'returned', 'revising', 'revised'] as const;

/** Where one grade stands with the student, or the group it is given to. */
export interface ReturnState {
  /** empty: nothing graded. draft: it waits for a Return. marks: the grade is returned, and marks made on the work since
      are not. revising: sent back, and nothing in. revised: in again, and not
      graded yet. */
  readonly stands: (typeof STANDS)[number];
  /** "Nov 3", when it was last returned. '' when that isn't known, or never was. */
  readonly day: string;
  /** Under a draft, they still see the grade given before it. */
  readonly isGiven: boolean;
  /** A quiz's answer is still to assess, so Return asks first. */
  readonly isUnassessed: boolean;
  readonly canTakeBack: boolean;
}

/** Null where there is nothing to return or say: the students see each save, there is only a status, or it is a reading
    benchmark. */
export const readReturnState = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ReturnState | null => {
    const students = [...gradedWith({ classId, studentId, assessmentId })];
    const piece = pieceOf(classId, assessmentId);
    const area = fieldsOf(
      GraderWork.returnArea(classId, handBack(piece), studentId, students, { revisions: true, marks: true }),
    );
    const stands = STANDS.find(each => each === area['kind']);
    if (!stands) return null;
    const isGiven = Boolean(area['given']);
    const row = stands === 'marks' ? fieldsOf(getGradeReturn(classId, studentId, assessmentId)) : {};
    const at = textOf(isGiven ? fieldsOf(area['given'])['returnedAt'] : (area['returnedAt'] ?? row['returned_at']));
    const unassessed = QuizPiece.assessing(classId, assessmentId);
    return {
      stands,
      day: at && classDay(classId, at),
      isGiven,
      isUnassessed: students.some(id => unassessed[id]),
      canTakeBack: !area['revision'] && readReturned(classId, assessmentId, students).students.length > 0,
    };
  },
);

/** Who in the class is where on this work. */
export interface ReturnLists {
  readonly toReturn: readonly StudentId[];
  readonly returned: readonly StudentId[];
  /** Work is in and not graded, and nothing is in. Empty while the piece takes none. */
  readonly toGrade: readonly StudentId[];
  readonly notIn: readonly StudentId[];
  readonly takesWork: boolean;
}

/** Null where neither is asked: a class that holds no grades, on work nobody hands in, or a reading benchmark. */
export const readReturnLists = kept((classId: ClassId, assessmentId: AssessmentId): ReturnLists | null => {
  if (readAssessment(classId, assessmentId)?.scoring === 'dibels') return null;
  const takes = takesWork(classId, assessmentId);
  if (!holdsGrades(classId) && !takes) return null;
  const { ids } = GraderWork.workCounts(classId, assessmentId);
  const those = (state: string) => listOf(ids[state]).map(toStudentId);
  return {
    toReturn: those('toreturn'),
    returned: those('returned'),
    toGrade: those('tograde'),
    notIn: those('notin'),
    takesWork: takes,
  };
});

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

/** What a Return of this many is called, and what it asks first. */
export const returnWords = (count: number) => ({
  label: textOf(GradeState.returnNGraded(count)), // "Return 3 Graded"
  question: textOf(GradeState.returnQuestion(count)), // "Return 3 Grades Now?"
});

/** What waits to be returned on several pieces, over the whole class. */
export interface RunToReturn {
  readonly pieces: readonly { readonly assessmentId: AssessmentId; readonly count: number }[];
  readonly count: number;
  /** "4 drafts: Avery, Mia, Sam and 1 other can’t see them yet." Someone with two is named once. */
  readonly who: string;
  readonly leftOut: string;
}

export function readRunToReturn(classId: ClassId, assessmentIds: readonly AssessmentId[]): RunToReturn {
  const everyone = listOf(getStudents(classId)).map(student => toStudentId(fieldsOf(student)['id']));
  const found = assessmentIds.flatMap(assessmentId => {
    const waiting = readToReturn(classId, assessmentId, everyone);
    return waiting ? [{ assessmentId, ...waiting }] : [];
  });
  const count = found.reduce((sum, { students }) => sum + students.length, 0);
  const students = [...new Set(found.flatMap(each => each.students))];
  const who = textOf(GradeState.draftsSentence(classId, students));
  return {
    pieces: found.map(({ assessmentId, students: those }) => ({ assessmentId, count: those.length })),
    count,
    who:
      count > students.length ? who.replace(/^\d+ drafts?/, `${count} drafts`).replace(' it yet.', ' them yet.') : who,
    leftOut: found
      .map(({ leftOut }) => leftOut)
      .filter(Boolean)
      .join(' '),
  };
}

/** Returns every grade waiting on these pieces, the whole class's. */
export function returnRun(classId: ClassId, assessmentIds: readonly AssessmentId[]): void {
  const everyone = listOf(getStudents(classId)).map(student => toStudentId(fieldsOf(student)['id']));
  for (const assessmentId of assessmentIds) returnGrades(classId, assessmentId, everyone);
}

/** One of these on its way back stays returned: the Return is the newer choice. One waiting on another student goes
    on, now, since this Return is what Undo reaches next. */
function give(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): void {
  const {
    enrollment_ids: grades,
    marks_enrollment_ids: marks,
    comments_given: comments,
  } = fieldsOf(Grader.returnGrades(classId, assessmentId, [...students]));
  noteChoice(); // the data layer doesn't say it of marks alone
  // Comments on writing don't say whose they were.
  const given = [...listOf(grades), ...listOf(marks), ...(comments ? students : [])];
  if (given.some(id => isTakingBack(classId, assessmentId, toStudentId(id)))) keepReturned();
  else takeBackNow();
}

/** Returns the one grade that is open, with its group's, and the marks on its work, and answers whether any was waiting. Returned so, a quiz goes even
    with an answer still to assess: the teacher has been asked. */
export function returnGrade(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const stands = readReturnState(classId, studentId, assessmentId)?.stands;
  if (!may(classId, 'edit') || (stands !== 'draft' && stands !== 'marks')) return false;
  give(classId, assessmentId, gradedWith(cell));
  return true;
}

/** Returns the drafts these students hold on the work. They are counted again first, so an answer given late returns what is
 * waiting now. One on its way back stays returned. Answers whether there was any. */
export function returnGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean {
  if (!may(classId, 'edit') || !holdsGrades(classId)) return false;
  const waiting = GraderWork.draftsIn(classId, assessmentId, [...studentIds]);
  if (!waiting.length) return false;
  give(classId, assessmentId, GradeState.returnTogether(classId, assessmentId, waiting).map(toStudentId));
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

/** How long a grade on its way back can still be kept, in milliseconds. */
export const TO_UNDO = 6000;
let onItsWay: {
  readonly grade: string;
  readonly change: ChangeId | null;
  readonly send: () => void;
  readonly timer: ReturnType<typeof setTimeout>;
} | null = null;

const gradeOf = (...ids: readonly string[]): string => ids.join('|');

/** Whether this student's grade is on its way back, and can still be kept. */
export const isTakingBack = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean =>
    onItsWay?.grade === gradeOf(classId, assessmentId, studentId),
);

/** Takes one student's grade back in six seconds, unless it is undone or `keepReturned` comes first. One
    already on its way goes now. */
export function takeBackSoon(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  takeBackNow();
  remember({
    classId,
    cell: { classId, studentId, assessmentId, rowId: null },
    stands: () => isTakingBack(classId, assessmentId, studentId),
    takeBack: () => {
      keepReturned();
      return () => {
        const isReturned = readReturned(classId, assessmentId, [studentId]).students.length > 0;
        if (isReturned) takeBackSoon(classId, assessmentId, studentId);
        return isReturned;
      };
    },
  });
  onItsWay = {
    grade: gradeOf(classId, assessmentId, studentId),
    change: lastChange(classId),
    send: () => takeBackGrades(classId, assessmentId, [studentId]),
    timer: setTimeout(takeBackNow, TO_UNDO),
  };
  noteChoice();
}

function stopWaiting(): (() => void) | null {
  if (!onItsWay) return null;
  const { send, timer, change } = onItsWay;
  clearTimeout(timer);
  onItsWay = null;
  if (change) dropChange(change); // kept or gone, there is no more to undo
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

/** Whether the server has yet to answer for a Return (door/returns.ts). Never: this layer takes one as done, and the sync dot
    says when it wasn't. */
export const isReturnOnItsWay = (
  _classId: ClassId,
  _assessmentId: AssessmentId,
  _studentIds: readonly StudentId[],
): boolean => false;

/** Those who read as returned only by a Return on its way (door/returns.ts). */
export const readUnconfirmed = (
  _classId: ClassId,
  _assessmentId: AssessmentId,
  _studentIds: readonly StudentId[],
): readonly StudentId[] => [];

/** Whether any of these students' grades on the work is a draft now. */
export const hasDraft = (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean =>
  listOf(GradeState.draftsIn(classId, assessmentId, [...studentIds])).length > 0;
