// The question asked before a change that would move a grade, and only then.
import type { ClassState } from '../../../data-api/classes.ts';
import type { GradeMove } from '../../../data-api/classMoves.ts';
import { LABELS } from './labels.ts';

export interface SettingsQuestion {
  readonly title: string;
  readonly words: readonly string[];
  /** The button that goes on. The other is `LABELS.cancel`. */
  readonly yes: string;
}

/** Whether every student and mark of the class is here to be counted. */
export const isCountable = (state: ClassState): boolean => state === 'here' || state === 'offline';

/** "1 student’s grade would change." A student counts once, whichever of their reports would change. */
export function movesSaid(moves: readonly GradeMove[]): string {
  const { size } = new Set(moves.map(({ studentId }) => studentId));
  if (!size) return '';
  return size === 1 ? '1 student’s grade would change.' : `${size} students’ grades would change.`;
}

/** Null when nothing would move. In a class that isn't all here, it says that can't be told. */
export function moveQuestion(
  title: string,
  yes: string,
  why: readonly string[],
  moves: readonly GradeMove[] | null,
): SettingsQuestion | null {
  if (!moves) return { title, words: [LABELS.cantSayMoves], yes };
  return moves.length ? { title, words: [movesSaid(moves), ...why], yes } : null;
}
