/**
 * The phone's one entry module (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): teacher-mobile/index.html
 * loads teacher-mobile/entry.js, which imports the files its module tags used to load, in their order.
 *
 * Same run order: each module is marked as it starts to run (a line put in front of its text on the way to the
 * browser; nothing in the app's own code), on the page as it is and on the page with its entry put back into one
 * module tag per file, as it was before. Both run the same files in the same order, the order the import graph gives.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into FullVision Could Not Open with Try Again, and reports once to Sentry. A file blocked, a file
 * that throws as it runs, and a file that never arrives; Try Again reloads, and with the file back the app opens.
 * Served through the production edge function, so the nonce policy applies.
 */
import { test, expect } from '@playwright/test';
import { entryImports } from '../scripts/modules/entry-list.mjs';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const FILES = entryImports(readFileSync('teacher-mobile/entry.js', 'utf-8'), 'teacher-mobile/entry.js');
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

test.use({ serviceWorkers: 'block' });

/* Each module, as it starts to run, adds its path to window.__fvRan. */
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
  await page.route(/\/teacher-mobile\/(index\.html)?(\?.*)?$/, async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const html = await res.text();
    const block = /<script[^>]*entry-guard\.js"><\/script>\s*<script[^>]*data-fv-entry><\/script>/;
    expect(html).toMatch(block);
    const tags = FILES.map(f => `<script type="module" src="/${f}"></script>`).join('\n    ');
    await route.fulfill({ response: res, body: html.replace(block, tags) });
  });
}

async function openPhone(page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
}

async function ranInOrder(page) {
  await expect(page.locator('#m-tab-bar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  return page.evaluate(() => window.__fvRan);
}

test('the entry runs the same files in the same order as the tags did', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await markModules(page);
  await openPhone(page);
  const now = await ranInOrder(page);
  expect(await page.locator('script[type="module"]').count()).toBe(1);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);

  await oldPage(page);
  await page.reload();
  const before = await ranInOrder(page);
  expect(await page.locator('script[type="module"]').count()).toBe(FILES.length);

  expect(before.length).toBeGreaterThan(190);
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

async function expectCouldNotOpen(page, why) {
  const screen = page.locator('#m-loading');
  await expect(screen).toHaveAttribute('role', 'alert');
  await expect(screen).toHaveClass(/is-failed/);
  await expect(screen.locator('.app-loading-title')).toHaveText('FullVision Could Not Open');
  await expect(screen.locator('.app-loading-message')).toHaveText('Check your internet connection, then try again.');
  await expect(page.getByRole('button', { name: 'Try Again' })).toBeFocused();
  // The logo stands still: no bar hops.
  const hopping = await screen
    .locator('.app-loading-bar')
    .evaluateAll(bars => bars.filter(b => getComputedStyle(b).animationName !== 'none').length);
  expect(hopping).toBe(0);
  await expect.poll(() => page.evaluate(() => window.__sentry)).toEqual([expect.stringMatching(why)]);
}

test('a file that does not download: Could Not Open, one report, Try Again opens the app', async ({ page }) => {
  await watchSentry(page);
  let blocked = true;
  await page.route('**/teacher-mobile/tab-bar.js', route => (blocked ? route.abort() : route.continue()));
  await openPhone(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(false);

  blocked = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.locator('#m-tab-bar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);
  expect(await page.evaluate(() => window.__sentry)).toEqual([]);
});

test('a file that throws as it runs: Could Not Open', async ({ page }) => {
  await watchSentry(page);
  await page.route('**/teacher-mobile/tab-bar.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: "throw new Error('a file that breaks');\n" }),
  );
  await openPhone(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file stopped as it ran/);
});

test('a file that never arrives: Could Not Open after two minutes, and the logo again when it comes', async ({
  page,
}) => {
  await watchSentry(page);
  let release;
  const held = new Promise(r => (release = r));
  await page.route('**/teacher-mobile/tab-bar.js', async route => {
    await held;
    await route.continue();
  });
  // The page's clock in the test's hands, running as usual until the test moves it on.
  await page.clock.install();
  await page.clock.resume();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  // Not to the page's load event: the held file holds it back.
  await page.waitForURL(/teacher-mobile\//, { waitUntil: 'commit' });
  await expect(page.locator('#m-loading .app-loading-logo')).toBeVisible();
  // The guard has started its timer once the page has been read as far as the entry's tag.
  await page.locator('script[data-fv-entry]').waitFor({ state: 'attached' });
  await page.clock.runFor(120_000);
  await expectCouldNotOpen(page, /^error: FullVision could not open: the files had not all arrived after 120 s/);

  release();
  await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
  await expect(page.locator('#m-loading .app-loading-title')).toHaveText('FullVision');
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
});
