// Where the browser tests find the new web app (app/): the port after today's app's, served by playwright.config.js.
export const NEW_APP_PORT = Number(process.env.PORT || 8347) + 1000;
export const NEW_APP = `http://localhost:${NEW_APP_PORT}`;
/** Whether this run is of the new app on the live site's data layer (FV_LAYER=new, docs/testing.md), not on the one it replaced. */
export const ON_LIVE_LAYER = process.env.FV_LAYER === 'new';

/** The key that goes to the next button or link. Safari's Tab stops at those only with Option held, unless the teacher has
    set it otherwise. */
export const tabKey = browserName => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

/** For a spec that answers for a server with `route`: in Playwright's Safari `route` hears nothing a page asks for once the
    app's worker has it. `test.use(NO_WORKER)`. */
export const NO_WORKER = { serviceWorkers: 'block' };

/** Waits until this device keeps the app, so the next page can open with no internet. The copy is several megabytes, and a
    slow Mac took longer over it than a line of a test is given (issue 3113): this has the whole test's time. */
export async function keptHere(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

/** An error the browser reports, though nothing of the app's went wrong. For a spec that fails on any other.
    Firefox: the sign-in library looks, twice a minute, at whether the sign-in needs renewing. It asks for a lock only if it
    is free, skips that look if not, and looks again at the next; every request looks for itself too. The library catches
    this, and Firefox reports it all the same: it does so on a page with nothing on it but a lock refused and caught.
    Safari: a screen's file was still loading as the page was left, so shared/stale-release.ts asked for the page's own
    address, and that was cut off too. It catches it. Only the page's address, with nothing after it, is passed over: a
    request that saves or reads anything is not. */
export const isBrowsersOwn = ({ message }) =>
  /^Acquiring an exclusive Navigator LockManager lock "lock:[^"]+" immediately failed$/.test(message) ||
  /^\/localhost:\d+\/[a-z-]+ due to access control checks\.$/.test(message);

/** Why High Contrast is not checked there. */
export const NO_HIGH_CONTRAST =
  'Safari has no High Contrast. Playwright’s only says it does, and draws the usual colours.';

/** Why a test is skipped there. new-app-offline.spec.js opens pages in Firefox with the server down instead. */
export const NO_PAGE_OFFLINE =
  'Playwright’s Firefox opens no page while `setOffline` is on, kept on the device or not.';
