// Typing a score straight into a cell of the Scores view.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Saved } from '../../../data-api/marks.ts';
import { benchmarkWords, completeWords, rubricWords } from './grader.ts';

/** A digit opens the cell's box with it, or the cell says what to do. */
export type Typed = { readonly opensWith: string } | { readonly tip: string };

export const statusWords = ({ text }: CellShown): string => (text === 'M' ? 'Marked Missing' : 'Excused');

export function digitTyped(
  digit: string,
  { scoring, onRubric }: Assessment,
  cell: CellShown,
  opensGrader?: boolean,
): Typed {
  if (cell.kind === 'status') return { tip: `${statusWords(cell)}. Take it off in the cell menu to score this work.` };
  if (scoring === 'complete') return { tip: completeWords(opensGrader) };
  if (scoring === 'dibels') return { tip: benchmarkWords(opensGrader) };
  if (onRubric) return { tip: rubricWords(opensGrader) };
  if (scoring === 'points' || /[1-4]/.test(digit)) return { opensWith: digit };
  return { tip: 'Type a level from 1 to 4.' };
}

/** What the box holds before anything is typed: the points, or the nearest whole level. */
export function boxStart({ kind, text, level }: CellShown): string {
  if (kind === 'points') return text;
  return kind === 'level' && level ? String(level) : '';
}

const LEVELS = [1, 2, 3, 4] as const;
type Score =
  | { readonly scoring: 'points'; readonly points: number | null }
  | { readonly scoring: 'levels'; readonly level: (typeof LEVELS)[number] | null };

/** The number in the box, before any rounding: the limits are checked on this. */
export const numberTyped = (text: string): number => Number(text.trim().replace(',', '.'));

/** The score to save, a blank box clearing it. Null saves nothing: the box is as it was, or holds a typo. A level goes to
    every competency, so an unchanged one written back would flatten what each had. */
export function scoreTyped(text: string, start: string, scoring: 'points' | 'levels'): Score | null {
  const typed = text.trim();
  if (typed === start) return null;
  const number = typed ? numberTyped(typed) : null;
  if (Number.isNaN(number)) return null;
  if (scoring === 'points') return { scoring, points: number === null ? null : Math.round(number * 100) / 100 };
  if (number === null) return { scoring, level: null };
  const level = LEVELS.find(each => each === number);
  return level ? { scoring, level } : null;
}

/** What to say when a typed score wasn't saved. A device with no room left shows on the sync dot alone. */
export function refusedWords(answer: Saved): string {
  if (answer.saved || answer.why === 'no room') return '';
  if (answer.why === 'not allowed') return 'Not saved. You can look at this class, but not change it.';
  if (answer.why === 'locked') return 'Not saved. Take off Missing or Excused to score this work.';
  return 'Not saved.';
}

/** Return's words, until the grader is built here, on a score that can be typed. */
export const NO_GRADER =
  'The grader isn’t in the new FullVision yet. Type a score here, or grade in today’s FullVision.';

export const clearedWords = (studentName: string): string => `Score cleared for ${studentName}`;
