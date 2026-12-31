import { RouterProvider } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import { openSignedIn } from '../data-api/account.ts';
import { countEveryClass } from '../data-api/iconCount.ts';
import { hasPhoneApp, startPage } from '../data-api/phoneApp.ts';
import { countUnsent, startDemo } from '../data-api/signIn.ts';
import { isTrial } from '../data-api/trial.ts';
import { watchOpener } from './backToOpener.ts';
import { DemoAddress } from './DemoAddress.tsx';
import { moveInApp } from './inAppLinks.ts';
import { parseAsks, signInLink } from './links.ts';
import { stopKeysWhileLocked } from './lockedKeys.ts';
import { Opening } from './Opening.tsx';
import { SIGN_IN_PAGE } from './pages.ts';
import { focusPressed } from './pressFocus.ts';
import { router } from './routes.tsx';
import { UpdatedCard } from './UpdatedCard.tsx';

const root = createRoot(document.getElementById('root') ?? document.body);
const show = (screen: ReactNode) =>
  root.render(
    <StrictMode>
      {screen}
      <UpdatedCard />
    </StrictMode>,
  );

/** The code of the page this address opens. One with no page of its own goes on to the Dashboard (routes.tsx). */
async function pageCode(): Promise<void> {
  const [routes, , found] = router.getMatchedRoutes(router.history.location.pathname);
  const its = found?.options.component ? routes : router.getMatchedRoutes('/dashboard')[0];
  await Promise.all(its.map(async route => router.loadRouteChunk(route)));
}

/** Nothing is read before it is open, and the sign-in page opens nothing. */
async function start(): Promise<void> {
  if (location.pathname !== SIGN_IN_PAGE) {
    // An address from before October 27 2026, still in bookmarks: /teacher/app.html#/gradebook?course=x.
    const page = /^#(\/\w.*)$/.exec(location.hash)?.[1];
    if (page) router.history.replace(page);
    show(<Opening />);
    // The page's code comes while its class is read. One that doesn't come is the router's to say.
    await Promise.all([openSignedIn(), pageCode().catch(() => null)]);
  }
  show(<RouterProvider router={router} />);
  await countEveryClass();
}

/** A link straight into Demo Mode, as today's sign-in page has. It wipes this device, so no other address does it, and it
    asks first where changes wait to be sent. */
async function openDemoLink(): Promise<void> {
  if (await countUnsent()) return show(<DemoAddress />);
  startDemo(false);
  location.replace(startPage());
}

const failed = (error: unknown): void => {
  reportError(error);
  show(<Opening hasFailed />);
};

stopKeysWhileLocked();
document.addEventListener('click', moveInApp);
document.addEventListener('pointerdown', focusPressed, true);
watchOpener(router);

// Back can show a page as it was left, from the browser's memory: a signed-out teacher's class, or a button still saying
// Opening Google…. It is opened afresh instead.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

if (location.pathname !== SIGN_IN_PAGE && hasPhoneApp()) {
  location.replace(startPage());
} else if (!isTrial() && location.pathname === SIGN_IN_PAGE && signInLink(parseAsks(location.search)).demo === '1') {
  openDemoLink().catch(failed);
} else {
  start().catch(failed);
}

// Keeps a copy of FullVision on this device, so it opens with no internet (app/worker.ts). Not while the page is opening:
// the copy is several megabytes. A private window keeps nothing and the developers' server has none; both work online.
addEventListener('load', () => {
  navigator.serviceWorker?.register('/sw.js').catch(() => null);
});
