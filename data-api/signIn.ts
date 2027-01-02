// Signing in. The steps are shared/sign-in.ts's and shared/supabase.ts's; this says what each came to, in the words the
// teacher reads. With nobody signed in, no class stays on this device.
import { fieldsOf, textOf } from './check.ts';
import { isTrial, mayTry } from './trial.ts';
import { welcome } from './welcome.ts';
import { countBefore } from '../layer/before.ts';
import { forgetClasses } from '../layer/browser-store.ts';
import { AppBadge } from '../shared/app-badge.ts';
import { keepAppleToken } from '../shared/apple-token.ts';
import {
  ACCOUNT_OPEN_FAILED,
  ensureDisplayName,
  isEmailNotConfirmed,
  RESEND_WAIT_SECONDS,
  resetPasswordRedirect,
  signUpOutcome,
  startDemoMode,
  TOO_LATE,
} from '../shared/sign-in.ts';
import { hasAccount, session, signedInTeacher } from './session.ts';
import { reportIds } from './report.ts';

/** Where a step leaves the teacher: on into the app, away to Google or Apple, at Check Your Inbox, at Create a New
    Account? after Apple, on the Sign In form, or where they were. */
export interface SignInStep {
  readonly to: 'app' | 'away' | 'inbox' | 'newAccount' | 'signIn' | 'here';
  /** What went wrong, for the teacher to read. */
  readonly problem?: string;
  /** What went right. */
  readonly news?: string;
}

/** Asks whether to restore an account set to be deleted on this date. */
export type AskRestore = (deletionDate: string) => Promise<boolean>;

/** The link that opened the page: a password reset's, a confirmation email's, the way back from Google or Apple, or the
    first of the two an email change can need. */
export type SignInLink = 'reset' | 'confirm' | 'google' | 'apple' | 'half';

/** Said to someone signed in too, who stays to read it. */
const HALF_DONE: SignInStep = {
  to: 'signIn',
  news: 'This address is confirmed. Now open the link we sent to the other one. Your email changes once you do.',
};

const LINK_FAILED: Readonly<Record<Exclude<SignInLink, 'half'>, string>> = {
  reset:
    'This reset link has expired or was already used. Enter your email and choose Forgot password? to get a new one.',
  confirm:
    "This link has expired or was already used. Sign in below; if your email isn't confirmed yet, we'll offer to send a new link.",
  google: "Google sign-in didn't finish. Try again, or use your email and password below.",
  apple: "Apple sign-in didn't finish. Try again, or use your email and password below.",
};

const wordsOf = (error: unknown, otherwise: string): string => textOf(fieldsOf(error)['message']) || otherwise;

function client() {
  const found = session.client();
  if (!found) throw new Error("FullVision couldn't reach its server. Reload the page and try again.");
  return found;
}

const TURNED_AWAY: SignInStep = {
  to: 'signIn',
  problem: "The new FullVision isn't open to everyone yet. Your classes are at fullvision.ca, as always.",
};

/** While the new app is tried, anyone else is signed out again, before an account is opened for them. */
async function isTurnedAway(): Promise<boolean> {
  if (await mayTry()) return false;
  await client().auth.signOut({ scope: 'local' });
  return true;
}

/** Into the app, after the question about restoring an account set to be deleted. Throws when it won't open. */
async function goIn(user: object | null | undefined, askRestore: AskRestore): Promise<SignInStep> {
  if (await isTurnedAway()) return TURNED_AWAY;
  if (session.isUnasked()) {
    if (!(await hasAccount())) return { to: 'newAccount' };
    session.setUnasked(false);
  }
  let news = '';
  const isIn = await welcome(user, words => (news = words), askRestore);
  if (news === TOO_LATE) return { to: 'signIn', problem: news };
  return { to: isIn ? 'app' : 'signIn', news };
}

export async function signInWithPassword(email: string, password: string, ask: AskRestore): Promise<SignInStep> {
  try {
    const { user } = await session.signIn(email, password);
    return await goIn(user, ask);
  } catch (error) {
    if (isEmailNotConfirmed(fieldsOf(error)))
      return { to: 'inbox', problem: "Your email isn't confirmed yet. Open the link we sent, or send a new one." };
    return { to: 'here', problem: wordsOf(error, 'Sign in failed. Please try again.') };
  }
}

