/**
 * The desktop's one entry module (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): teacher/app.html loads
 * teacher/entry.js, which imports the files its 488 module tags used to load, in their order, and ends with
 * teacher/router.js (Router.boot()). The sign-in page does the same with shared/login-entry.js.
 *
 * Same run order: each module is marked as it starts to run (a line put in front of its text on the way to the
 * browser; nothing in the app's own code), on the page as it is and on the page with its entry put back into one
 * module tag per file, as it was before. Both run the same files in the same order, the order the import graph gives.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into FullVision Could Not Open with Try Again. A file blocked (one report to Sentry), a file
 * that throws as it runs (no report of its own: sentry-init.js has it), a file that never arrives (45 s with
 * nothing, one report, and the logo again when it comes), and a load slower than two minutes in all that keeps
 * arriving (never the screen); Try Again reloads, and with the file back the app opens. On the sign-in page, which
 * has no loading screen, the guard draws its own, styled. Served through the production edge function, so the nonce
 * policy applies. FV_CPU=6 runs the page on a CPU slowed six times (docs/testing.md, Timing; Chromium only).
 */
import { test, expect } from '@playwright/test';
import { entryImports } from '../scripts/modules/entry-list.mjs';
import { appBooted } from './app-booted.js';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const ENTRY = 'teacher/entry.js';
const FILES = entryImports(readFileSync(ENTRY, 'utf-8'), ENTRY);
/* Every module the page runs, in the order the browser runs them: each file's imports first, in the order written,
   then the file (scripts/modules/entry-checks.mjs runOrder, which this spec cannot import: it reads import.meta). */
const IMPORT = /^[ \t]*(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])(\.{1,2}\/[^'"\n]+)\1/gm;
function runOrder(roots) {
  const done = new Set();
  const order = [];
  const visit = rel => {
    if (done.has(rel)) return;
    done.add(rel);
    for (const m of readFileSync(rel, 'utf-8').matchAll(IMPORT))
      visit(posix.normalize(posix.join(posix.dirname(rel), m[2])));
    order.push(rel);
  };
  roots.forEach(visit);
  return order;
}
const ORDER = runOrder(FILES);
const MODULES = new Set(ORDER);

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

/* Each module, as it starts to run, adds its path to window.__fvRan. A file the router loads later (Reports, the
   rubric library) is not one of them. */
async function markModules(page) {
  await page.route(/\.js(\?.*)?$/, async route => {
    const rel = new URL(route.request().url()).pathname.slice(1);
    if (!MODULES.has(rel)) return route.continue();
    const res = await route.fetch();
    const body = `(globalThis.__fvRan ||= []).push(${JSON.stringify(rel)});\n` + (await res.text());
    await route.fulfill({ response: res, body });
  });
}

/* The page as it was before its entry: one module tag per file the entry imports, where the entry's tag is. */
async function oldPage(page) {
  await page.route(/\/dashboard(\?.*)?$/, async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const html = await res.text();
    const block = /<script[^>]*entry-guard\.js"><\/script>\s*<script[^>]*data-fv-entry><\/script>/;
    expect(html).toMatch(block);
    const tags = FILES.map(f => `<script type="module" src="/${f}"></script>`).join('\n    ');
    await route.fulfill({ response: res, body: html.replace(block, tags) });
  });
}

async function openDesktop(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/);
}

async function opened(page) {
  await appBooted(page);
  await expect(page.locator('#main')).not.toBeEmpty();
}

test('the entry runs the same files in the same order as the tags did', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await markModules(page);
  await openDesktop(page);
  await opened(page);
  const now = await page.evaluate(() => window.__fvRan);
  expect(await page.locator('script[type="module"]').count()).toBe(1);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);

  await oldPage(page);
  await page.reload();
  await opened(page);
  const before = await page.evaluate(() => window.__fvRan);
  expect(await page.locator('script[type="module"]').count()).toBe(FILES.length);

  expect(before.length).toBeGreaterThanOrEqual(488);
  expect(now).toEqual(before);
  expect(now).toEqual(ORDER);
  expect(errors).toEqual([]);
});

