import { createContext, use } from 'react';
import type { ClassId, RowId } from '../../../../data-api/ids.ts';
import type { RubricRow, WholeRubric } from '../../../../data-api/wholeRubric.ts';

/** What is open over the rubric being written: one thing at a time. */
export type OpenPart =
  | { readonly what: 'level'; readonly k: number }
  /** A row's Weight and Points. */
  | { readonly what: 'row'; readonly id: RowId }
  /** Competencies, for a row, for the whole rubric (null), or for a new row. */
  | { readonly what: 'tags'; readonly id: RowId | 'new' | null; readonly isUp: boolean };

/** What every part of the editor is given. */
export interface Editing {
  readonly classId: ClassId;
  readonly rubric: WholeRubric;
  readonly change: (change: (rubric: WholeRubric) => WholeRubric) => void;
  readonly changeRow: (id: RowId, change: (row: RubricRow) => RubricRow) => void;
  readonly open: OpenPart | null;
  readonly setOpen: (open: OpenPart | null) => void;
  /** Whose comments are open to write: a row's, or those on the whole piece. */
  readonly comments: RowId | 'overall' | null;
  readonly setComments: (at: RowId | 'overall') => void;
  /** How many students are scored on each row, in the window alone. */
  readonly scored: Readonly<Record<string, number>>;
  /** Under a row's name: Grade Individually. */
  readonly each: (row: RubricRow) => React.ReactNode;
}

export const EditingContext = createContext<Editing | null>(null);

export function useEditing(): Editing {
  const editing = use(EditingContext);
  if (!editing) throw new Error('A part of the rubric editor is outside it.');
  return editing;
}

const ROOM = 340;

/** Whether a list opens over its button: there is no room under it. */
export function opensUp(button: HTMLElement): boolean {
  const { top, bottom } = button.getBoundingClientRect();
  return window.innerHeight - bottom < ROOM && top > ROOM;
}
