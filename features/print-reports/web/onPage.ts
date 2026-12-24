// What a teacher can do to a report where it prints: only in One Student, and never on paper. With none of it given, a
// part is drawn bare.
import type { KeyboardEvent, PointerEvent } from 'react';
import { createContext, use } from 'react';
import type { Student } from '../../../data-api/students.ts';
import type { PartKey, WordedKey } from '../model/partList.ts';
import type { RowRef } from '../model/setup.ts';
import type { RowAt, WordsAt } from '../model/wordsAt.ts';
import type { Comments } from './useComments.ts';

/** A row to type in, not saved until it has words. */
export interface NewRow {
  readonly of: WordedKey;
  readonly in: 'statement' | 'checks' | 'fields' | 'open';
  readonly i: number;
  /** The heading a statement goes under. */
  readonly group: string;
}

/** Typing over a form's words, and adding, moving and removing its rows. */
export interface WordsActs {
  readonly typed: (key: WordedKey, at: WordsAt, text: string) => void;
  readonly pressed: (key: WordedKey, at: WordsAt, event: KeyboardEvent<HTMLElement>) => void;
  readonly pasted: (key: WordedKey, at: WordsAt, text: string) => void;
  readonly newRow: NewRow | null;
  readonly add: (row: NewRow) => void;
  /** What was typed in the new row. Blank, it goes away. */
  readonly fill: (text: string, isByEnter: boolean) => void;
  readonly addHeading: (key: WordedKey, i: number) => void;
  readonly openMenu: (key: WordedKey, at: RowAt, button: HTMLElement) => void;
  readonly grip: (key: WordedKey, at: RowAt) => { readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void };
  /** The row being dragged, and the one it would go above. */
  readonly markOf: (key: WordedKey, at: RowAt) => 'held' | 'before' | undefined;
}

/** Rows of a part that are left off, and the way back. */
export interface Gone {
  readonly words: string;
  readonly label: string;
  /** Null for rows the class left off, when changes are for one student. */
  readonly show: (() => void) | null;
}

export interface OnPage extends WordsActs {
  readonly student: Student;
  readonly comments: Comments;
  readonly nameOf: (key: PartKey) => string;
  readonly hide: (key: PartKey) => void;
  readonly goneFrom: (key: PartKey) => Gone | null;
  readonly takeOff: (key: PartKey, row: RowRef) => void;
  /** Whether rows of this part can be taken off one at a time: not Missing Work's. */
  readonly canTakeOff: (key: PartKey) => boolean;
  readonly rename: (key: PartKey, title: string) => void;
}

export const OnPageContext = createContext<OnPage | null>(null);
export const useOnPage = () => use(OnPageContext);
