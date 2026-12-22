// Giving students their grades on a piece of work, and taking them back, in a class that holds grades until the teacher
// returns them. The rules, and the words, are the ones every screen has (shared/grade-state.ts, shared/grader.ts).
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import {
  displayNameFirst,
  getStudents,
  Grader,
  GraderWork,
  GradeState,
  QuizPiece,
  takeBackIds,
  takeBackReturn,
} from './layer.ts';
import { holdsGrades } from './waiting.ts';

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
    if (!holdsGrades(classId)) return null;
    const students = listOf(GraderWork.draftsReturned(classId, assessmentId, [...studentIds])).map(toStudentId);
    if (!students.length) return null;
    return {
      students,
      who: textOf(GradeState.draftsSentence(classId, students)),
      leftOut: textOf(QuizPiece.leftOut(classId, assessmentId, [...studentIds])).trim(),
    };
  },
);

/** Returns the drafts these students hold on the work. They are counted again first, so an answer given late returns what is
 * waiting now. Answers whether there was any. */
export function returnGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean {
  if (!may(classId, 'edit') || !holdsGrades(classId)) return false;
  const waiting = GraderWork.draftsIn(classId, assessmentId, [...studentIds]);
  if (!waiting.length) return false;
  Grader.returnGrades(classId, assessmentId, GradeState.returnTogether(classId, assessmentId, waiting));
  return true;
}

/** Those a returned grade can be taken back from. */
export interface Returned {
  readonly students: readonly StudentId[];
  /** Their first names, in the order asked. */
  readonly names: readonly string[];
}

export const readReturned = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): Returned => {
    const students = takeBackIds(classId, assessmentId, [...studentIds]).map(toStudentId);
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
