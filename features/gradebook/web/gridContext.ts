import { createContext, use } from 'react';
import type { Way } from '../model/moves.ts';

/** What a cell tells the grid it is in. */
export interface GridActions {
  /** The box in the chosen cell is done with: where to go next. Null when the teacher has clicked somewhere else. */
  readonly endTyping: (went: Way | 'stay' | null) => void;
  /** Says why the chosen cell's score was not saved. */
  readonly refuse: (words: string) => void;
}

export const GridContext = createContext<GridActions>({ endTyping: () => undefined, refuse: () => undefined });

export const useGrid = (): GridActions => use(GridContext);
