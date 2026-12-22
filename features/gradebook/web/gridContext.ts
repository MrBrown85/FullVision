import { createContext, use } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { GridColumn } from '../model/gridColumns.ts';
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

/** What is being typed into a cell. */
export interface Typing {
  /** The digit that opened the box; null opens it on the score. */
  readonly digit: string | null;
}

/** What the sheet gives each score it draws, in either view. */
export interface CellProps {
  readonly classId: ClassId;
  readonly student: Student;
  readonly column: GridColumn;
  readonly id: string;
  readonly row: number;
  /** Its column's place, from 0. */
  readonly at: number;
  /** From the sheet's left edge. */
  readonly left: number;
  readonly isChosen: boolean;
  /** The pointer is on its column. */
  readonly isLit: boolean;
  readonly typing: Typing | null;
}

/** And each Class Average. */
export type AverageProps = Pick<CellProps, 'classId' | 'column' | 'at' | 'left' | 'isLit'>;
