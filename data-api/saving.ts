// Where the saves are: what the sync dot shows. Problems show there and nowhere else (CLAUDE.md, rule 5).
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import { _autoUpdate, holdUpdate } from '../shared/auto-update.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getSyncDotState, retryFromSyncDot } from '../shared/data-sync-status.ts';
import { v2Queue } from '../shared/offline-queue.ts';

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

/** Whether there is no internet, as the dot's own words have it. */
export const isOffline = (): boolean => fieldsOf(v2Queue.stats())['online'] === false;

/** Whether the sign-in has ended, so trying again can't help. */
export const isSignedOut = (): boolean =>
  !inDemoMode() && (fieldsOf(v2Queue.stats())['signedOut'] === true || !v2Queue.savedUser());

/** A click on the dot when there is a problem. */
export const trySavingAgain = (): void => {
  retryFromSyncDot();
};

/** Words typed and not saved yet, which a page keeps while FullVision is open. While any are kept, a new release waits:
    it would reload the page and lose them. `about` names them. */
export const keepUnsaved = (about: string, isKept: boolean): void => holdUpdate(about, isKept);

/** Whether any are kept now, so leaving asks first. */
export const hasUnsaved = (): boolean => _autoUpdate.held.size > 0;