/* Sentry, as the page reaches it: shared/sentry-init.js stays out of the way on localhost, so this stand-in is it. */
async function watchSentry(page) {
  await page.addInitScript(() => {
    window.__sentry = [];
    window.Sentry = {
      captureMessage: (m, level) => window.__sentry.push(level + ': ' + m),
      captureException: e => window.__sentry.push('exception: ' + e),
    };
  });
}

const NETWORK = 'Check your internet connection, then try again.';
const BROKE = 'Something went wrong while FullVision was opening. Try again.';

/* `why` is the one report the guard sends, or null when it sends none (a throw: sentry-init.js reports that). */
async function expectCouldNotOpen(page, why, hint = NETWORK, screen = page.locator('#app-loading')) {
  await expect(screen).toHaveAttribute('role', 'alert');
  await expect(screen).toHaveClass(/is-failed/);
  await expect(screen.locator('.app-loading-title')).toHaveText('FullVision Could Not Open');
  await expect(screen.locator('.app-loading-message')).toHaveText(hint);
  await expect(page.getByRole('button', { name: 'Try Again' })).toBeFocused();
  // The logo stands still: no bar hops.
  const hopping = await screen
    .locator('.app-loading-bar')
    .evaluateAll(bars => bars.filter(b => getComputedStyle(b).animationName !== 'none').length);
  expect(hopping).toBe(0);
  // It covers the window: the point at its middle is the screen.
  const top = await page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return !!(el && el.closest('.app-loading.is-failed'));
  });
  expect(top).toBe(true);
  if (why) await expect.poll(() => page.evaluate(() => window.__sentry)).toEqual([expect.stringMatching(why)]);
  else expect(await page.evaluate(() => window.__sentry)).toEqual([]);
}

test('a file that does not download: Could Not Open, one report, Try Again opens the app', async ({ page }) => {
  await watchSentry(page);
  let blocked = true;
  await page.route('**/teacher/dash-overview.js', route => (blocked ? route.abort() : route.continue()));
  await openDesktop(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(false);
  expect(await page.evaluate(() => typeof window.Router)).toBe('undefined');

  blocked = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await opened(page);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);
  expect(await page.evaluate(() => window.__sentry)).toEqual([]);
});

test('a file that throws as it runs: Could Not Open, not blaming the network, and no second report', async ({
  page,
}) => {
  await watchSentry(page);
  // What sentry-init.js's own listener hears (it reports this one event in production).
  const thrown = [];
  page.on('pageerror', e => thrown.push(e.message));
  // The real file, with a throw after it: it loads and links, then stops as it runs.
  await page.route('**/teacher/ui.js', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await openDesktop(page);
  await expectCouldNotOpen(page, null, BROKE);
  expect(thrown).toEqual(['a file that breaks']);
  // The router, after it in the entry, never ran: nothing draws over the screen.
  expect(await page.evaluate(() => typeof window.Router)).toBe('undefined');
});

/* The page's clock in the test's hands, running as usual until the test moves it on, and the desktop opening with
   `hold` files held back until the test lets each go. */
async function openHolding(page, hold) {
  const release = {};
  // Every file that finishes, as an observer sees it (the page's timing buffer stops at 250 entries).
  await page.addInitScript(() => {
    window.__arrived = [];
    new PerformanceObserver(list => list.getEntries().forEach(e => window.__arrived.push(e.name))).observe({
      type: 'resource',
      buffered: true,
    });
  });
  for (const rel of hold) {
    const held = new Promise(r => (release[rel] = r));
    await page.route('**/' + rel, async route => {
      await held;
      await route.continue();
    });
  }
  await page.clock.install();
  await page.clock.resume();
  // Not to either page's load event: the held files hold the desktop's back, and Demo Mode leaves the sign-in page
  // before its own.
  await page.goto('/login.html?demo=1', { waitUntil: 'commit' });
  await page.waitForURL(/\/dashboard/, { waitUntil: 'commit' });
  await expect(page.locator('#app-loading .app-loading-logo')).toBeVisible();
  // The guard is watching once the page has been read as far as the entry's tag.
  await page.locator('script[data-fv-entry]').waitFor({ state: 'attached' });
  /* Every other preloaded file in before the test moves the page's clock: the clock is the test's, but the ~500
     files come in real time, and a minute of the page's clock passes in a moment of real time. */
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const path = u => new URL(u, location.href).pathname;
          const got = new Set(window.__arrived.map(path));
          return [...document.querySelectorAll('link[rel="modulepreload"]')]
            .map(l => path(l.href))
            .filter(p => !got.has(p)).length;
        }),
      { timeout: 30_000 },
    )
    .toBe(hold.length);
  return release;
}

