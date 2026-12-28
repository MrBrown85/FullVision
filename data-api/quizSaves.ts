// What marking a quiz saves, each by itself. None is a score but Confirm's. The rules are the callers' (quizGrading.ts,
// quizQuestions.ts, quizConfirm.ts); this only keeps, and is the only file of theirs that does. The new data layer has its
// own (door/quizSaves.ts).
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import type { AssessmentId, AttemptId, ClassId, QuestionId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { QuizFixData } from '../shared/data-quiz-fix.ts';
import { setQuizWriteLater } from '../shared/data-quiz-later.ts';
import { QuizOverrides } from '../shared/data-quiz-overrides.ts';
import { levelQuizAnswer, markQuizAnswer, reopenQuiz } from '../shared/data-quiz-tries.ts';
import { getQuiz } from '../shared/data-quizzes.ts';
import { Grader, GraderWork } from '../shared/grader.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import type { Cell, LevelNumber } from './marks.ts';
import type { AnswerNote } from './quizMarks.ts';

/** One answer: whose try, and which question. */
export interface AnswerAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly attemptId: AttemptId;
  readonly questionId: QuestionId;
}
export interface QuestionAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly questionId: QuestionId;
}

const own = ({ classId, assessmentId, attemptId, questionId }: AnswerAt) =>
  [classId, assessmentId, attemptId, questionId] as const;

/** Points for an answer the key can't mark, or null. */
export const keepPoints = (at: AnswerAt, points: number | null): unknown => markQuizAnswer(...own(at), points, null);
export const keepLevel = (at: AnswerAt, level: LevelNumber | null): unknown => levelQuizAnswer(...own(at), level);

/** changed: points of this student's own. answer: points for the answer, whoever gave it. out: it doesn't count for them. */
export type Reason = 'changed' | 'answer' | 'out';
export const keepReview = (at: AnswerAt, reason: Reason | null, points: number | null): unknown =>
  QuizOverrides.review(...own(at), reason, points);
export const keepNote = (at: AnswerAt, note: AnswerNote): unknown =>
  QuizOverrides.note(...own(at), note.text, note.onlyMe);

export const keepReopened = ({ classId, assessmentId, studentId }: Cell): unknown =>
  reopenQuiz(classId, assessmentId, studentId);
/** Nobody can send fixes after this. */
export const keepShown = (classId: ClassId, assessmentId: AssessmentId): unknown =>
  QuizFixData.close(classId, assessmentId);
export const keepDay = ({ classId, assessmentId, studentId }: Cell, day: string | null): unknown =>
  setQuizWriteLater(classId, assessmentId, studentId, day);

/** Whether an answer is one of the key's too. `form`: as quizRows.ts has it. */
export const keepAccepted = (
  { classId, assessmentId, questionId }: QuestionAt,
  form: unknown,
  isOn: boolean,
): unknown => QuizOverrides.accept(classId, assessmentId, questionId, form, isOn);

export function keepForEveryone(at: QuestionAt, to: 'full_points' | 'dropped' | null): unknown {
  const { classId, assessmentId, questionId } = at;
  const saving: unknown = QuizOverrides.forEveryone(classId, assessmentId, questionId, to);
  QuizPiece.keepDropped(classId, assessmentId, getQuiz(classId, assessmentId));
  return saving;
}

/* ── Confirm ──────────────────────────────────────────────────── */

/** What Confirm would write of these (`QuizModel.confirmRows`): `cells`, each { sid, key, level, mod, points, want,
    replaces }, whose `marks` it would keep, how many `students`, and what it asks first. */
export const planFor = (classId: ClassId, assessmentId: AssessmentId, rows: readonly Fields[]): Fields =>
  fieldsOf(GraderWork.quizConfirmPlan(classId, assessmentId, [...rows]));

/** Writes a plan, looking at each score again first. `_how`: confirm writes where there is none, update where Confirm did.
    Answers how many it wrote, and what `undoPlan` takes back. */
export function keepPlan(classId: ClassId, assessmentId: AssessmentId, plan: Fields, _how: 'confirm' | 'update') {
  const work: unknown = Grader.confirmQuiz(classId, assessmentId, plan);
  return { count: numberOf(fieldsOf(work)['set']) ?? 0, work };
}
/** Puts every score back as it was. One scored again since stays. */
export function undoPlan(classId: ClassId, assessmentId: AssessmentId, work: unknown): void {
  Grader.undoConfirmQuiz(classId, assessmentId, work);
}

/** Those of these whose grade a Return would give. */
export const draftsToReturn = (
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): readonly StudentId[] => listOf(GraderWork.draftsReturned(classId, assessmentId, [...studentIds])).map(toStudentId);
