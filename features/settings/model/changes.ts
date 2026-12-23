// What the teacher is told when they change their name, email or password, and the checks made before the server is asked.
import type { AccountRefusal } from '../../../data-api/accountChanges.ts';
import { saveEmail, saveName, savePassword } from '../../../data-api/accountChanges.ts';

export type FieldName = 'name' | 'email' | 'current' | 'next' | 'again';

/** What a change came to: what went right, or the problem and the field it is about. */
export interface Answer {
  readonly news?: string;
  readonly problem?: string;
  readonly at?: FieldName;
}

const REFUSED: Readonly<Record<AccountRefusal, Answer>> = {
  wrongPassword: { at: 'current', problem: 'That isn’t your current password.' },
  samePassword: { at: 'next', problem: 'That is already your password. Choose a different one.' },
  weakPassword: {
    at: 'next',
    problem: 'That password is too easy to guess. Try a longer one, with letters, numbers and symbols.',
  },
  emailTaken: { at: 'email', problem: 'Another FullVision account already has this email.' },
  badEmail: { at: 'email', problem: 'This email can’t be used. Check how it is typed.' },
  tooMany: { problem: 'That is too many tries for now. Wait a few minutes, then try again.' },
  // For these two the change may have been made, so neither says that nothing changed.
  noAnswer: { problem: 'FullVision’s server didn’t answer. Check your internet, then try again.' },
  unknown: { problem: 'Something went wrong, and the change may not have been made. Try again in a few minutes.' },
};

const answerOf = (refusal: AccountRefusal | null, news: string): Answer => (refusal ? REFUSED[refusal] : { news });

export async function changeName(typed: string): Promise<Answer> {
  const name = typed.trim();
  if (!name) return { at: 'name', problem: 'Type a name.' };
  return answerOf(await saveName(name), 'Your name is changed.');
}

/** `now` is the email they sign in with. */
export async function changeEmail(typed: string, current: string, now: string): Promise<Answer> {
  const email = typed.trim();
  if (email.toLowerCase() === now.toLowerCase()) return { at: 'email', problem: 'That is already your email.' };
  return answerOf(await saveEmail(email, current), `We sent a link to ${email}.`);
}

export async function changePassword(next: string, again: string, current: string): Promise<Answer> {
  if (next !== again) return { at: 'again', problem: 'The two new passwords don’t match.' };
  return answerOf(
    await savePassword(next, current),
    'Your password is changed, and your other devices are signed out.',
  );
}
