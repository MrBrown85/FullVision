import type { AnswerResult } from '../../../data-api/quizMarks.ts';
import { signOf } from '../model/answers.ts';
import css from './Answers.module.css';

/** How an answer is marked: its sign, and its name to a screen reader. */
export function Sign({ result, level = 0 }: { readonly result: AnswerResult; readonly level?: number }) {
  const { sign, name } = signOf(result, level);
  return (
    <span className={css['sign']} role="img" aria-label={name} data-result={result} data-level={level}>
      {sign}
    </span>
  );
}
