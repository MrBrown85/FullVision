// Where the keyboard goes in the Gradebook's grid.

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

/** Tab past a row's end, or Shift+Tab before its start, leaves the grid. */
export const leaves = ({ column }: Place, key: string, hasShift: boolean, columns: number): boolean =>
  key === 'Tab' && (hasShift ? column <= 0 : column >= columns - 1);
