// The settings of a class its grades are worked out by, and how each is read.
import { amount, choice, isFields, isOn, isOnUnlessOff, number, oneOf, text, whole, words } from './reads.ts';
import type { Put } from './reads.ts';

/** One reporting term. Days are YYYY-MM-DD. */
interface Term {
  readonly number: number;
  readonly name: string;
  readonly starts: string;
  readonly ends: string;
}

const terms = (put: Put): readonly Term[] | null =>
  Array.isArray(put)
    ? put.filter(isFields).map(term => ({
        number: number(term.number),
        name: text(term.name),
        starts: text(term.starts),
        ends: text(term.ends),
      }))
    : null;

export const GRADING_FIELDS = {
  grade: words,
  timeZone: (put: Put) => text(put) || 'America/Vancouver',
  terms,
  gradingStyle: oneOf('proficiency', 'letter', 'both'),
  method: oneOf('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  decay: amount,
  recentLimit: amount,
  foldersAsOne: isOnUnlessOff,
  coursesEqual: isOn,
  scale: whole,
  typeWeights: whole,
  roundPercent: choice,
} as const;

export type GradingSettings = {
  readonly [Name in keyof typeof GRADING_FIELDS]: ReturnType<(typeof GRADING_FIELDS)[Name]>;
};
