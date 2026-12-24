// What the teacher gives one student's quiz: points or a level on an answer the key can't mark, points of their own on
// one it did, a comment, another try, and a day to write it. None of these is a score. Only Confirm (quizConfirm.ts), or
// a level or score given by hand, writes one.
//
// Each shows at once. One the server refuses shows on the sync dot alone.
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { numberOf, textOf } from './check.ts';
import type { AssessmentId, AttemptId, ClassId, QuestionId, StudentId } from './ids.ts';
import './layer.ts';
import { quizGivenPoints } from '../shared/calc.ts';
import { QuizFixData } from '../shared/data-quiz-fix.ts';
import { quizLaterDay, setQuizWriteLater } from '../shared/data-quiz-later.ts';
import { QuizOverrides } from '../shared/data-quiz-overrides.ts';
import { levelQuizAnswer, markQuizAnswer, reopenQuiz } from '../shared/data-quiz-tries.ts';
import { courseToday } from '../shared/data.ts';
import type { Cell, LevelNumber, Saved, Status } from './marks.ts';
import { readMark } from './marks.ts';
import type { AnswerNote } from './quizMarks.ts';
import { typeStatus } from './typed.ts';

/** One answer: whose try, and which question. */
export interface AnswerAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly attemptId: AttemptId;
  readonly questionId: QuestionId;
}

/** Shows what was kept here at once, and what the server says of it once it does. */
export async function shown(classId: ClassId, saving: () => unknown): Promise<void> {
  if (!may(classId, 'edit')) return;
  const sent: unknown = saving();
  noteChoice();
  await sent;
  noteChoice();
}

/** The most a comment on an answer holds. */
export const LONGEST_NOTE = 1000;

/** What was typed in a points box. */
export interface QuizPointsTyped {
  /** False for words: the old points come back. */
  readonly isNumber: boolean;
  /** Kept between 0 and what the question is worth, to the nearest half. Null for nothing typed. */
  readonly points: number | null;
}

export function quizPointsTyped(typed: string, worth: number): QuizPointsTyped {
  const text = typed.trim().replace(',', '.');
  if (text && !Number.isFinite(Number(text))) return { isNumber: false, points: null };
  return { isNumber: true, points: text ? numberOf(quizGivenPoints(Number(text), String(worth))) : null };
}

/** Half a point more or less than the box holds. An empty one goes to half a point, or to none. */
export const quizPointsStepped = (typed: string, worth: number, by: 1 | -1): number => {
  const now = quizPointsTyped(typed, worth).points;
  const next = now !== null ? now + by / 2 : by > 0 ? 0.5 : 0;
  return numberOf(quizGivenPoints(next, String(worth))) ?? 0;
};

/** Points for an answer the key can't mark. Null takes them away, and it waits again. */
export const giveAnswerPoints = (at: AnswerAt, points: number | null): Promise<void> =>
  shown(at.classId, () => markQuizAnswer(at.classId, at.assessmentId, at.attemptId, at.questionId, points, null));

/** A level for an answer assessed by level. */
export const giveAnswerLevel = (at: AnswerAt, level: LevelNumber | null): Promise<void> =>
  shown(at.classId, () => levelQuizAnswer(at.classId, at.assessmentId, at.attemptId, at.questionId, level));

/** changed: this student has points of their own on it, in place of the key's. out: it doesn't count for them. key:
    neither. */
export type AnswerChange = 'changed' | 'out' | 'key';

export const changeAnswer = (at: AnswerAt, to: AnswerChange, points: number | null = null): Promise<void> =>
  shown(at.classId, () => {
    const [reason, own] = [to === 'key' ? null : to, to === 'changed' ? points : null];
    return QuizOverrides.review(at.classId, at.assessmentId, at.attemptId, at.questionId, reason, own);
  });

/** A comment on an answer. '' takes it away. */
export const commentOnAnswer = (at: AnswerAt, note: AnswerNote): Promise<void> =>
  shown(at.classId, () =>
    QuizOverrides.note(at.classId, at.assessmentId, at.attemptId, at.questionId, note.text, note.onlyMe),
  );

/** One more try for a student, even after the quiz closes. */
export const reopenFor = (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Promise<void> =>
  shown(classId, () => reopenQuiz(classId, assessmentId, studentId));

/** Show Answers to Everyone: nobody can send fixes after this, and it can't be taken back. */
export const showAnswers = (classId: ClassId, assessmentId: AssessmentId): Promise<void> =>
  shown(classId, () => QuizFixData.close(classId, assessmentId));

const dayOf = ({ classId, assessmentId, studentId }: Cell): string =>
  textOf(quizLaterDay(classId, assessmentId, studentId));

const setDay = (cell: Cell, day: string | null): void => {
  shown(cell.classId, () => setQuizWriteLater(cell.classId, cell.assessmentId, cell.studentId, day)).catch(reportError);
};

/** The class's day today, "2026-12-09": the first day a later writer can be given. */
export const classToday = (classId: ClassId): string => textOf(courseToday(classId));

function tomorrow(classId: ClassId): string {
  const day = new Date(`${classToday(classId)}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** Missing, Excused or Late on a quiz. A student who is Missing or Excused has no day to write it: that goes first, so it
    doesn't come back when the status is taken off. */
export function giveQuizStatus(cell: Cell, status: Status | null): Saved {
  if (status && status !== 'late' && dayOf(cell)) setDay(cell, null);
  return typeStatus(cell, status);
}

/** Gives a student who hasn't sent the quiz a day to write it, tomorrow at first, or takes it off. It takes Missing or
    Excused off. */
export function giveLaterDay(cell: Cell, isOn: boolean): Saved {
  const isAside = readMark(cell).locked;
  if (isOn && isAside) {
    const saved = typeStatus(cell, null);
    if (!saved.saved) return saved;
  }
  setDay(cell, isOn ? dayOf(cell) || tomorrow(cell.classId) : null);
  return { saved: true };
}

/** Another day. One before today, or none, leaves the day as it was. */
export function changeLaterDay(cell: Cell, day: string): void {
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day >= classToday(cell.classId)) setDay(cell, day);
}
