import { createContext, use } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Box } from '../model/act.ts';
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
  /** The box open in it. */
  readonly typing: Box | null;
}

/** And each Class Average. */
export interface AverageProps extends Pick<CellProps, 'classId' | 'column' | 'at' | 'left' | 'isLit'> {
  /** Its work's Class Results are open. */
  readonly isOpen: boolean;
  /** Tab stops at it. */
  readonly isStop: boolean;
  readonly onStop: (at: number) => void;
}

/** Opens the Grader on the student in one row. No such row opens nothing. */
export type OnGrade = (asked: {
  readonly assessmentId: AssessmentId;
  /** The Gradebook's rows, for ‹ and ›. */
  readonly students: readonly Student[];
  readonly row: number;
  /** Where what was pressed is, to grow from. */
  readonly from: DOMRect | null;
  /** Told who it ended on. */
  readonly onClosed: (studentId: StudentId) => void;
}) => void;

/** Class Results, which the page puts beside the Gradebook. */
export interface Results {
  readonly openOn: AssessmentId | null;
  /** `opener` is what was pressed: the keyboard goes back there. */
  readonly open: (assessmentId: AssessmentId, opener: HTMLElement | null) => void;
  readonly toggle: (assessmentId: AssessmentId, opener: HTMLElement | null) => void;
}
