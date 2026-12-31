// Who is signed in, and signing out: what this device keeps goes with them.
import '../data-api/layer.ts';
import { sendHeld } from '../data-api/heldSave.ts';
import { forgetAccount } from '../layer/browser-store.ts';
import { fieldsOf, numberOf, textOf } from '../data-api/check.ts';
import { countUnsent } from './signIn.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { deleteForGood } from './deletedObservation.ts';
import { forgetCount } from './iconCount.ts';
import { isDemo, openFullVision } from './open.ts';
import { layer } from './parts.ts';
import { takeBackNow } from './returns.ts';
import { countWaiting } from './saving.ts';
import { filesSent, sendNow, stopSending } from './sending.ts';
import { session } from './session.ts';
import { countGivenUp } from './todaysWaiting.ts';
import { noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { inDemoMode, leaveDemoMode, leaveDemoUnsentText } from '../shared/data-demo.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { formatDeletionDeadline } from '../shared/sign-in.ts';

// Not today's, which takes the photos still waiting for today's tables too.
export { forgetClasses } from '../layer/browser-store.ts';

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
  // Not the same as having no classes, so it must not look like it.
  if (!opened && isSupabaseDegraded()) throw new Error('The class list could not be read, and none is saved here.');
  account = await savedAccount();
  return opened;
}

/** The browser's saved session says who, with no connection too. The Mac's says only the id, and its client answers at
    once. */
async function savedAccount(): Promise<Account | null> {
  try {
    const saved = v2Queue.savedUser();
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

/** What signing out now would lose. Null when that is nothing. */
export function unsentWords(unsent: number): string | null {
  if (!unsent) return null;
  return unsent === 1
    ? '1 change hasn’t reached the server yet. If you sign out now, it will be lost.'
    : `${unsent} changes haven’t reached the server yet. If you sign out now, they will be lost.`;
}

/** Leaves Demo Mode for the sign-in page, or stops and says what would be lost, as `signOut` does. */
export async function leaveDemo(address: string, force: boolean): Promise<string | null> {
  const unsent = numberOf((await leaveDemoMode(address, { force }))?.unsent) ?? 0;
  return unsent ? leaveDemoUnsentText(unsent) : null;
}

/** The day this teacher's account will be deleted, when they have asked for that. The Mac asks after signing in, as the
    browser's sign-in does itself (shared/sign-in.ts, promptRestoreAccount). Throws when the account can't be read. */
export async function readDeletionDay(): Promise<string | null> {
  const user = (await session.client()?.auth.getSession())?.data.session?.user;
  const asks = { p_email: user?.email ?? '', p_display_name: user?.user_metadata?.display_name || null };
  const teacher = fieldsOf(await ask('bootstrap_teacher', asks));
  const askedOn = textOf(teacher['deleted_at']);
  return askedOn ? formatDeletionDeadline(askedOn) : null;
}

/** Keeps an account set to be deleted. */
export async function restoreAccount(): Promise<void> {
  await ask('restore_teacher', {});
}

async function ask(name: string, asks: object): Promise<unknown> {
  const answer = await session.client()?.rpc(name, asks);
  if (!answer || answer.error) throw answer?.error ?? new Error('There is no server to ask.');
  return answer.data;
}

/** Signs out of this device and goes to the sign-in page, or stops and says what would be lost: ask, then `force` it. */
export async function signOut(force: boolean): Promise<string | null> {
  deleteForGood();
  sendHeld();
  if (isDemo()) {
    stopSending();
    await forgetCount();
    await (await import('./demo.ts')).forgetDemo();
    return leaveDemo('/login.html', force);
  }
  takeBackNow();
  const { teacher, countRefused } = layer();
  if (countWaiting()) {
    await sendNow().catch(() => undefined); // what couldn't go is counted next
    await filesSent();
  }
  // What the server turned down and this device keeps for the teacher would be lost too.
  const problem = force ? null : unsentWords(countWaiting() + (await countRefused()) + (await countTodays()));
  if (problem) return problem;
  stopSending();
  await forgetCount();
  if (teacher) await forgetAccount(teacher);
  await session.signOut({ force: true });
  return null;
}

/** What today's app had yet to send from this device before the switch, once it has been tried: marks and other changes, and
    photos. Signing out would lose them. */
async function countTodays(): Promise<number> {
  await v2Queue.ready();
  if (countUnsent()) await v2Queue.flush().catch(() => undefined);
  return countUnsent() + countGivenUp() + (numberOf(fieldsOf(PhotoQueue.stats())['queued']) ?? 0);
}
