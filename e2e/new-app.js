// Where the browser tests find the new web app (app/): the port after today's app's, served by playwright.config.js.
export const NEW_APP_PORT = Number(process.env.PORT || 8347) + 1000;
export const NEW_APP = `http://localhost:${NEW_APP_PORT}`;

/** In Playwright's Safari, `route` hears no request of a page a service worker looks after, so no stand-in answers it. */
export const canAnswerWithWorker = browserName => browserName !== 'webkit';

/** Why a test is skipped there. new-app-offline.spec.js opens pages in Firefox with the server down instead. */
export const NO_PAGE_OFFLINE =
  'Playwright’s Firefox opens no page while `setOffline` is on, kept on the device or not.';
