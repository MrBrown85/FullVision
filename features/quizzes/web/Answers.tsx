import type { AnswerMark, QuizAnswer } from '../../../data-api/quizMarks.ts';
import { signOf } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './Answers.module.css';

/** What the student answered, in the order the teacher wrote the questions. */
export function Answers(props: {
  readonly answers: readonly QuizAnswer[];
  /** Not on a Complete/Incomplete quiz, where nothing is right or wrong. */
  readonly isMarked: boolean;
}) {
  const { answers, isMarked } = props;
  return (
    <ol className={css['answers']} aria-label={LABELS.answers}>
      {answers.map(({ id, number, prompt, said, mark }) => (
        <li key={id} className={css['answer']} tabIndex={-1} data-question={id}>
          {isMarked && <Sign mark={mark} />}
          <div className={css['words']}>
            <p>
              <b>Question {number}</b> {prompt}
            </p>
            <p>{said || (isMarked ? LABELS.noAnswer : LABELS.leftBlank)}</p>
            {isMarked && mark.rightAnswer && (
              <p>
                <b>{LABELS.rightAnswer}</b> {mark.rightAnswer}
              </p>
            )}
          </div>
          {isMarked && <Figure mark={mark} />}
        </li>
      ))}
    </ol>
  );
}

function Sign({ mark }: { readonly mark: AnswerMark }) {
  const { sign, name } = signOf(mark);
  return (
    <span className={css['sign']} role="img" aria-label={name} data-result={mark.result} data-level={mark.level}>
      {sign}
    </span>
  );
}

/** Its points, its level, or why it has neither. */
function Figure({ mark }: { readonly mark: AnswerMark }) {
  const { result, points, level, levelName, isFullPoints } = mark;
  if (result === 'waiting') return <span className={css['chip']}>{LABELS.toAssess}</span>;
  if (result === 'out') return <span className={css['chip']}>{signOf(mark).name}</span>;
  if (result === 'level')
    return (
      <span className={css['chip']} data-level={level}>
        {levelName}
      </span>
    );
  return (
    <span className={css['figure']}>
      {isFullPoints && <span className={css['chip']}>{LABELS.fullPoints}</span>} {points}
    </span>
  );
}
