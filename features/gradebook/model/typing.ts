// Typing a score straight into a cell of the Scores view.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import { hasStatus } from './cellWords.ts';

export { refusedWords } from '../../../data-api/marks.ts';

/** A digit opens the cell's box with it, or the cell says what to do. */
export type Typed = { readonly opensWith: string } | { readonly tip: string };

export const LEVEL_WORDS = 'Type a level from 1 to 4.';

const COMPLETE_WORDS = 'Complete or Incomplete work is marked in the grader. Press Return to open it.';
export const BENCHMARK_WORDS = 'Press Return to enter the scores.';
export const RUBRIC_WORDS = 'Scored on the rubric. Press Return to open it.';

/** Work no box in Scores takes, whatever is on it: it is marked in the Grader. */
export const isForGrader = ({ scoring, onRubric }: Assessment): boolean =>
  scoring === 'complete' || scoring === 'dibels' || onRubric;

export const statusWords = ({ kind }: CellShown): string => (kind === 'missing' ? 'Marked Missing' : 'Excused');

export function digitTyped(digit: string, { scoring, onRubric }: Assessment, cell: CellShown): Typed {
  if (hasStatus(cell)) return { tip: `${statusWords(cell)}. Take it off in the cell menu to score this work.` };
  if (scoring === 'complete') return { tip: COMPLETE_WORDS };
  if (scoring === 'dibels') return { tip: BENCHMARK_WORDS };
  if (onRubric) return { tip: RUBRIC_WORDS };
  if (scoring === 'points' || /[1-4]/.test(digit)) return { opensWith: digit };
  return { tip: LEVEL_WORDS };
}

/** Why Delete leaves this score. '' when it clears it. Complete or Incomplete has no box, and is cleared all the same. */
export function whyKept(assessment: Assessment, cell: CellShown): string {
  if (assessment.scoring === 'complete' && !hasStatus(cell)) return '';
  const typed = digitTyped('1', assessment, cell); // a key all work is scored with
  return 'tip' in typed ? typed.tip : '';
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

/** The score to save, a blank box clearing it. Null saves nothing: nobody typed in the box, or it holds a typo. A level
    goes to every competency, so one nobody typed, written back, would flatten what each had. */
export function scoreTyped(text: string, isTyped: boolean, scoring: 'points' | 'levels'): Score | null {
  const typed = text.trim();
  if (!isTyped) return null;
  const number = typed ? numberTyped(typed) : null;
  if (Number.isNaN(number)) return null;
  if (scoring === 'points') return { scoring, points: number === null ? null : Math.round(number * 100) / 100 };
  if (number === null) return { scoring, level: null };
  const level = LEVELS.find(each => each === number);
  return level ? { scoring, level } : null;
}

export const clearedWords = (studentName: string): string => `Score cleared for ${studentName}`;
