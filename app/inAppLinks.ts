// A feature is given addresses, not the router. A click on a link to a page of this app moves there without loading the
// app afresh, which would lose what waits in memory: a half-written note.
import { CLASS_SETTINGS_PAGE, NEW_ASSESSMENT_PAGE, PAGES, SETTINGS_PAGE } from './pages.ts';
import { router } from './routes.tsx';

const HERE = new Set<string>([
  ...PAGES.map(({ path }) => path),
  NEW_ASSESSMENT_PAGE,
  SETTINGS_PAGE,
  CLASS_SETTINGS_PAGE,
]);

/** Leaves alone a click already answered, and one that asks for a new tab or window. */
export function moveInApp(event: MouseEvent): void {
  const link = event.target instanceof Element && event.target.closest('a');
  if (!link || link.target || link.origin !== location.origin || !HERE.has(link.pathname)) return;
  const { defaultPrevented, button, metaKey, ctrlKey, shiftKey, altKey } = event;
  if (defaultPrevented || button || metaKey || ctrlKey || shiftKey || altKey) return;
  event.preventDefault();
  router.history.push(link.pathname + link.search + link.hash);
}
