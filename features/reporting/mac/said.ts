// What a press did, for the Mac. The way to take it back can't cross to Swift, so it waits here: the page has one message
// at a time, and this is always the last one's.
import type { Added, Told } from '../model/act.ts';

export interface PressSaid {
  /** The id of the sentence just put in, to ring. '' for none. */
  readonly added: string;
  /** '' for no message. */
  readonly words: string;
  readonly canUndo: boolean;
}

type Waiting = Told & { readonly end?: () => void };
let last: Waiting | null = null;

/** The message is gone, or another takes its place: it can't be taken back any more. */
export function commentSaidGone(): void {
  const gone = last;
  last = null;
  gone?.end?.();
}

export function takeBackComment(): void {
  const undo = last?.undo;
  last = null; // taken back, so it never ends
  undo?.();
}

export function said(answer: Added | Waiting): PressSaid | null {
  if (!answer) return null;
  if ('added' in answer) return { added: answer.added, words: '', canUndo: false };
  commentSaidGone();
  last = answer;
  return { added: '', words: answer.words, canUndo: answer.undo !== null };
}
