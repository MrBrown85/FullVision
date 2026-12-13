/**
 * Wait until the teacher app has booted: its loading screen has been told to
 * leave, which happens only after boot's own first draw of the page in the
 * address.
 *
 * Desktop: Router.boot() draws the page (`_onRoute()`) and then hides
 * `#app-loading` (`_hideLoading()`, near the end of boot in teacher/router.js).
 * The address reads /dashboard as soon as app.html loads, long before that draw.
 * In between, the class is still loading behind the loading screen; a test that
 * moves pages (`Router.navigate`), writes data or measures something there has
 * its page cleared and redrawn when boot's draw lands. A teacher cannot do that,
 * because the loading screen covers the window until the draw is done.
 * e2e/help-panel.spec.js failed about one run in five this way (#2699).
 *
 * Done means the screen has `is-done` (fading out, pointer-events off; boot has
 * finished), or it is gone (removed 200 ms later) and the router is on the page.
 * The router check keeps this from passing early on a page that is not the app
 * yet: the sign-in page before its redirect, or app.html half parsed.
 *
 * Phone (/teacher-mobile/): shell.js hides `#m-loading` the same way, with
 * `is-done`, when it shows the app or the sign-in screen.
 *
 * The student page (/s/) has no such screen; asking there fails at once with a
 * message, rather than waiting out the timeout or passing without waiting.
 *
 * The wait is 15 s here and 45 s on CI, whose machines playwright.config.js
 * already gives three times as long.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ timeout?: number }} [opts]
 */
export async function appBooted(page, { timeout = process.env.CI ? 45_000 : 15_000 } = {}) {
  let state;
  try {
    const handle = await page.waitForFunction(
      () => {
        const path = location.pathname;
        if (path.startsWith('/s/') || path === '/s') return 'student';
        if (path.startsWith('/teacher-mobile')) {
          const m = document.getElementById('m-loading');
          return !!m && (m.classList.contains('is-done') || m.style.display === 'none') && 'phone';
        }
        if (path.startsWith('/login')) return false;
        const el = document.getElementById('app-loading');
        if (el) return el.classList.contains('is-done') && 'desktop';
        return !!(/** @type {any} */ (window).Router) && 'desktop';
      },
      null,
      { timeout },
    );
    state = await handle.jsonValue();
  } catch (e) {
    const where = await page.evaluate(() => location.pathname).catch(() => null);
    const why =
      where === null
        ? 'the page closed while it waited'
        : where.startsWith('/login')
          ? 'the page left the app for the sign-in page'
          : 'its loading screen is still up';
    throw new Error(
      `appBooted: the teacher app did not finish booting on ${where ?? '?'} within ${timeout} ms ` +
        `(${why}). ` +
        String(/** @type {Error} */ (e).message || e),
    );
  }
  if (state === 'student')
    throw new Error('appBooted: the student page has no boot to wait for; this is for the teacher app.');
}
