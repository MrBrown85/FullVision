// @ts-check
/* kept-sign-in.ts: the one student's sign-in this device keeps (localStorage, 'fv-s-session'), and what a sign-out
   may take away.

   s/app.ts signs in and out, and writes it.

   A device keeps one sign-in, and its tabs share it. A tab left open on a sign-in that is over may still sign out or
   tidy up after another student has signed in on a newer tab. So each is done for the sign-in the tab began with,
   and leaves another's alone: dropSignIn and mayWipe (live-faults.md, G34). */
import { StudentSettings } from './settings.ts';
import type { StudentAppSession } from './app.ts';
import type { StudentPageState } from './student.ts';

const SESSION_KEY = 'fv-s-session';

/** The sign-in the device keeps, or null. */
export function readStored(): StudentAppSession | null {
  try {
    const v = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!v || !/^[0-9a-f]{64}$/.test(String(v.t || '')) || typeof v.e !== 'string' || !v.e) return null;
    const stored: StudentAppSession = { token: v.t, expires: String(v.x || ''), enrollment: v.e, kept: true };
    stored.size = StudentSettings.sizeOf(v.z);
    stored.badge = typeof v.b === 'boolean' ? v.b : undefined;
    return endsAt(stored) == null ? null : stored;
  } catch (e) {
    return null; // no storage (a private window): the session lasts while this tab is open
  }
}

/** When a session ends, in milliseconds: Infinity for a session with no end (it lasts until Sign Out), null for an
    end this page cannot read. */
export function endsAt(s: StudentAppSession): number | null {
  if (!s.expires) return Infinity;
  const t = Date.parse(String(s.expires).replace(/(\.\d{3})\d+/, '$1'));
  return isFinite(t) ? t : null;
}

/** Whether a session is over: it is known to have ended, or its end, one a server gave it, has come. Nothing on the device ends a session with none: only Sign
    Out, another card recognised, or the server refusing it. The one place that decides it. */
export function over(s: StudentAppSession, now = Date.now()): boolean {
  const end = endsAt(s);
  return !!s.ended || (end != null && end <= now);
}

/** Signed out of `mine`: the device forgets it. A newer sign-in, another tab's, stays. `ended`: nobody signed out, it
    ended by itself (its time, or the server), and the other tabs are told, as they can't tell from its going. They
    hear each change in turn, so they read this one though it is gone at once. A tab asleep hears neither, and takes
    it for a sign-out. */
export function dropSignIn(mine: StudentAppSession | null, ended?: boolean): void {
  const there = readStored();
  if (there && there.token !== mine?.token) return;
  if (there && ended) {
    try {
      localStorage.setItem(SESSION_KEY, endedMark(there));
    } catch (e) {
      /* storage full: taken for a sign-out */
    }
  }
  dropAnySignIn();
}
// Eight of the token's 64 characters: enough to know it by, and no use to sign in with.
const endedMark = (s: StudentAppSession) => JSON.stringify({ ended: s.token.slice(0, 8) });
/** Another tab's word (a `storage` event) that `mine` ended by itself. */
export function heardItEnd(e: StorageEvent | undefined, mine: StudentAppSession | null): boolean {
  return !!mine && e?.key === SESSION_KEY && e.newValue === endedMark(mine);
}

/** Whether the end of `mine` is not a sign-out: nobody has taken it off the device, or it is known to have ended. */
export function endedByItself(mine: StudentAppSession | null): boolean {
  const there = readStored();
  return !!mine && (there ? there.token === mine.token : !!mine.ended || !mine.kept);
}

/** The new sign-in a student's open work goes on under, when `mine` ended by itself and they have signed in again on
    another tab; else null. */
export function goesOn(mine: StudentAppSession, there: StudentAppSession | null, now: number) {
  return there && there.token !== mine.token && there.enrollment === mine.enrollment && over(mine, now) ? there : null;
}

/** Any sign-in the device keeps, forgotten: a card has been recognised here. */
export function dropAnySignIn(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (e) {
    /* nothing kept */
  }
}

/** What of the students' work on the device a sign-out may wipe, asked once its own sign-in is gone. `state` is the
    page's state as it was. With nobody signed in, all of it (ruling 138); once somebody has signed in on another tab,
    only the student's own; and nothing when that is the same student. */
export function mayWipe(state: StudentPageState | null | undefined): (enrollment: string) => boolean {
  const next = readStored()?.enrollment;
  if (!next) return () => true;
  const page = state?.page;
  const own = page ? [page.student.id, ...(page.classes ?? []).map(c => c.enrollmentId)] : [];
  return enrollment => !own.includes(next) && own.includes(enrollment);
}
