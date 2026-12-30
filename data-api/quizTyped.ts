// What the quiz maker shows of what a teacher has typed: how a key would mark an answer, a number's other forms, an
// Ordering mixed. It asks nothing of the class.
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import type { MadeChoice, MadeNumber, MadeShort } from './quizMade.ts';
import { acceptedAnswers } from './quizMadeSave.ts';
import { keyResult } from '../layer/grades/quiz.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { quizNumberFigure, quizNumberFractions } from '../shared/quiz-number.ts';
import { quizTryChoices } from '../shared/quiz-try-rules.ts';
import { askedOf } from './quizAsked.ts';

/** How the key marks an answer typed in Test an Answer. */
export function testAnswer({ answers, spelling, others }: MadeShort, typed: string): 'right' | 'waiting' | 'wrong' {
  const rules = {
    ignore_caps: spelling.ignoresCapitals,
    ignore_spaces: spelling.ignoresSpaces,
    ignore_accents: spelling.ignoresAccents,
    others,
  };
  const key = { answer: [...acceptedAnswers(answers)], rules };
  const result = keyResult(askedOf({ kind: 'short', points: 1, key }), typed);
  return result === 'right' || result === 'waiting' ? result : 'wrong';
}

/** The fractions a number's answer can be written as: "9/4", "2 1/4". None where it is no simple one, or has a Within. */
export function fractionsOf({ answer, within }: MadeNumber): readonly string[] {
  if (!answer.trim() || within.trim()) return [];
  const { improper, mixed } = fieldsOf(quizNumberFractions(Number(answer.trim())));
  return [improper, mixed].map(textOf).filter(Boolean);
}

/** A number as the teacher would write it: "2.25". */
export const numberWords = (value: number): string => textOf(quizNumberFigure(value));

/** "Dec 9". */
export const madeDayWords = (day: string): string => textOf(formatShortDate(day));

/** An Ordering's items as a new try mixes them, never already right. */
export function mixedItems(key: string, items: readonly MadeChoice[]): readonly MadeChoice[] {
  const choices = items.map(({ id, text }) => ({ id, text }));
  return quizTryChoices({ id: key, kind: 'order', choices }, { seed: 'preview' }) ?? items;
}
