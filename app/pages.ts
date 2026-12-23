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

/** A class's own settings: `?manage=<tab>&class=<id>`, the asks today's address has. */
export const CLASS_SETTINGS_PAGE = '/class-settings';

export const REPORTING_PAGE = '/reports';

/** Today's address too, which emails, Google and Sign Out come back to (shared/sign-in.ts, shared/supabase.ts). */
export const SIGN_IN_PAGE = '/login.html';

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}

/** Reporting at a class, one of its two tabs and, on Write Comments, a student. Today's FullVision has the same address,
    so its names for the tabs are kept. */
export const reportingAt = (course: ClassId, tab: 'questionnaire' | 'progress', student?: StudentId): string =>
  `${REPORTING_PAGE}?${new URLSearchParams({ course, tab, ...(student && { student }) }).toString()}`;
