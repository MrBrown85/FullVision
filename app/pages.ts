// The six pages, in the page switcher's order. Until a page is built here, its tab offers today's FullVision.
export const PAGES = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/assignments', name: 'Assignments' },
  { path: '/bulletins', name: 'Bulletins' },
  { path: '/observations', name: 'Observations' },
  { path: '/gradebook', name: 'Gradebook' },
  { path: '/reports', name: 'Reporting' },
] as const;

/** Reached from + New Assessment, on whichever page. */
export const NEW_ASSESSMENT_PAGE = '/assignments/new';

/** Reached from the account menu, not a tab. */
export const SETTINGS_PAGE = '/settings';

/** A class's own settings: `?manage=<tab>&class=<id>`, the asks today's address has. */
export const CLASS_SETTINGS_PAGE = '/class-settings';

/** Today's address too, which emails, Google and Sign Out come back to (shared/sign-in.ts, shared/supabase.ts). */
export const SIGN_IN_PAGE = '/login.html';

/** The tab an address belongs to. Settings has none. */
export const tabOf = (address: string) => PAGES.find(({ path }) => address === path || address.startsWith(`${path}/`));

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}
