/**
 * The phone's one entry module (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): teacher-mobile/index.html
 * loads teacher-mobile/entry.js, which imports the files its module tags used to load, in their order.
 *
 * Same run order: each module is marked as it starts to run (a line put in front of its text on the way to the
 * browser; nothing in the app's own code), on the page as it is and on the page with its entry put back into one
 * module tag per file, as it was before. Both run the same files in the same order, the order the import graph gives.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into FullVision Could Not Open with Try Again. A file blocked (one report to Sentry), a file
 * that throws as it runs (no report of its own: sentry-init.js has it), a file that never arrives (45 s with
 * nothing, one report), and a load slower than two minutes in all that keeps arriving (never the screen); Try Again
 * reloads, and with the file back the app opens.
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

const NETWORK = 'Check your internet connection, then try again.';
const BROKE = 'Something went wrong while FullVision was opening. Try again.';

/* `why` is the one report the guard sends, or null when it sends none (a throw: sentry-init.js reports that). */
async function expectCouldNotOpen(page, why, hint = NETWORK) {
  const screen = page.locator('#m-loading');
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
  if (why) await expect.poll(() => page.evaluate(() => window.__sentry)).toEqual([expect.stringMatching(why)]);
  else expect(await page.evaluate(() => window.__sentry)).toEqual([]);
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

test('a file that throws as it runs: Could Not Open, not blaming the network, and no second report', async ({
  page,
}) => {
  await watchSentry(page);
  // What sentry-init.js's own listener hears (it reports this one event in production).
  const thrown = [];
  page.on('pageerror', e => thrown.push(e.message));
  // The real file, with a throw after it: it loads and links, then stops as it runs.
  await page.route('**/teacher-mobile/tab-bar.js', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await openPhone(page);
  await expectCouldNotOpen(page, null, BROKE);
  expect(thrown).toEqual(['a file that breaks']);
});

/* Behind the screen the page is quiet: everything beside #m-loading (and beside each of its ancestors) is inert, Tab
   reaches Try Again and nothing of the page, and a key pressed reaches no app listener (on the desktop, `?` opens
   Keyboard Shortcuts from one on document). */
async function expectQuietBehind(page) {
  const loud = await page.evaluate(() => {
    const keep = document.getElementById('m-loading');
    const out = [];
    for (let n = keep; n && n !== document.body; n = n.parentElement)
      for (const c of n.parentElement.children)
        if (c !== n && !['SCRIPT', 'NOSCRIPT'].includes(c.tagName) && !c.hasAttribute('inert'))
          out.push(c.id || c.className || c.tagName);
    return out;
  });
  expect(loud).toEqual([]);
  await page.evaluate(() => {
    window.__keysHeard = 0;
    document.addEventListener('keydown', () => window.__keysHeard++);
  });
  const reached = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    reached.push(
      await page.evaluate(() => {
        const a = document.activeElement;
        return !a || a === document.body ? 'BODY' : a.textContent.trim() || a.tagName;
      }),
    );
  }
  expect(reached.filter(r => r !== 'Try Again' && r !== 'BODY')).toEqual([]);
  await page.getByRole('button', { name: 'Try Again' }).focus();
  await page.keyboard.press('Shift+Slash');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__keysHeard)).toBe(0);
}

test('behind Could Not Open after a throw, the page is inert and hears no key', async ({ page }) => {
  await watchSentry(page);
  page.on('pageerror', () => {});
  await page.route('**/teacher-mobile/tab-bar.js', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await openPhone(page);
  await expectCouldNotOpen(page, null, BROKE);
  await expectQuietBehind(page);
});

test('behind Could Not Open after a failed download, the page is inert and hears no key', async ({ page }) => {
  await watchSentry(page);
  await page.route('**/teacher-mobile/tab-bar.js', route => route.abort());
  await openPhone(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
  await expectQuietBehind(page);
});

/* The page's clock in the test's hands, running as usual until the test moves it on, and the phone opening with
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
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  // Not to the page's load event: the held files hold it back.
  await page.waitForURL(/teacher-mobile\//, { waitUntil: 'commit' });
  await expect(page.locator('#m-loading .app-loading-logo')).toBeVisible();
  // The guard is watching once the page has been read as far as the entry's tag.
  await page.locator('script[data-fv-entry]').waitFor({ state: 'attached' });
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
  await watchSentry(page);
  const files = ['teacher-mobile/tab-bar.js', 'teacher-mobile/tab-grade.js', 'shared/calc.js', 'shared/data.js'];
  const release = await openHolding(page, files);
  // A file every 40 s, four of them: 160 s in all, and never 45 s with nothing.
  for (const rel of files) {
    await page.clock.runFor(40_000);
    await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
    await arrives(page, release, rel);
  }
  await expect(page.locator('#m-tab-bar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  expect(await page.evaluate(() => window.__sentry)).toEqual([]);
});

test('a file that never arrives: Could Not Open after 45 s with nothing, and the logo again when it comes', async ({
  page,
  browserName,
}) => {
  await watchSentry(page);
  const release = await openHolding(page, ['teacher-mobile/tab-bar.js']);
  await page.clock.runFor(30_000);
  await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
  await page.clock.runFor(20_000);
  /* It names the files that had not arrived. WebKit queues some files behind the test's held request, so there
     the first it names may be those, in page order. */
  const named = browserName === 'webkit' ? '\\/[^)]+\\.js[^)]*' : '\\/teacher-mobile\\/tab-bar\\.js';
  await expectCouldNotOpen(
    page,
    new RegExp(`^error: FullVision could not open: nothing arrived for 45 s while it was on screen \\(${named}\\)$`),
  );

  release['teacher-mobile/tab-bar.js']();
  await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
  await expect(page.locator('#m-loading .app-loading-title')).toHaveText('FullVision');
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
});
