// What the panel says of numbers of students.
import type { Completion, Standing } from '../../../data-api/results.ts';
import { LABELS } from './labels.ts';

/** "1 student scored 8". */
export const scoredWords = (count: number, points: string): string =>
  `${count} ${count === 1 ? 'student' : 'students'} scored ${points}`;

export const observeName = (count: number): string =>
  `${LABELS.record} for ${count === 1 ? 'This Student' : `These ${count}`}`;

export const withoutName = (count: number, isShown: boolean): string =>
  `${isShown ? 'Hide' : 'Show'} the ${count} Without Comments`;

/** How strong the colour behind a count is, in percent: the largest in the grid is the strongest. */
export const strength = (count: number, most: number): number => Math.round(12 + 28 * (count / Math.max(1, most)));

/** How many have done the work, or not, and why. */
export interface CompletionPart {
  readonly kind: 'complete' | 'incomplete' | 'unmarked' | 'missing' | 'excused';
  readonly name: string;
  readonly count: number;
}

/** Over those with either. */
export const MISSING_OR_EXCUSED = `${LABELS.missing} or ${LABELS.excused}`;

/** In the order they go round the ring. */
export const completionParts = (of: Completion): readonly CompletionPart[] => [
  { kind: 'complete', name: LABELS.complete, count: of.complete.length },
  { kind: 'incomplete', name: LABELS.incomplete, count: of.incomplete.length },
  { kind: 'unmarked', name: LABELS.unmarked, count: of.unmarked.length },
  { kind: 'missing', name: LABELS.missing, count: of.missing.length },
  { kind: 'excused', name: LABELS.excused, count: of.excused.length },
];

/** "24 Complete, 1 Incomplete…", for a ring of them. */
export const completionWords = (of: Completion): string =>
  completionParts(of)
    .map(({ count, name }) => `${count} ${name}`)
    .join(', ');

/** "5 Developing on Communication", for a count in the grid. */
export const countWords = (count: number, level: string, row: string): string => `${count} ${level} on ${row}`;

/** "4 Strategic at Middle of Year", for a part of a window. */
export const readersWords = (count: number, level: string, window: string): string => `${count} ${level} at ${window}`;

/** Beside the counts, on points. */
export const scoredLead = ({ scored, total }: Pick<Standing, 'scored' | 'total'>): string =>
  `${scored} of ${total} Scored`;
