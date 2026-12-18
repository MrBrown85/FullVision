/**
 * The student page's one entry module (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): s/index.html loads
 * s/entry.js, which imports the files its module tags used to load, in their order.
 *
 * Same run order: each module is marked as it starts to run (a line put in front of its text on the way to the
 * browser; nothing in the app's own code), on the page as it is and on the page with its entry put back into one
 * module tag per file, as it was before. Both run the same files in the same order, the order the import graph gives.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into This Page Could Not Open with Try Again, in a student's words (its tag says
 * data-fv-words="student"). Its screen is its own, over the first frame: s/student.ts draws over #app, and a file
 * after it that throws must not leave the half-loaded page on top. A file blocked, a file that throws as it runs,
 * a file that never arrives (45 s with nothing), and a load slower than two minutes in all that keeps arriving
 * (never the screen); Try Again reloads, and with the file back the page opens. The student page loads no Sentry
 * (docs/plans/student-page-build-plan.md), so nothing is sent anywhere.
 * Served through the production edge function, so the nonce policy applies. In Chromium and WebKit
 * (e2e/webkit/student/entry-student.txt).
 */
import { test, expect } from '@playwright/test';
import { entryImports } from '../scripts/modules/entry-list.mjs';
import { builtFile, entryFile, needsSourceFiles } from '../scripts/e2e-build.mjs';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const FILES = entryImports(readFileSync('s/entry.js', 'utf-8'), 's/entry.js');
/* Every module the page runs, in the order the browser runs them: each file's imports first, in the order written,
   then the file (scripts/modules/entry-checks.mjs runOrder, which this spec cannot import: it reads import.meta). */
const IMPORT = /^[ \t]*(?:import|export)(?!\s+type\s*[{*])\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])(\.{1,2}\/[^'"\n]+)\1/gm;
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
/* The names the browser asks for, back to the source files (the old build serves each app .ts as the .js it was). */
const sourceNames = () => new Map(ORDER.map(f => [builtFile(f), f]));

/* The file a test fails to download. On a build it is inside the entry's own file (builtFile gives none), so there
   the entry's file is the one that fails, read from the built page's tag. */
const gone = rel => '**/' + (builtFile(rel) || entryFile('s/index.html').slice(1));
/* The file a test adds a throw to or holds back. A build has it inside a bigger file, so there the test takes
   the first chunk the entry imports, the one the build names for shared/html.ts. */
const part = rel => {
  const file = builtFile(rel);
  return file === rel || file === rel.replace(/\.ts$/, '.js') ? file : builtFile('shared/html.ts');
};

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// FV_CPU=6 runs the page on a CPU slowed six times (docs/testing.md, Timing; Chromium only).
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

/* Each module, as it starts to run, adds its path to window.__fvRan. A file the page imports later (its grade files,
   Send Work) is not one of them. */
async function markModules(page) {
  const SOURCE = sourceNames();
  await page.route(/\.js(\?.*)?$/, async route => {
    const asked = new URL(route.request().url()).pathname.slice(1);
    const rel = SOURCE.get(asked);
    if (!rel) return route.continue();
    const res = await route.fetch();
    const body = `(globalThis.__fvRan ||= []).push(${JSON.stringify(rel)});\n` + (await res.text());
    await route.fulfill({ response: res, body });
  });
}

/* The page as it was before its entry: one module tag per file the entry imports, where the entry's tag is. */
async function oldPage(page) {
  await page.route(/\/s\/(index\.html)?(\?.*)?$/, async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const html = await res.text();
    const block = /<script[^>]*entry-guard\.js"[^>]*><\/script>\s*<script[^>]*data-fv-entry><\/script>/;
    expect(html).toMatch(block);
    const tags = FILES.map(f => `<script type="module" src="/${builtFile(f)}"></script>`).join('\n    ');
    await route.fulfill({ response: res, body: html.replace(block, tags) });
  });
}

const cardOpen = page => expect(page.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 15000 });

test('the entry runs the same files in the same order as the tags did', async ({ page }) => {
  needsSourceFiles(test, 'it marks each module file as it runs');
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await markModules(page);
  await page.goto('/s/#demo-card');
  await cardOpen(page);
  const now = await page.evaluate(() => window.__fvRan);
  expect(await page.locator('script[type="module"]').count()).toBe(1);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);

  await oldPage(page);
  await page.reload();
  await cardOpen(page);
  const before = await page.evaluate(() => window.__fvRan);
  expect(await page.locator('script[type="module"]').count()).toBe(FILES.length);

  // The 169 files; no file runs only because another imports it.
  expect(before.length).toBeGreaterThanOrEqual(169);
  expect(now).toEqual(before);
  expect(now).toEqual(ORDER);
  expect(errors).toEqual([]);
});

const WAIT = 'Try again in a moment. If it still won’t open, ask your teacher.';
const BROKE = 'Something went wrong. Ask your teacher.';
/* The guard's own screen, over the first frame (body's child, not inside #app). */
const screenOf = page => page.locator('body > .app-loading[data-fv-loading="student"]');

/* Nothing on the page reaches for Sentry, and no request leaves for it. */
function watchRequests(page) {
  const urls = [];
  page.on('request', r => urls.push(r.url()));
  return urls;
}