/* Lets one held file go, and waits until the page has it. */
async function arrives(page, release, rel) {
  release[rel]();
  await expect
    .poll(() => page.evaluate(r => window.__arrived.some(name => new URL(name).pathname === '/' + r), rel))
    .toBe(true);
}

test('a load slower than two minutes that keeps arriving: the logo the whole way, and the app opens', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await watchSentry(page);
  const files = ['teacher/page-dashboard.js', 'teacher/page-gradebook.js', 'shared/calc.js', 'shared/data.js'];
  const release = await openHolding(page, files);
  // A file every 40 s, four of them: 160 s in all, and never 45 s with nothing.
  for (const rel of files) {
    await page.clock.runFor(40_000);
    await expect(page.locator('#app-loading')).not.toHaveClass(/is-failed/);
    await arrives(page, release, rel);
  }
  await opened(page);
  expect(await page.evaluate(() => window.__sentry)).toEqual([]);
});

test('a file that never arrives: Could Not Open after 45 s with nothing, and the logo again when it comes', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await watchSentry(page);
  const release = await openHolding(page, ['teacher/page-dashboard.js']);
  await page.clock.runFor(30_000);
  await expect(page.locator('#app-loading')).not.toHaveClass(/is-failed/);
  await page.clock.runFor(20_000);
  /* One report, naming files. Which ones is the next test's: Playwright's clock empties the page's
     performance.getEntriesByType, so here the guard sees only the 250 entries its observer is given at once. */
  await expectCouldNotOpen(
    page,
    /^error: FullVision could not open: nothing arrived for 45 s while it was on screen \(\/[^)]+\.js[^)]*\)$/,
  );

  release['teacher/page-dashboard.js']();
  await expect(page.locator('#app-loading')).not.toHaveClass(/is-failed/);
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
  await opened(page);
});

/* The page's own clock, and its real record of what arrived: about 550 files, more than the browser keeps by default
   (250). shared/sentry-init.js, the first script, makes room, so the report names the one file that never came. */
test('a file that never arrives, in real time: the report names that file and no other', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120_000);
  await watchSentry(page);
  let release;
  const held = new Promise(r => (release = r));
  await page.route('**/teacher/page-dashboard.js', async route => {
    await held;
    await route.continue();
  });
  await page.goto('/login.html?demo=1', { waitUntil: 'commit' });
  await page.waitForURL(/\/dashboard/, { waitUntil: 'commit' });
  await expect(page.locator('#app-loading')).toHaveClass(/is-failed/, { timeout: 70_000 });
  /* WebKit queues some files behind the test's held request, so there the first it names may be those. */
  const named = browserName === 'webkit' ? '\\/[^)]+\\.js[^)]*' : '\\/teacher\\/page-dashboard\\.js';
  await expectCouldNotOpen(
    page,
    new RegExp(`^error: FullVision could not open: nothing arrived for 45 s while it was on screen \\(${named}\\)$`),
  );
  expect(await page.evaluate(() => performance.getEntriesByType('resource').length)).toBeGreaterThan(500);
  release();
  await opened(page);
});

test('the sign-in page: a file that does not download draws the guard its own screen, styled, and one report', async ({
  page,
}) => {
  await watchSentry(page);
  let blocked = true;
  await page.route('**/shared/sign-in.js', route => (blocked ? route.abort() : route.continue()));
  await page.goto('/login.html');
  // The sign-in page has no loading screen: the guard's own, over the form, with shared/loading-screen.css.
  const screen = page.locator('body > .app-loading[data-fv-loading="teacher"]');
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/, NETWORK, screen);
  await expect(screen).toHaveCSS('position', 'fixed');
  await expect(page.locator('link[rel="stylesheet"][href$="/shared/loading-screen.css"]')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(false);

  blocked = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.locator('#demo-mode-btn')).toBeVisible();
  await expect(page.locator('.app-loading')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await opened(page);
});
