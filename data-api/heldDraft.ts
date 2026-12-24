// Session Expired: the sign-in ran out while the teacher was writing. The box asks for their password over the page, and
// Not now leaves Copy Draft. The words and when it asks are today's (teacher/ui.ts, queueSessionExpiredRetry). With nothing
// half-typed the sync dot says it alone.
import { readAccount } from './account.ts';
import { onChange } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import { tellData } from '../shared/data-heard.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { session } from '../shared/session-calls.ts';

interface Draft {
  /** The box it is typed in: which page's, and about whom. */
  readonly about: string;
  readonly text: string;
}

/** What a teacher's box on screen holds now. */
let writing: Draft | null = null;
/** Taken as the sign-in ran out, and kept when its page is left. `asks`: for the password. Then Copy Draft. */
let held: (Draft & { readonly asks: boolean }) | null = null;
let wasEnded = false;

function hold(next: typeof held): void {
  held = next;
  tellData('saving');
}

onChange(() => {
  const isEnded = fieldsOf(v2Queue.stats())['signedOut'] === true;
  if (isEnded === wasEnded) return;
  wasEnded = isEnded;
  if (!isEnded) hold(null);
  else if (writing) hold({ ...writing, asks: true });
});

/** What is typed in a box, while it is on screen. `text` is null as the box goes: what was held from it stays. */
export function noteWriting(about: string, text: string | null): void {
  if (text === null) {
    if (writing?.about === about) writing = null;
    return;
  }
  writing = text.trim() ? { about, text } : null;
  if (held?.about !== about || held.text === text) return;
  hold(writing || held.asks ? { about, text, asks: held.asks } : null);
}

/** What was being typed when the sign-in ran out. Null at any other time. */
export const readHeldDraft = (): typeof held => held;

/** Not now. */
export const leaveSignedOut = (): void => hold(held?.text.trim() ? { ...held, asks: false } : null);

/** Copy Draft worked. */
export const forgetHeldDraft = (): void => hold(null);

/** The same teacher again, so what waits on this device is sent. Answers with why not, or ''. */
export async function signInAgain(password: string): Promise<string> {
  try {
    await session.signIn(readAccount()?.email ?? '', password);
  } catch (error) {
    return textOf(fieldsOf(error)['message']) || 'Could not restore your session.';
  }
  hold(null);
  // It is sent behind this. The sync dot says how that goes.
  v2Queue.resume().catch(() => {});
  return '';
}
