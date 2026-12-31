// The app asks again by itself for a class that didn't load, a second after it failed and then less and less often
// (data-api/sending.ts). When that comes first the page is right and Try Again is gone before a test can press it. So a test of
// Try Again keeps the app's own tries from bringing the class: the press alone does.

/** Before the page opens: its timers are the test's to stop. */
export const holdClock = page => page.clock.install();

/** Presses Try Again. The server can't be reached (`window.__e2eFailReads`) until the press, and from just before it no
    timer fires, so what comes is what the press asked for. */
export async function pressTryAgain(page, button = page.getByRole('button', { name: 'Try Again', exact: true })) {
  // A minute on, so that the clock is not past it on a slow machine. The tries it makes on the way fail too.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000));
  await page.evaluate(() =>
    window.addEventListener('click', () => (window.__e2eFailReads = false), { capture: true, once: true }),
  );
  await button.click();
}
