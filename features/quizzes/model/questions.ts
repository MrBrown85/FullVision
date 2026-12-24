// What By Question says of each question and of the answers folded into its rows.
import type { QuizQuestion, QuizRow, RowPoints } from '../../../data-api/quizQuestions.ts';
import type { QuizFigure } from './card.ts';
import { plural } from './card.ts';
import { LABELS } from './labels.ts';

/** Beside a question in the list: "2 to Assess", "7 / 10" right, or what was done to it. */
export function questionFigure(question: QuizQuestion): QuizFigure {
  const { forEveryone, waiting, isByLevel, assessed, right } = question;
  const say = (words: string, isChip = false) => ({ words, isChip });
  if (forEveryone === 'dropped') return say(LABELS.dropped);
  if (waiting) return say(`${waiting} to Assess`, true);
  if (forEveryone === 'fullPoints') return say(LABELS.fullPoints);
  return say(isByLevel || !assessed ? '' : `${right} / ${assessed}`);
}

/** Over the answers. '' where nothing is right or wrong. */
export const rightWords = (question: QuizQuestion): string =>
  question.forEveryone !== 'nothing' || question.isByLevel || !question.assessed
    ? ''
    : `${question.right} of ${question.assessed} right`;

/** "4 picked “Stores water”". */
export const mostPickedWords = (question: QuizQuestion): string =>
  question.mostPicked ? `${question.mostPicked.count} picked “${question.mostPicked.words}”` : '';

/** A row's own words, or how many are folded into it. */
export const rowWords = (row: QuizRow): string =>
  row.others.length ? plural(row.others.length, 'Other Answer') : row.words;

/** When a row isn't as the key has it. */
export function changeWords(row: QuizRow): string {
  const { change, counted } = row;
  if (counted.length > 1) return `${counted.length} Counted As Right`;
  return { none: '', some: 'Changed for Some', all: 'Changed for This Answer', counted: 'Counted As Right' }[change];
}

/** In place of a row's points, where they can't be changed: "2 / 2", "Dropped". */
export function fixedPoints(question: QuizQuestion): string {
  const { forEveryone, worth } = question;
  return { dropped: LABELS.dropped, fullPoints: `${worth} / ${worth}`, nothing: '' }[forEveryone];
}

/** Over the answers that stand apart, where others were folded. */
export const onceWords = (question: QuizQuestion): string =>
  question.rows.length && question.once.length
    ? plural(question.once.length, 'Answer Given Once', 'Answers Given Once')
    : '';

/** The most names in the card over a count. */
export const NAMES_SHOWN = 12;

export const showWords = (row: QuizRow): string =>
  row.others.length ? `Show the ${row.who.length} other answers` : `Show the ${row.who.length} who gave this answer`;

export const observeWords = (count: number): string => `${LABELS.observe} for These ${count}`;

/** What the box for an observation starts with. */
export const observationOf = (question: QuizQuestion, title: string, row: QuizRow): string =>
  `Question ${question.number} of ${title}: answered “${row.words}”.`;

/** What a row's points did, beside its Undo. */
export function rowPointsWords(did: RowPoints): string {
  const { points, worth, count, words } = did;
  const who = count === 1 ? '1 student who' : `all ${count} who`;
  return points === null
    ? `Points taken away for ${who} gave this answer.`
    : `${points} of ${worth} for ${who} gave “${words}”.`;
}
