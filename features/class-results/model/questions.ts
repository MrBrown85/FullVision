// What Results by Question says of each question of a quiz.
import type { QuestionResult } from '../../../data-api/quizResults.ts';

export const BY_QUESTION = 'Results by Question';

/** "10 Questions", beside the heading. */
export const questionsCount = (count: number): string => `${count} ${count === 1 ? 'Question' : 'Questions'}`;

/** The marks counted, and the colours of the bar. */
export const QUESTION_MARKS = [
  { id: 'right', sign: '✓', name: 'Right' },
  { id: 'partly', sign: '½', name: 'Partly Right' },
  { id: 'wrong', sign: '✗', name: 'Not Right' },
] as const;

export const NO_ANSWER = 'No Answer';

/** "Most Picked Wrong: “Stem” (4)". '' for none. */
export const mostWrongWords = (result: QuestionResult): string =>
  result.mostWrong ? `Most Picked Wrong: “${result.mostWrong.words}” (${result.mostWrong.count})` : '';

export const toAssessWords = (result: QuestionResult): string => (result.waiting ? `${result.waiting} to Assess` : '');

/** The share right of those assessed: "–" for none. */
export const shareWords = (result: QuestionResult): string => (result.percent === null ? '–' : `${result.percent}%`);

function countsSpoken(result: QuestionResult): string {
  const { levels, wrong, waiting, percent } = result;
  const marks = levels.length
    ? [...levels.map(({ name, count }) => `${count} ${name}`), wrong ? `${wrong} ${NO_ANSWER}` : '']
    : QUESTION_MARKS.map(({ id, name }) => `${result[id]} ${name}`);
  return [...marks, waiting ? toAssessWords(result) : '', percent === null ? '' : `${percent}% right`]
    .filter(Boolean)
    .join(', ');
}

/** The row to a screen reader, in one sentence. */
export function questionSpoken(result: QuestionResult): string {
  const { number, passage, prompt, picture, isDropped, isFullPoints } = result;
  const asks = `Question ${number}, ${passage && `under the passage ${passage}, `}${prompt}`;
  if (isDropped) return `${asks}. Dropped. Open this question`;
  return [
    asks + (picture ? ', with a picture' : ''),
    isFullPoints ? 'Full Points for everyone' : '',
    countsSpoken(result),
    mostWrongWords(result),
    'Open this question',
  ]
    .filter(Boolean)
    .join('. ');
}
