// Where the keyboard goes in the Gradebook's grid.
import type { View } from './gridColumns.ts';

/** A cell by its place on screen. Column -1 is the student's name. */
export interface Place {
  readonly row: number;
  readonly column: number;
}

export const NAME = -1;

export type Way = 'up' | 'down' | 'left' | 'right';

const KEYS: Readonly<Record<string, Way>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** Which way a key goes. Tab is right, and with Shift left. */
export const wayOf = (key: string, hasShift: boolean): Way | null =>
  key === 'Tab' ? (hasShift ? 'left' : 'right') : (KEYS[key] ?? null);

/** One step, stopping at the grid's edges. */
export function moved({ row, column }: Place, way: Way, rows: number, columns: number): Place {
  const down = { up: -1, down: 1, left: 0, right: 0 }[way];
  const across = { up: 0, down: 0, left: -1, right: 1 }[way];
  return {
    row: Math.max(0, Math.min(rows - 1, row + down)),
    column: Math.max(NAME, Math.min(columns - 1, column + across)),
  };
}

/** Where a key goes from a cell: a place, or out of the grid. Null when it is no key for moving. */
export type Step = (at: Place, key: string, hasShift: boolean, rows: number, columns: number) => Place | 'out' | null;

/** In Scores, every key stops at the edges. In both views, Tab past a row's end, or Shift+Tab before its start, leaves the grid. */
export const stepInScores: Step = (at, key, hasShift, rows, columns) => {
  const way = wayOf(key, hasShift);
  const isPast = hasShift ? at.column <= 0 : at.column >= columns - 1;
  if (key === 'Tab' && isPast) return 'out';
  return way && moved(at, way, rows, columns);
};

/** In Competencies, → goes on to the next row. */
export const stepInCompetencies: Step = (at, key, hasShift, rows, columns) =>
  key === 'ArrowRight' && at.column === columns - 1 && at.row < rows - 1
    ? { row: at.row + 1, column: 0 }
    : stepInScores(at, key, hasShift, rows, columns);

/** With no cell chosen yet, ↓ or → takes the first score. Any other key is not the grid's. */
export const firstPlace = (key: string): Place | null =>
  key === 'ArrowDown' || key === 'ArrowRight' ? { row: 0, column: 0 } : null;

/** A step for a screen that asks from another engine: the Mac's. */
export interface Stepped {
  /** Where the key goes. Null when it is no key for moving, or it leaves the grid. */
  readonly place: Place | null;
  /** Tab past the end of a row: the keyboard goes on to what is after the grid. */
  readonly leaves: boolean;
}

export function stepped(
  view: View,
  at: Place | null,
  key: string,
  hasShift: boolean,
  rows: number,
  columns: number,
): Stepped {
  if (!at) return { place: firstPlace(key), leaves: key === 'Tab' };
  const next = (view === 'scores' ? stepInScores : stepInCompetencies)(at, key, hasShift, rows, columns);
  return next === 'out' ? { place: null, leaves: true } : { place: next, leaves: false };
}

/** Where a key goes from one heading to another. Null when it is no key for that, or there is no heading there. */
export function headingAfter(at: number, key: string, count: number): number | null {
  const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: count - 1 }[key];
  return next === undefined || next < 0 || next >= count || next === at ? null : next;
}