export async function createAccount(
  account: { readonly name: string; readonly email: string; readonly password: string },
  ask: AskRestore,
): Promise<SignInStep> {
  if (isTrial()) return TURNED_AWAY;
  try {
    const made = await session.signUp(account.email, account.password, account.name);
    const outcome = signUpOutcome(made);
    if (outcome === 'signed-in') return await goIn(made.user, ask);
    if (outcome === 'exists')
      return { to: 'signIn', problem: 'You already have an account with this email. Sign in below.' };
    return { to: 'inbox' };
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, 'Sign up failed. Please try again.') };
  }
}

/** The browser leaves for Google and comes back to the sign-in page. */
export async function continueWithGoogle(): Promise<SignInStep> {
  try {
    await session.signInWithGoogle();
    return { to: 'away' };
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, "Couldn't open Google sign-in. Please try again.") };
  }
}

/** As with Google. Back from Apple with no account, they are asked before one is made: it may be their second. */
export async function continueWithApple(): Promise<SignInStep> {
  try {
    await session.signInWithApple();
    return { to: 'away' };
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, "Couldn't open Apple sign-in. Please try again.") };
  }
}

/** Create a New Account, for whoever has just come back from Apple. */
export async function createAppleAccount(name: string, ask: AskRestore): Promise<SignInStep> {
  try {
    const { data, error } = await client().auth.updateUser({ data: { display_name: name } });
    if (error) throw error;
    session.setUnasked(false);
    return await goIn(data.user, ask);
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, 'Could not create the account. Please try again.') };
  }
}

/** I Already Have One: nobody is signed in, and nothing was made. With no answer from the server the sign-in may still be
    here, and is still kept out. */
export async function leaveApple(): Promise<SignInStep> {
  const answer = await client()
    .auth.signOut({ scope: 'local' })
    .catch(() => null);
  if (answer && !answer.error) session.setUnasked(false);
  return { to: 'signIn', news: 'Sign in the way you usually do.' };
}

export async function sendResetLink(email: string): Promise<SignInStep> {
  if (!email) return { to: 'here', problem: 'Enter your email address first, then choose Forgot password?' };
  try {
    const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: resetPasswordRedirect() });
    if (error) throw error;
    return { to: 'here', news: 'Password reset email sent. Check your inbox.' };
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, 'Could not send reset email.') };
  }
}

export async function saveNewPassword(password: string): Promise<SignInStep> {
  try {
    const { error } = await client().auth.updateUser({ password });
    if (error) throw error;
    return { to: 'app', news: 'Your password is changed. Opening FullVision…' };
  } catch (error) {
    return { to: 'here', problem: wordsOf(error, 'Could not save the new password. Please try again.') };
  }
}

/** The server allows one email a minute. */
export const RESEND_WAIT = RESEND_WAIT_SECONDS;

/** Sends the confirmation email again. `wait` is the seconds until another may go. */
export async function resendLink(email: string): Promise<SignInStep & { readonly wait: number }> {
  try {
    await session.resendSignUpEmail(email);
    return { to: 'here', news: 'Sent. Check your inbox again, including the spam folder.', wait: RESEND_WAIT };
  } catch (error) {
    const words = wordsOf(error, 'Could not send the email. Please try again.');
    const seconds = /(\d+)\s*seconds?/.exec(words)?.[1];
    if (!seconds) return { to: 'here', problem: words, wait: 0 };
    const wait = Number(seconds) || RESEND_WAIT;
    return { to: 'here', problem: 'Wait a moment before sending another email.', wait };
  }
}

/** Goes in when the confirmation link is opened in another tab of this browser. Returns what stops the watch. */
export function whenConfirmed(ask: AskRestore, then: (step: SignInStep) => void): () => void {
  const auth = session.client()?.auth;
  if (!auth) return () => {};
  const { subscription } = auth.onAuthStateChange((event, now) => {
    if (event !== 'SIGNED_IN' || !now) return;
    goIn(now.user, ask).then(then, () => then({ to: 'signIn', problem: ACCOUNT_OPEN_FAILED }));
  }).data;
  return () => subscription.unsubscribe();
}

