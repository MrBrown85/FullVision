import type { ClassId, StudentId } from '../data-api/ids.ts';

// The six pages, in the page switcher's order. Until a page is built here, its tab offers today's FullVision.
export const PAGES = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/assignments', name: 'Assignments' },
  { path: '/bulletins', name: 'Bulletins' },
  { path: '/observations', name: 'Observations' },
  { path: '/gradebook', name: 'Gradebook' },
  { path: '/reports', name: 'Reporting' },
] as const;

/** Reached from the account menu, not a tab. */
export const SETTINGS_PAGE = '/settings';

/** One student. Reached from their name anywhere, not a tab. */
export const STUDENT_PAGE = '/student';

/** A class's own settings: `?manage=<tab>&class=<id>`, the asks today's address has. */
export const CLASS_SETTINGS_PAGE = '/class-settings';

/** Today's address too, which emails, Google and Sign Out come back to (shared/sign-in.ts, shared/supabase.ts). */
export const SIGN_IN_PAGE = '/login.html';

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}

/** A student's page here, at this tab. With none named it opens on the tab last opened on this device. */
export const studentAt = (classId: ClassId, id: StudentId, tab?: string): string =>
  `${STUDENT_PAGE}?${new URLSearchParams({ id, course: classId, ...(tab && { tab }) }).toString()}`;
