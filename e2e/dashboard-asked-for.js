/** For a spec of the sign-in page, which sends a teacher on a computer to /dashboard: what is at that address is another
    app's, so it is asked for and never opened. The browser stays where it is on a 204. Call it before the page opens, then
    await what it gives back once for each time the teacher is sent there. Not for a spec with a service worker, which would
    answer first: `test.use({ serviceWorkers: 'block' })`.
    @param {import('@playwright/test').Page} page */
export async function dashboardAskedFor(page) {
  let sent = 0;
  let seen = 0;
  const waiting = [];
  await page.route(
    url => url.pathname === '/dashboard',
    async route => {
      await route.fulfill({ status: 204 });
      sent += 1;
      waiting.splice(0).forEach(tell => tell());
    },
  );
  return async () => {
    seen += 1;
    while (sent < seen) await new Promise(tell => waiting.push(tell));
  };
}