/** The server has just turned this device's sign-in down, though it may still look good here. Nobody is in by it: gone in
    with again, it would only come back to this page. Only until the form has been opened: the next sign-in is another. */
let wasTurnedAway = session.wasTurnedAway();

/** The server ended the sign-in, or there never was one. With no internet it can't be told, and what is here stays. */
async function isNobodyIn(): Promise<boolean> {
  if (wasTurnedAway) return true;
  const answer = await session.client()?.auth.getSession();
  return Boolean(answer && !fieldsOf(answer)['error'] && !answer.data.session);
}

async function forgetIfNobody(): Promise<void> {
  if (!(await isNobodyIn().catch(() => false))) return;
  AppBadge.clear(); // how much waits for a teacher who has gone is nobody else's to see
  await forgetClasses().catch(() => undefined); // the page opens all the same
}

/** The sign-in page opened: whoever is signed in already goes on in, and a link does its job or says why it can't. After
    a reset link that works the teacher stays, to choose a password. */
export async function arrive(link: SignInLink | null, hasFailed: boolean, ask: AskRestore): Promise<SignInStep> {
  // First of all: every other page opens an account for whoever is signed in.
  if (link === 'apple') session.setUnasked(true);
  await forgetIfNobody();
  if (wasTurnedAway) {
    wasTurnedAway = false;
    // The server may not hear of it. The form is there all the same, and signing in puts another in its place.
    await session
      .client()
      ?.auth.signOut({ scope: 'local' })
      .catch(() => undefined);
    if (!link) return { to: 'here' };
  }
  return cameBy(link, hasFailed, ask);
}

async function cameBy(link: SignInLink | null, hasFailed: boolean, ask: AskRestore): Promise<SignInStep> {
  if (link === 'half') return HALF_DONE;
  const failed: SignInStep = link ? { to: 'signIn', problem: LINK_FAILED[link] } : { to: 'here' };
  if (hasFailed) return failed;
  const user = await signedInUser();
  if (!user) return failed;
  if (link === 'apple') keepAppleToken().catch(() => undefined); // signing in goes on without it
  try {
    if (link === 'reset') return (await isTurnedAway()) ? TURNED_AWAY : { to: 'here' };
    return await goIn(link === 'google' ? await ensureDisplayName(user) : user, ask);
  } catch {
    return { to: 'signIn', problem: ACCOUNT_OPEN_FAILED };
  }
}

/** Who this device is signed in as, from the session saved on it, so with no internet too. Null: nobody is. For a page that
    holds its own sign-in form and must know before it opens FullVision. With no server to sign in to (this computer's own
    copy of FullVision), it is somebody with no name. */
export async function whoIsIn(): Promise<{ readonly name: string; readonly email: string } | null> {
  await forgetIfNobody();
  const user = session.client() ? await signedInUser() : { user_metadata: null, email: '' };
  return user && { name: user.user_metadata?.display_name ?? '', email: user.email ?? '' };
}

async function signedInUser() {
  try {
    const answer = await session.client()?.auth.getSession();
    return answer?.data.session?.user ?? null;
  } catch {
    return null; // it couldn't be read: the form is there to sign in with
  }
}

/** Demo Mode from the sign-in page, for the next page to open. False when the teacher would rather keep what is on this
    device. */
export const startDemo = (askFirst: boolean): boolean => startDemoMode({ confirm: askFirst });

/** How many changes on this device the account hasn't had and Demo Mode would lose: a problem report, and what the app before
    Dec 29 2026 had yet to send. What waits to be sent now is kept for the teacher's next sign-in. */
export async function countUnsent(): Promise<number> {
  const teacher = signedInTeacher();
  // What can't be read may hold some: one at least.
  return await countBefore(teacher, () => reportIds(teacher)).catch(() => reportIds(teacher).length + 1);
}
