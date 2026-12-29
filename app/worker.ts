// The new app's service worker: the browser runs it beside the pages. It keeps this release's files, so FullVision opens
// with no internet. The page itself comes from the server whenever that answers, so nobody is given an old release after
// a new one is out. Workbox keeps the files: they are fetched as a release is installed, only the changed ones, and
// checked against the build. scripts/new-app-worker.mjs builds this and gives it the list.
import { clientsClaim } from 'workbox-core';
import { addRoute, cleanupOutdatedCaches, createHandlerBoundToURL, precache } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import './pushed.ts';

declare const FILES: Parameters<typeof precache>[0];
declare const PAGE: string;
/** Which addresses are this app's, as a pattern. Every one, where it has the site to itself (scripts/new-app-site.mjs). */
declare const PAGES_KEPT: string;
/** Today's phone app's page, kept beside this app's while it is on the same site. Empty where it isn't. */
declare const PHONE_PAGE: string;
declare function skipWaiting(): Promise<void>;

/** School Wi-Fi can be joined and still answer nothing. */
const LONGEST_WAIT_MS = 3000;

// A new release takes over at once. A page left open then reloads when nothing would be lost (shared/auto-update.ts).
addEventListener('install', () => {
  skipWaiting().catch(reportError);
});
clientsClaim();

precache(FILES);
cleanupOutdatedCaches();
// What the app before this one kept at the same address (sw.js), which nothing asks for now.
addEventListener('activate', () => {
  caches
    .keys()
    .then(names => Promise.all(names.filter(name => name.startsWith('fullvision-')).map(name => caches.delete(name))))
    .catch(reportError);
});

/** Answers these addresses from the server, and with the page kept here when it gives none. */
function keepPage(page: string, addresses: string): void {
  const savedPage = createHandlerBoundToURL(page);
  registerRoute(
    new NavigationRoute(
      async asked => {
        try {
          // oxlint-disable-next-line no-restricted-globals -- the page itself, not a teacher's data
          const answer = await fetch(asked.request, { signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
          // Every address has a page, so anything else is the host out of order.
          if (answer.ok || answer.type === 'opaqueredirect') return answer;
        } catch {
          // No answer: the page kept here.
        }
        return savedPage(asked);
      },
      { allowlist: [new RegExp(addresses)] },
    ),
  );
}
if (PHONE_PAGE) keepPage(PHONE_PAGE, String.raw`^/teacher-mobile/(?:index\.html)?(?:\?|$)`);
keepPage(PAGE, PAGES_KEPT);
// After the pages: the first that fits answers, and these go by the kept copy first.
addRoute();
