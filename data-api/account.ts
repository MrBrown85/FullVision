// Who is signed in, and signing out: what this device keeps goes with them.
import { forgetAccount, forgetClasses as forgetEveryClass } from '../layer/browser-store.ts';
import { fieldsOf, textOf } from './check.ts';
import { deleteForGood } from './deletedObservation.ts';
import { forgetCount } from './iconCount.ts';
import { isDemo, openFullVision } from './open.ts';
import { layer } from './parts.ts';
import { sendReports } from './report.ts';
import { takeBackNow } from './returns.ts';
import { countWaiting } from './saving.ts';
import { filesSent, sendNow, stopSending } from './sending.ts';
import { session } from './session.ts';
import { countUnsent } from './signIn.ts';
import { noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { inDemoMode } from '../shared/session-calls.ts';
import { formatDeletionDeadline, restoreOrSayWhy } from '../shared/sign-in.ts';

// Not today's, which takes the photos still waiting for today's tables too.

interface Account {
  readonly name: string;
  readonly email: string;
  /** The email asked for, until its link is opened. '' when none waits. */
  readonly newEmail: string;
}

let account: Account | null = null;

/** Opens FullVision for whoever is signed in. Nobody is: the browser goes to the sign-in page, and this never answers.
    The classes saved on this device open while the server checks the session, and nothing is sent until it has. Throws when the server
    can't be read and this device holds no classes. */
export async function openSignedIn(): Promise<ClassId | null> {
  const opened = await openFullVision(session.check());
  account = await savedAccount();
  return opened;
}

/** The browser's saved session says who, with no connection too. The Mac's says only the id, and its client answers at
    once. */
async function savedAccount(): Promise<Account | null> {
  try {
    const saved = session.saved();
    if (fieldsOf(saved)['email']) return accountOf(saved);
    return accountOf((await session.client()?.auth.getSession())?.data.session?.user);
  } catch {
    return { name: 'User', email: '', newEmail: '' };
  }
}

function accountOf(user: unknown): Account | null {
  // Demo Mode can open over a sign-in this device still holds.
  if (!user || inDemoMode()) return null;
  const fields = fieldsOf(user);
  const email = textOf(fields['email']);
  return {
    name: textOf(fieldsOf(fields['user_metadata'])['display_name']) || email.split('@')[0] || 'User',
    email,
    // A new password cancels the link and leaves the address behind, without the day it was sent.
    newEmail: fields['email_change_sent_at'] ? textOf(fields['new_email']) : '',
  };
}

/** Takes the server's latest word on who is signed in. */
export function keepAccount(user: unknown): void {
  account = accountOf(user);
  noteChoice();
}

/** Who is signed in. Null in Demo Mode. */
export const readAccount = (): Account | null => account;

/** The teacher's name. Null in Demo Mode. */
export const readTeacherName = (): string | null => account?.name ?? null;

/** What signing out now, or deleting the account, would lose. Null when that is nothing. */
export function unsentWords(unsent: number, going = 'sign out'): string | null {
  if (!unsent) return null;
  return unsent === 1
    ? `1 change hasn’t reached the server yet. If you ${going} now, it will be lost.`
    : `${unsent} changes haven’t reached the server yet. If you ${going} now, they will be lost.`;
}

/** Leaves Demo Mode for the sign-in page, or stops and says what would be lost, as `signOut` does. A teacher can have come
    into Demo Mode still signed in, and leaving signs them out: the sign-in page would send them straight back. */
export async function leaveDemo(address: string, force: boolean): Promise<string | null> {
  const unsent = force ? 0 : await countUnsent();
  if (unsent === 1) return '1 change has not reached the server. Leaving Demo Mode signs out and deletes it.';
  if (unsent) return `${unsent} changes have not reached the server. Leaving Demo Mode signs out and deletes them.`;
  await session.signOut({ redirect: address });
  return null;
}

/** The day this teacher's account will be deleted, when they have asked for that. The Mac asks after signing in, as the
    browser's sign-in does itself (shared/sign-in.ts, promptRestoreAccount). Throws when the account can't be read. */
export async function readDeletionDay(): Promise<string | null> {
  const askedOn = await readClosedOn();
  return askedOn ? formatDeletionDeadline(askedOn) : null;
}

async function readClosedOn(): Promise<string> {
  const user = (await session.client()?.auth.getSession())?.data.session?.user;
  const asks = { p_email: user?.email ?? '', p_display_name: user?.user_metadata?.display_name || null };
  return textOf(fieldsOf(await ask('bootstrap_teacher', asks))['deleted_at']);
}

/** Keeps an account set to be deleted. Null once it is kept, or what to say when it is too late. Throws when the server
    can't be asked. */
export const restoreAccount = (): Promise<string | null> =>
  restoreOrSayWhy(() => ask('restore_teacher', {}), readClosedOn);

/** What Delete Account says before it does it (Colin, Jan 1 2027), with the day everything goes. */
export function deletionWords(): string {
  const day = new Intl.DateTimeFormat('en-CA', { month: 'long', day: 'numeric' }).format(Date.now() + 30 * 86_400_000);
  return `Your account, your classes and your students’ records will be permanently deleted on ${day}. Until then, sign in to restore them. First, check that your grades are saved where your district requires.`;
}

/** What came of Delete Account. Neither: it is deleted, and nobody is signed in. */
export interface Deleting {
  /** What would be lost, so nothing was done: ask, then `force` it. */
  readonly lost: string | null;
  /** Why it was not done. */
  readonly problem: string | null;
}

/** Sets this teacher's account to be deleted in 30 days and signs out of this device, or stops and says why. */
export async function deleteAccount(force: boolean): Promise<Deleting> {
  if (isDemo()) throw new Error('Demo Mode has no account to delete.');
  const unsent = await sendWhatWaits();
  const lost = force ? null : unsentWords(unsent, 'delete your account');
  if (lost) return { lost, problem: null };
  try {
    await ask('soft_delete_teacher', {});
  } catch (error) {
    return { lost: null, problem: fieldsOf(error)['code'] ? NOT_DELETED : NO_ANSWER };
  }
  await leave();
  return { lost: null, problem: null };
}

const NOT_DELETED = 'Something went wrong, and your account is not deleted. Try again in a few minutes.';
/** It may have been heard, and only its answer lost. Asking again is safe: the first day stands. */
const NO_ANSWER =
  'FullVision’s server didn’t answer, so your account may not be deleted. Check your internet, then try again.';

async function ask(name: string, asks: object): Promise<unknown> {
  const answer = await session.client()?.rpc(name, asks);
  if (!answer || answer.error) throw answer?.error ?? new Error('There is no server to ask.');
  return answer.data;
}

/** Nobody is signed in: the classes kept on this device go. What had yet to be sent stays for that teacher's next sign-in. */
export const forgetClasses = (): Promise<void> => forgetEveryClass();

/** Signs out of this device and goes to the sign-in page, or stops and says what would be lost: ask, then `force` it. */
export async function signOut(force: boolean): Promise<string | null> {
  if (isDemo()) {
    deleteForGood();
    stopSending();
    await forgetCount();
    await (await import('./demo.ts')).forgetDemo();
    return leaveDemo('/login.html', force);
  }
  const unsent = await sendWhatWaits();
  const problem = force ? null : unsentWords(unsent);
  if (problem) return problem;
  await leave();
  return null;
}

/** Sends what can be sent. How many changes couldn't be, or were turned down, and would go with this device's copy. */
async function sendWhatWaits(): Promise<number> {
  deleteForGood();
  takeBackNow();
  const { countRefused } = layer();
  if (countWaiting()) {
    await sendNow().catch(() => undefined); // what couldn't go is counted next
    await filesSent();
  }
  // What the server turned down and this device keeps for the teacher would be lost too.
  await sendReports();
  const others = await countUnsent();
  return countWaiting() + (await countRefused()) + others;
}

/** Everything of this teacher's goes from this device, and the sign-in page opens. */
async function leave(): Promise<void> {
  const { teacher } = layer();
  stopSending();
  await forgetCount();
  if (teacher) await forgetAccount(teacher);
  await session.signOut();
}
