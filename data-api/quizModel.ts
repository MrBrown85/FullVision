// What every quiz screen asks of a class: the quiz with each student's tries, how they are marked and what they suggest.
// This is the only file of a quiz's marking that reads the data layer; the new one has its own (door/quizModel.ts).
// Everything is shared/quiz-model.ts's and calc.ts's.
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { quizSuggestions, studentPointsReading } from '../shared/calc.ts';
import { isCompletionScored } from '../shared/constants.ts';
import { getGradingScale } from '../shared/data-courses-terms.ts';
import { quizLaterDay, quizLaterOn, quizLaterWaiting, quizLaterWord } from '../shared/data-quiz-later.ts';
import { getQuiz } from '../shared/data-quizzes.ts';
import { GradeState } from '../shared/grade-state.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';

export type QuizScoring = 'levels' | 'points' | 'complete';

/** A level the teacher moved before confirming, by "student|competency". */
export type Moved = Readonly<Record<string, { readonly level: number; readonly mod: number }>>;

/** Null until its answers are here (quizLoads.ts), and for an assessment with no quiz. */
export function modelOf(classId: ClassId, assessmentId: AssessmentId, moved: Moved | null = null): Fields | null {
  const found: unknown = pieceOf(classId, assessmentId) && QuizModel.model(classId, assessmentId, moved);
  return found ? fieldsOf(found) : null;
}

export const scoringOf = (model: Fields): QuizScoring => {
  if (!model['points']) return 'levels';
  return isCompletionScored(fieldsOf(model['a'])) ? 'complete' : 'points';
};

export const passagesOf = (model: Fields): readonly Fields[] =>
  listOf(fieldsOf(getQuiz(textOf(model['cid']), textOf(model['aid'])))['passages']).map(fieldsOf);

/** How a question marks the first of these when it isn't dropped or given to everyone. `sent`: as the model has a try. */
export const plainMark = (question: Fields, sent: Fields): Fields =>
  fieldsOf(QuizModel.markPlain(handBack(question), [handBack(sent)]));

/** What each competency comes to on one try, as if it were the only one sent. */
export function aloneOn(model: Fields, sent: Fields): readonly Fields[] {
  const settings = {
    tries: 1,
    scoring: 'competencies',
    tagIds: listOf(model['tags']).map(tag => fieldsOf(tag)['id']),
    back: fieldsOf(model['quiz'])['corrections'] ?? null,
  };
  const scale: unknown = getGradingScale(textOf(model['cid']));
  const questions = [...listOf(model['questions'])].map(fieldsOf);
  return listOf(
    fieldsOf(quizSuggestions(handBack(questions), null, [handBack(sent)], handBack(settings), handBack(scale)))[
      'competencies'
    ],
  ).map(fieldsOf);
}

/** "8", "10", "80%" and "8 / 10 · 80%", out of the student's own total, or of `total`. */
export function pointsRead(model: Fields, studentId: unknown, points: number, total?: number | null) {
  const read = studentPointsReading(textOf(model['cid']), textOf(studentId), handBack(model['a']), points, total);
  const { score, outOf, percent, text } = fieldsOf(read);
  return { score: textOf(score), outOf: textOf(outOf), percent: textOf(percent), text: textOf(text) };
}

export const standsAt = ({ classId, assessmentId, studentId }: Cell): 'draft' | 'returned' | null => {
  const stands: unknown = GradeState.stateOf(classId, studentId, assessmentId);
  if (stands === GradeState.DRAFT) return 'draft';
  return stands === GradeState.RETURNED ? 'returned' : null;
};

/* ── A day of their own to write it ───────────────────────────── */

export const takesLater = (classId: ClassId): boolean => Boolean(quizLaterOn(classId));
/** '' for none, and for one marked Missing or Excused. */
export const laterDayOf = ({ classId, assessmentId, studentId }: Cell): string =>
  textOf(quizLaterDay(classId, assessmentId, studentId));
/** "Writes Dec 9" */
export const laterWord = (classId: ClassId, day: string): string => quizLaterWord(classId, day);
/** Who the right answers wait for. */
export const waitsForIn = (classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  listOf(quizLaterWaiting(classId, assessmentId)).map(toStudentId);
