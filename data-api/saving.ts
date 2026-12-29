// Where the saves are: what the sync dot shows. Problems show there and nowhere else (CLAUDE.md, rule 5).
import { fieldsOf, textOf } from './check.ts';
import { noteChoice } from './changes.ts';
import { askForOlder } from './classObservations.ts';
import './layer.ts';
import { _autoUpdate, holdUpdate } from '../shared/auto-update.ts';
import { _classFresh } from '../shared/data-class-bundle.ts';
import { courseLoadFailed } from '../shared/data-class-loading.ts';
import { getActiveCourse } from '../shared/data-course-list.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { GB } from '../shared/data.ts';
import { getSyncDotState, retryFromSyncDot } from '../shared/data-sync-status.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { openClassId } from './open.ts';
import { readClassAgain } from './readAgain.ts';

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

/** When the server last had everything, as an ISO time. Null when it hasn't yet since FullVision opened. */
export const readLastSynced = (): string | null => textOf(GB.getLastSyncedAt()) || null;

/** Whether there is no internet, as the dot's own words have it. */
export const isOffline = (): boolean => fieldsOf(v2Queue.stats())['online'] === false;

/** Whether the sign-in has ended, so trying again can't help. */
export const isSignedOut = (): boolean =>
  !inDemoMode() && (fieldsOf(v2Queue.stats())['signedOut'] === true || !v2Queue.savedUser());

/** Whether asking the server again may bring what didn't load. */
export const canTryAgain = (): boolean => !isOffline() && !isSignedOut();

/** A click on the dot when there is a problem, or Try Again on a page. The dot asks for a class whose load failed, not for
    one whose check ended with no answer. */
export const trySavingAgain = (): void => {
  retryFromSyncDot();
  const open = openClassId();
  // The dot asks for the class last open that isn't archived.
  if (!open || !_isUuid(open) || (courseLoadFailed(open) && open === getActiveCourse())) return;
  if (!_classFresh[open] && !isOffline()) readClassAgain(open).catch(() => {}); // a load that fails is on the dot already
  askForOlder(open);
  noteChoice(); // the check that starts is told by nothing else
};

/** Words typed and not saved yet, which a page keeps while FullVision is open. While any are kept, a new release waits:
    it would reload the page and lose them. `about` names them. */
export const keepUnsaved = (about: string, isKept: boolean): void => holdUpdate(about, isKept);

/** Whether any are kept now, so leaving asks first. */
export const hasUnsaved = (): boolean => _autoUpdate.held.size > 0;
