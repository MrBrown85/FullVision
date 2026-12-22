// Who is signed in, and signing out, in the browser.
import { fieldsOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { inDemoMode, isSupabaseDegraded, leaveDemoMode, leaveDemoUnsentText, session } from './layer.ts';
import { openFullVision } from './open.ts';

let name: string | null = null;

/** Opens FullVision for whoever is signed in. Nobody is: the browser goes to the sign-in page, and this never answers.
    The classes saved on this device open while the server checks the session, and nothing is sent until it has. Throws when the server
    can't be read and this device holds no classes. */
export async function openSignedIn(): Promise<ClassId | null> {
  const opened = await openFullVision(session.check());
  // Not the same as having no classes, so it must not look like it.
  if (!opened && isSupabaseDegraded()) throw new Error('The class list could not be read, and none is saved here.');
  name = await nameOfTeacher();
  return opened;
}

async function nameOfTeacher(): Promise<string | null> {
  try {
    const user = (await session.client()?.auth.getSession())?.data.session?.user;
    if (!user) return null;
    return textOf(fieldsOf(user.user_metadata)['display_name']) || (user.email ?? '').split('@')[0] || 'User';
  } catch {
    return 'User';
  }
}

/** The teacher's name. Null in Demo Mode. */
export const readTeacherName = (): string | null => name;

/** Signs out of this device and goes to the sign-in page, or stops and says what would be lost: ask, then `force` it. */
export async function signOut(force: boolean): Promise<string | null> {
  if (inDemoMode()) return leaveDemo('/login.html', force);
  const unsent = numberOf((await session.signOut({ force }))?.unsent) ?? 0;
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
