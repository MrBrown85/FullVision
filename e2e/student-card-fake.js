import { expect } from '@playwright/test';
import { fakeStudentSubmit, sampleCard } from '../tests/helpers/fake-student-submit.js';
import { findLowContrastText } from './contrast-check.js';

/* What the browser tests of a real student card share
   (e2e/student-card-wired.spec.js, e2e/student-card-session.spec.js): the
   student-submit function answered in the test by its own handler and
   routes over a stand-in database (tests/helpers/fake-student-submit.js),
   and the checks every screen gets.

   Set S0W1S_SHOTS to a folder to save a picture of each state, light and
   dark. */

export const TODAY = new Date().toLocaleDateString('en-CA');
export const KEY = 'fv-s-session';
export const SHOTS = process.env.S0W1S_SHOTS || '';
export const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
// No touch and no phone: also where a project's own default is a phone (webkit-student, playwright.config.js).
export const CHROMEBOOK = { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false };
export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};
export const SIGNED_OUT = 'You are signed out. Scan or type your card to open your page again.';

/* Answers the page's requests from `fn`. Returns the posts it saw. `fail`
   says which requests never arrive, `delay` holds a route's answers back
   ({ card: 600 }), and `answer` replaces the function's answer to one
   request. Any request to anywhere but this site and the function is
   recorded in `elsewhere`. */
export async function serve(page, fn, opts = {}) {
  const posts = [];
  posts.elsewhere = [];
  page.on('request', req => {
    const url = new URL(req.url());
    const own = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const fnCall = /\/functions\/v1\/student-submit$/.test(url.pathname);
    if (!own && !fnCall && url.protocol !== 'data:' && url.protocol !== 'about:') posts.elsewhere.push(req.url());
  });
  await page.route('**/functions/v1/student-submit**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(req.postData() || '{}');
    posts.push({ url: req.url(), body, headers: req.headers() });
    if (opts.delay && opts.delay[body.route]) await new Promise(r => setTimeout(r, opts.delay[body.route]));
    if (opts.fail && opts.fail(body)) return route.abort();
    // `answer` can stand in for the function on one request: { status, json }.
    // `answer` may also wait (it can ask the function itself first and change its answer).
    const { status, json } = (opts.answer && (await opts.answer(body))) || (await fn.respond(body));
    return route.fulfill({
      status,
      headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify(json),
    });
  });
  return posts;
}

export const routes = posts => posts.map(p => p.body.route);
export const school = (card, more) => fakeStudentSubmit({ cards: [sampleCard(TODAY, card)], ...more });
// A row of My Learning's Your Work (the returned work, each row watched for "opened").
export const row = (page, title) => page.locator('.sp-ml-work .sp-ml-row', { hasText: title });
export const stored = page => page.evaluate(() => ({ local: { ...localStorage }, tab: { ...sessionStorage } }));

// All a device keeps of a sign-in that ended by itself: which one, by 8 of its token's 64 characters, until the next.
export const ENDED = { 'fv-s-ended': expect.stringMatching(/^[0-9a-f]{8}$/) };

export async function fits(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
}

/* Every control on the screen has a name a screen reader can say, and every
   message is announced. */
export async function named(page) {
  const nameless = await page.evaluate(() =>
    [...document.querySelectorAll('#app button, #app input, #app select, #app textarea, #app a[href]')]
      .filter(el => el.offsetParent !== null)
      .filter(el => {
        const label = el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].textContent) || '';
        const words = el.matches('button, a') ? el.textContent : '';
        return !(label + words).trim();
      })
      .map(el => el.outerHTML.slice(0, 120)),
  );
  expect(nameless).toEqual([]);
  const quiet = await page.evaluate(() =>
    [...document.querySelectorAll('#app .sp-msg')]
      .filter(el => !/^(alert|status)$/.test(el.getAttribute('role') || ''))
      .map(el => el.textContent),
  );
  expect(quiet).toEqual([]);
}

/* A picture of the screen as it is, in light and in dark. The student page
   has one look; the dark picture shows it stays readable when the device is
   set to dark. */
export async function shot(page, name) {
  if (!SHOTS) return;
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: `${SHOTS}/s0w1s-${name}-${scheme}.png`, fullPage: true });
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

/* Every word on the screen is readable (4.5 to 1), in light and in dark.
   The student page's blue button is held to it too (white on --active-fill,
   5.57 to 1). */
export async function contrast(page) {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    expect(await findLowContrastText(page), scheme).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

export async function signIn(page) {
  await page.goto('/s/#P3R8-WDK4');
  await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
}

/* My Learning (the tab, redesign of 2026-11-14): Your Work lists what was
   sent, is missing or came back, with each result. Opened from whichever
   tab bar shows (along the bottom on a phone, in the header on a
   Chromebook). */
export async function openLearning(page) {
  const tab = page.locator('.sp-tab[data-tab="learning"]').locator('visible=true');
  if ((await tab.getAttribute('aria-current')) !== 'page') await tab.click();
  await expect(page.locator('.sp-tab[data-tab="learning"][aria-current="page"]').locator('visible=true')).toBeVisible();
}

/* Sign Out, from Settings (the gear), then Sign Out on the sheet that asks first (the old Done). */
export async function logOut(page) {
  await page.locator('.sp-head [data-act="settings-open"]').click();
  await page.locator('.sp-set [data-act="logout-ask"]').click();
  await expect(page.getByRole('alertdialog', { name: 'Sign Out?' })).toBeVisible();
  // Sign Out? takes a press once it has been up a moment (a double tap is not a yes).
  await page.waitForTimeout(450);
  await page.locator('.sp-logout [data-act="card-done"]').click();
}
