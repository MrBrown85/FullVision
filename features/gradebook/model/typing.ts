// Typing a score straight into a cell of the Scores view.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Saved } from '../../../data-api/marks.ts';
import { hasStatus } from './cellWords.ts';

/** A digit opens the cell's box with it, or the cell says what to do. */
export type Typed = { readonly opensWith: string } | { readonly tip: string };

export const LEVEL_WORDS = 'Type a level from 1 to 4.';

// Until the grader is built here: where to mark what a cell can't take.
const COMPLETE_WORDS = 'Mark this Complete or Incomplete in Competencies.';
export const BENCHMARK_WORDS = 'Enter these scores in today’s FullVision.';
export const RUBRIC_WORDS = 'Scored on the rubric. Open it in today’s FullVision.';

export const statusWords = ({ kind }: CellShown): string => (kind === 'missing' ? 'Marked Missing' : 'Excused');

export function digitTyped(digit: string, { scoring, onRubric }: Assessment, cell: CellShown): Typed {
  if (hasStatus(cell)) return { tip: `${statusWords(cell)}. Take it off in the cell menu to score this work.` };
  if (scoring === 'complete') return { tip: COMPLETE_WORDS };
  if (scoring === 'dibels') return { tip: BENCHMARK_WORDS };
  if (onRubric) return { tip: RUBRIC_WORDS };
  if (scoring === 'points' || /[1-4]/.test(digit)) return { opensWith: digit };
  return { tip: LEVEL_WORDS };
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

/** What to say when a typed score wasn't saved. A device with no room left shows on the sync dot alone. */
export function refusedWords(answer: Saved): string {
  if (answer.saved || answer.why === 'no room') return '';
  if (answer.why === 'not allowed') return 'Not saved. You can look at this class, but not change it.';
  if (answer.why === 'locked') return 'Not saved. Take off Missing or Excused to change this score.';
  return 'Not saved.';
}

/** Return's words on a score until the grader is built here. */
export const NO_GRADER =
  'The grader isn’t in the new FullVision yet. Type a score here, or grade in today’s FullVision.';

export const clearedWords = (studentName: string): string => `Score cleared for ${studentName}`;
