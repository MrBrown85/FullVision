// Where the saves are: what the sync dot shows, in today's words. Problems show there and nowhere else (CLAUDE.md, rule 5).
import { note } from '../data-api/news.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { couldNotOpen, isDemo, isHere, openClassId } from './open.ts';
import { layer } from './parts.ts';
import { readClassAgain } from './readAgain.ts';
import { readLastAnswer, readLine, sendNow } from './sending.ts';
import { readBefore, sendBeforeAgain } from './todaysWaiting.ts';

export { hasUnsaved, keepUnsaved } from '../data-api/unsaved.ts';

interface Saving {
  /** saved: the server has everything. saving: some is on its way. problem: `words` says what, and it is kept here. */
  readonly state: 'saved' | 'saving' | 'problem';
  readonly words: string;
}

export type { Saving };

const SAVED: Saving = { state: 'saved', words: 'All changes saved' };

const SYNCING: Saving = { state: 'saving', words: 'Syncing...' };

const NOT_SAVED = "Some changes couldn't be saved";

const NOT_LOADED = "Couldn't load this class.";

function problem(): string {
  const { hasProblem, isDeviceFull } = layer().changes.saving();
  if (isDeviceFull) return "This device's storage is full, so recent changes may not be saved";
  // Before what was turned down: this one the teacher can put right.
  if (isSignedOut() && isWaiting()) return 'Signed out — changes are waiting until you sign in';
  if (hasProblem || readBefore() === 'refused') return NOT_SAVED;
  const open = openClassId();
  if (open && couldNotOpen(open) && !isHere(open)) return NOT_LOADED;
  if (!isWaiting()) return '';
  if (isOffline() || readLine() === 'silent') return 'Offline — changes are saved on this device';
  return readLine() === 'trouble' ? NOT_SAVED : '';
}

/** How much has yet to reach the server: changes, and files. */
export const countWaiting = (): number => layer().changes.saving().waiting + layer().files.left();

/** Whether anything has yet to go: with those, a problem report (data-api/report.ts) and what the iPhone had from before it
    was updated. Those two go by today's queue, which signing out counts for itself. */
const isWaiting = (): boolean =>
  countWaiting() + v2Queue.queued('submit_support_report').length > 0 || readBefore() !== null;

v2Queue.subscribe(() => note({ saving: true }));

let last: Saving = SAVED;

/** The same object until the answer changes, so React can compare it. */
export function readSaving(): Saving {
  const words = problem();
  const now: Saving = words ? { state: 'problem', words } : isWaiting() && !isDemo() ? SYNCING : SAVED;
  if (last.state !== now.state || last.words !== now.words) last = now;
  return last;
}

/** When the server last had everything, as an ISO time. Null when it hasn't yet since FullVision opened. */
export const readLastSynced = (): string | null => (isDemo() ? null : readLastAnswer());

/** Whether there is no internet. */
export const isOffline = (): boolean => navigator.onLine === false;

/** Whether the sign-in has ended, so trying again can't help. */
export const isSignedOut = (): boolean => !isDemo() && readLine() === 'signed out';

/** Whether asking the server again may bring what didn't load. */
export const canTryAgain = (): boolean => !isOffline() && !isSignedOut();

/** A click on the dot when there is a problem, or Try Again on a page. */
export const trySavingAgain = (): void => {
  sendBeforeAgain();
  const open = openClassId();
  const again = open && !isHere(open) ? readClassAgain(open) : sendNow();
  again.catch(() => undefined); // the dot says so
};
