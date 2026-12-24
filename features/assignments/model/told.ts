// What the Assignments page tells the teacher after a press: what was done, with the way to take it back, or why nothing
// was saved.
import type { ChangeId } from '../../../data-api/ids.ts';
import type { Saved } from '../../../data-api/marks.ts';
import { refusedWords } from '../../../data-api/marks.ts';

export interface Told {
  readonly words: string;
  /** In milliseconds. */
  readonly lasts: number;
  /** What its Undo takes back (`undoChange`). Null for no Undo. */
  readonly change: ChangeId | null;
  /** A block's Return, which goes once the message does. */
  readonly isReturn?: true;
}

const DONE_LASTS = 10_000;
const REFUSED_LASTS = 6000;

/** Null for ''. */
export const refused = (words: string): Told | null => (words ? { words, lasts: REFUSED_LASTS, change: null } : null);
export const refusedOf = (answer: Saved): Told | null => refused(refusedWords(answer));

/** Something done that has no Undo. Null for ''. */
export const said = refused;

/** Something done, offered back. Null when nothing changed. */
export const done = (words: string, change: ChangeId | null, lasts = DONE_LASTS): Told | null =>
  change && { words, lasts, change };
