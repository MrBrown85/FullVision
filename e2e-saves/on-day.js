// FullVision opened on another day: for what a device lets go of when its teacher has been away too long.
const DAY = 24 * 3_600_000;
const NOW = Date.now();

/** The day on this device, `days` from today, and on the site's own clock: the same unless the device's is wrong. Null: the
    site can't be asked. */
export async function onDay(page, days, site = days) {
  await page.clock.setFixedTime(NOW + days * DAY);
  await page.context().unroute('**/sw.js');
  await page
    .context()
    .route('**/sw.js', route =>
      site === null
        ? route.abort('internetdisconnected')
        : route.fulfill({ status: 200, headers: { date: new Date(NOW + site * DAY).toUTCString() } }),
    );
}

/** FullVision is opened, and has had the time to look. */
export async function open(page, address = '/login.html') {
  const looked = page.waitForEvent('requestfinished', {
    predicate: each => each.url().endsWith('/sw.js'),
    timeout: 8000,
  });
  await page.goto(address);
  await looked.catch(() => undefined); // the site can't be asked
  await page.waitForTimeout(1000);
}
