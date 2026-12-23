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

/** Today's address too, which emails, Google and Sign Out come back to (shared/sign-in.ts, shared/supabase.ts). */
export const SIGN_IN_PAGE = '/login.html';

/** The tab each of the other pages is under, lit while it is open. One under a tab's own address needs no line. */
const UNDER: Readonly<Record<string, string>> = {
  [CLASS_SETTINGS_PAGE]: '/dashboard',
  '/student': '/dashboard',
  '/add-work': '/assignments',
  '/quizzes': '/assignments',
};

/** The tab to light at an address: none in Settings. */
export const tabOf = (address: string): string | undefined =>
  UNDER[address] ?? PAGES.find(({ path }) => address === path || address.startsWith(`${path}/`))?.path;

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}
