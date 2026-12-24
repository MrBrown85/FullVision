import type { StudentId } from '../../../data-api/ids.ts';
import type { QuizQuestion, QuizRow, RowAt } from '../../../data-api/quizQuestions.ts';
import { countAsRight } from '../../../data-api/quizQuestions.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { countAsk } from '../model/asks.ts';
import { LABELS } from '../model/labels.ts';
import links from './Links.module.css';
import type { Grading } from './useGrading.ts';

export interface RowOf {
  readonly grading: Grading;
  readonly question: QuizQuestion;
  readonly row: QuizRow;
}

export const rowAt = ({ grading, question, row }: RowOf): RowAt => ({
  classId: grading.classId,
  assessmentId: grading.assessmentId,
  questionId: question.id,
  rowId: row.id,
});

export function CountAsRight(props: RowOf) {
  const { grading, question, row } = props;
  const count = async () => {
    if (await grading.ask(countAsk(question, row))) await grading.act(() => countAsRight(rowAt(props), true));
  };
  return (
    <button type="button" className={links['link']} onClick={() => void count().catch(reportError)}>
      <Icon name="accept" />
      {LABELS.countAsRight}
    </button>
  );
}

/** A student's name, which opens them By Student. */
export function Name(props: { readonly grading: Grading; readonly id: StudentId; readonly children: string }) {
  return (
    <button
      type="button"
      className={links['link']}
      onClick={() => props.grading.go({ view: 'student', student: props.id })}
    >
      {props.children}
    </button>
  );
}
