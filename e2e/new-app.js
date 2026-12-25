// Where the browser tests find the new web app (app/): the port after today's app's, served by playwright.config.js.
export const NEW_APP_PORT = Number(process.env.PORT || 8347) + 1000;
export const NEW_APP = `http://localhost:${NEW_APP_PORT}`;

/** The key that goes to the next button or link. Safari's Tab stops at those only with Option held, unless the teacher has
    set it otherwise. */
export const tabKey = browserName => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

/** Why High Contrast is not checked there. */
export const NO_HIGH_CONTRAST =
  'Safari has no High Contrast. Playwright’s only says it does, and draws the usual colours.';

/** Why a test is skipped there. new-app-offline.spec.js opens pages in Firefox with the server down instead. */
export const NO_PAGE_OFFLINE =
  'Playwright’s Firefox opens no page while `setOffline` is on, kept on the device or not.';
