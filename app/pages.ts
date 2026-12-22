// The six pages, in the page switcher's order. Until a page is built here, its tab offers today's FullVision.
export const PAGES = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/assignments', name: 'Assignments' },
  { path: '/bulletins', name: 'Bulletins' },
  { path: '/observations', name: 'Observations' },
  { path: '/gradebook', name: 'Gradebook' },
  { path: '/reports', name: 'Reporting' },
] as const;

const TODAY = 'https://fullvision.ca';

/** An address in today's FullVision, which has every page not built here yet. */
export function todayAt(path: string, asks: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(asks).toString();
  return TODAY + path + (query && `?${query}`);
}
