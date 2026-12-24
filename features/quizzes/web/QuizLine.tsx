import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readQuizPlan } from '../../../data-api/quizConfirm.ts';
import { readQuiz } from '../../../data-api/quizzes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { lineOf } from '../model/card.ts';
import css from './QuizLine.module.css';

const NO_STEPS: readonly string[] = [];

/** "18 Answered · Confirm Levels", on a quiz's card on Assignments. Nothing on work that has no quiz, or until its answers
 * are here. */
export function QuizLine(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** Its answers, or only those of the students whose grade has changed. */
  readonly pageOf: (onlyChanged: boolean) => string;
}) {
  const { classId, assessmentId } = props;
  const quiz = useDoor(() => readQuiz(classId, assessmentId));
  const plan = useDoor(() => readQuizPlan(classId, assessmentId, NO_STEPS));
  if (!quiz || !plan) return null;
  const { words, onlyChanged } = lineOf(quiz, plan);
  return (
    <a className={css['line']} href={props.pageOf(onlyChanged)}>
      {words}
    </a>
  );
}