async function expectCouldNotOpen(page, hint, urls, browserName) {
  const screen = screenOf(page);
  await expect(screen).toHaveAttribute('role', 'alert');
  await expect(screen).toHaveClass(/is-failed/);
  await expect(screen.locator('.app-loading-title')).toHaveText('This Page Could Not Open');
  await expect(screen.locator('.app-loading-message')).toHaveText(hint);
  await expect(page.getByRole('button', { name: 'Try Again' })).toBeFocused();
  // The logo stands still: no bar on the guard's screen hops.
  await expect(screen.locator('.app-loading-logo')).toBeVisible();
  const hopping = await screen
    .locator('.app-loading-bar')
    .evaluateAll(bars => bars.filter(b => getComputedStyle(b).animationName !== 'none').length);
  expect(hopping).toBe(0);
  // It covers the page: the point at the screen's middle is the guard's own screen.
  const top = await page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight - 20);
    return !!(el && el.closest('body > .app-loading.is-failed'));
  });
  expect(top).toBe(true);
  // The page behind it is quiet: #app inert and its live region off, so neither Tab nor a screen reader reaches what
  // s/student.ts may have drawn there.
  await expect(page.locator('#app')).toHaveAttribute('inert', '');
  await expect(page.locator('#app')).toHaveAttribute('aria-live', 'off');
  const stops = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    stops.push(
      await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return 'page';
        if (a.closest('#app')) return 'app: ' + a.outerHTML.slice(0, 80);
        return a.textContent.trim();
      }),
    );
  }
  // Tab goes round Try Again and the browser's own controls, never into the page. WebKit's Tab, like Safari's by
  // default, passes over buttons and stops only at fields and links, so there it stops nowhere on the page at all.
  expect(stops.filter(s => s !== 'Try Again' && s !== 'page')).toEqual([]);
  if (browserName !== 'webkit') expect(stops).toContain('Try Again');
  await page.getByRole('button', { name: 'Try Again' }).focus();
  expect(await page.evaluate(() => typeof window.Sentry)).toBe('undefined');
  expect(urls.filter(u => /sentry/i.test(u))).toEqual([]);
}

test('a file that does not download: This Page Could Not Open, and Try Again opens the page', async ({
  page,
  browserName,
}) => {
  const urls = watchRequests(page);
  let blocked = true;
  await page.route(gone('s/rec-data.ts'), route => (blocked ? route.abort() : route.continue()));
  await page.goto('/s/#demo-card');
  await expectCouldNotOpen(page, WAIT, urls, browserName);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(false);

  blocked = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await cardOpen(page);
  await expect(screenOf(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);
});

test('a file after student.js that throws as it runs: the screen stays on top when student.js draws', async ({
  page,
  browserName,
}) => {
  const urls = watchRequests(page);
  const thrown = [];
  page.on('pageerror', e => thrown.push(e.message));
  // The real file, with a throw after it: it loads and links, then stops as it runs. s/app.ts comes after
  // s/student.ts, whose DOMContentLoaded draws the page into #app. (On a build the throw is in the first chunk.)
  expect(FILES.indexOf('s/app.ts')).toBeGreaterThan(FILES.indexOf('s/student.ts'));
  await page.route('**/' + part('s/app.ts'), async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await page.goto('/s/#demo-card');
  await expectCouldNotOpen(page, BROKE, urls, browserName);
  // Whatever student.js drew into #app since is under the guard's screen.
  await page.waitForTimeout(500);
  await expectCouldNotOpen(page, BROKE, urls, browserName);
  expect(thrown).toEqual(['a file that breaks']);
});

/* The page's clock in the test's hands, running as usual until the test moves it on, and the page opening with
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
  // Not to the page's load event: the held files hold it back.
  await page.goto('/s/#demo-card', { waitUntil: 'commit' });
  await expect(page.locator('#app .fv-first-frame .app-loading-logo')).toBeVisible();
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

test('a load slower than two minutes that keeps arriving: the logo the whole way, and the page opens', async ({
  page,
}) => {
  needsSourceFiles(test, 'it holds module files back one at a time');
  const files = ['s/rec-data.ts', 's/student.ts', 'shared/student-view.ts', 's/app.ts'].map(f => builtFile(f));
  const release = await openHolding(page, files);
  // A file every 40 s, four of them: 160 s in all, and never 45 s with nothing.
  for (const rel of files) {
    await page.clock.runFor(40_000);
    await expect(screenOf(page)).toHaveCount(0);
    await arrives(page, release, rel);
  }
  await cardOpen(page);
  await expect(screenOf(page)).toHaveCount(0);
});

test('a file that never arrives: the screen after 45 s with nothing, and the page opens when it comes', async ({
  page,
  browserName,
}) => {
  const urls = watchRequests(page);
  const late = part('s/rec-data.ts');
  const release = await openHolding(page, [late]);
  await page.clock.runFor(30_000);
  await expect(screenOf(page)).toHaveCount(0);
  await page.clock.runFor(20_000);
  await expectCouldNotOpen(page, WAIT, urls, browserName);

  release[late]();
  await expect(screenOf(page)).toHaveCount(0);
  await cardOpen(page);
  // The page is itself again.
  await expect(page.locator('#app')).not.toHaveAttribute('inert', '');
  await expect(page.locator('#app')).toHaveAttribute('aria-live', 'polite');
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
});
