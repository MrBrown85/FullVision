// Changing the teacher's own name, email and password, in the browser. Supabase Auth makes each change and sends its
// emails (https://supabase.com/docs/guides/auth/passwords).
import { keepAccount, readAccount } from './account.ts';
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import { session } from '../shared/session-calls.ts';

/** Why a change was refused. */
export type AccountRefusal =
  'wrongPassword' | 'samePassword' | 'weakPassword' | 'emailTaken' | 'badEmail' | 'tooMany' | 'noAnswer' | 'unknown';

/** By the server's own codes (https://supabase.com/docs/guides/auth/debugging/error-codes). */
const REFUSALS: Readonly<Record<string, AccountRefusal>> = {
  invalid_credentials: 'wrongPassword',
  same_password: 'samePassword',
  weak_password: 'weakPassword',
  email_exists: 'emailTaken',
  email_address_invalid: 'badEmail',
  validation_failed: 'badEmail',
  over_email_send_rate_limit: 'tooMany',
  over_request_rate_limit: 'tooMany',
};

function refusalOf(error: unknown): AccountRefusal {
  const { name, code } = fieldsOf(error);
  if (name === 'AuthRetryableFetchError') return 'noAnswer';
  return REFUSALS[textOf(code)] ?? 'unknown';
}

interface Change {
  readonly data?: { readonly display_name: string };
  readonly email?: string;
  readonly password?: string;
  readonly current_password?: string;
}

/** What the server's client takes. shared/session-calls.ts names only the password. */
interface Auth {
  updateUser(change: Change, options: { emailRedirectTo: string }): Promise<{ error: Error | null }>;
}

async function save(change: Change): Promise<AccountRefusal | null> {
  const auth: Auth | undefined = session.client()?.auth;
  if (!auth) return 'noAnswer';
  try {
    // The email's link comes back where a new account's does.
    const answer = await auth.updateUser(change, { emailRedirectTo: `${location.origin}/login.html?confirmed=1` });
    if (answer.error) return refusalOf(answer.error);
    keepAccount(fieldsOf(fieldsOf(answer)['data'])['user']);
    return null;
  } catch (error) {
    return refusalOf(error);
  }
}

/** Signs in again with the password. Whether the server asks for it is a setting there, so it is always checked here. It
    also makes the sign-in a recent one, which another of the server's settings wants. */
async function checkPassword(current: string): Promise<AccountRefusal | null> {
  try {
    await session.signIn(readAccount()?.email ?? '', current);
    return null;
  } catch (error) {
    return refusalOf(error);
  }
}

export const saveName = (name: string): Promise<AccountRefusal | null> => save({ data: { display_name: name } });

/** Asks for another email. It is theirs once the link sent to it is opened (`readAccount().newEmail` until then). */
export const saveEmail = async (email: string, current: string): Promise<AccountRefusal | null> =>
  (await checkPassword(current)) ?? save({ email });

/** The server signs the teacher's other devices out, and cancels an email still waiting for its link. */
export const savePassword = async (password: string, current: string): Promise<AccountRefusal | null> =>
  (await checkPassword(current)) ?? save({ password, current_password: current });

/** Hears of a change made in another tab, such as the link in the email being opened. Returns what stops it. */
export function watchAccount(): () => void {
  const auth = session.client()?.auth;
  if (!auth) return () => {};
  const { subscription } = auth.onAuthStateChange((_event, now) => {
    if (now) keepAccount(now.user);
  }).data;
  return () => subscription.unsubscribe();
}
