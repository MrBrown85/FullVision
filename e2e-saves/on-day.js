// FullVision opened on another day: for what a device lets go of when its teacher has been away too long.
const DAY = 24 * 3_600_000;
const NOW = Date.now();

/** The day on this device, `days` from today, and on the site's own clock: the same unless the device's is wrong. Null: the
    site can't be asked. Its copy of the file is `age` days old, which its clock says nothing of (as Netlify answers). */
export async function onDay(page, days, site = days, age = 3) {
  await page.clock.setFixedTime(NOW + days * DAY);
  await page.context().unroute('**/sw.js');
  await page.context().route('**/sw.js', route =>
    site === null
      ? route.abort('internetdisconnected')
      : route.fulfill({
          status: 200,
          headers: { date: new Date(NOW + site * DAY).toUTCString(), age: String((age * DAY) / 1000) },
        }),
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

/** The day a teacher comes back on: as it is, with no internet for the site's clock, and with one of the clocks wrong. */
export const COMES_BACK = [
  ['', 0],
  [', with no day to be had', null],
  [', with a clock that is wrong', 200],
];
/** Whether this device has begun to count anyone's days away. */
export const isCounting = page =>
  page.evaluate(() => Object.keys(localStorage).some(name => /^fullvision [\da-f-]{36} away since$/.test(name)));

/** FullVision is closed: a blank page of the same site, which runs nothing. */
export async function shut(page, site = '') {
  await page.route('**/nothing-open', route => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto(`${site}/nothing-open`);
}
