// What the Assignments page tells the teacher after a press: what was done, with the way to take it back, or why nothing
// was saved.
import type { GraderTold } from '../../../data-api/gradePresses.ts';
import type { ChangeId } from '../../../data-api/ids.ts';

export { refusedOf, told as refused } from '../../../data-api/gradePresses.ts';

export interface Told extends GraderTold {
  /** A block's Return, which goes once the message does. */
  readonly isReturn?: true;
}

const DONE_LASTS = 10_000;

/** Something done, offered back. Null when nothing changed. */
export const done = (words: string, change: ChangeId | null, lasts = DONE_LASTS): Told | null =>
  change && { words, lasts, change };
