// What the panel says of numbers of students.
import type { Completion } from '../../../data-api/results.ts';

/** "1 student scored 8". */
export const scoredWords = (count: number, points: string): string =>
  `${count} ${count === 1 ? 'student' : 'students'} scored ${points}`;

export const observeName = (count: number): string => `Record an Observation for These ${count}`;

export const withoutName = (count: number, isShown: boolean): string =>
  `${isShown ? 'Hide' : 'Show'} the ${count} Without Comments`;

/** How strong the colour behind a count is, in percent: the largest in the grid is the strongest. */
export const strength = (count: number, most: number): number => Math.round(12 + 28 * (count / Math.max(1, most)));

/** "24 Complete, 1 Incomplete…", for a ring of them. */
export const completionWords = ({ complete, incomplete, unmarked, missing, excused }: Completion): string =>
  [
    `${complete.length} Complete`,
    `${incomplete.length} Incomplete`,
    `${unmarked.length} Unmarked`,
    `${missing.length} Missing`,
    `${excused.length} Excused`,
  ].join(', ');
