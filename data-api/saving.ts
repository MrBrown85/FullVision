// Where the saves are: what the sync dot shows. Problems show there and nowhere else (CLAUDE.md, rule 5).
import { fieldsOf, textOf } from './check.ts';
import { getSyncDotState, retryFromSyncDot } from './layer.ts';

export interface Saving {
  /** saved: the server has everything. saving: some is on its way. problem: `words` says what, and it is kept here. */
  readonly state: 'saved' | 'saving' | 'problem';
  readonly words: string;
}

let last: Saving = { state: 'saved', words: '' };

/** The same object until the answer changes, so React can compare it. */
export function readSaving(): Saving {
  const { status, title } = fieldsOf(getSyncDotState());
  const state = status === 'idle' ? 'saved' : status === 'syncing' ? 'saving' : 'problem';
  const words = textOf(title);
  if (last.state !== state || last.words !== words) last = { state, words };
  return last;
}

/** A click on the dot when there is a problem. */
export const trySavingAgain = (): void => {
  retryFromSyncDot();
};
