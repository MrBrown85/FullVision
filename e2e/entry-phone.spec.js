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
import { builtFile, builtText, entryFile, needsSourceFiles } from '../scripts/e2e-build.mjs';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const FILES = entryImports(readFileSync('teacher-mobile/entry.js', 'utf-8'), 'teacher-mobile/entry.js');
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
const gone = rel => '**/' + (builtFile(rel) || entryFile('teacher-mobile/index.html').slice(1));
/* The file a test adds a throw to or holds back. A build has it inside a bigger file, so there the test takes
   a chunk the entry imports and the sign-in page does not, the one the build names for shared/calc.ts. */
const part = rel => {
  const file = builtFile(rel);
  return file === rel || file === rel.replace(/\.ts$/, '.js') ? file : builtFile('shared/calc.ts');
};

test.use({ serviceWorkers: 'block' });

/* FV_CPU=6 runs each test on a CPU slowed six times (Chromium only; docs/testing.md, Timing). */
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

/* Each module, as it starts to run, adds its path to window.__fvRan. `after` adds a line to the end of a file. */
async function markModules(page, after = {}) {
  const SOURCE = sourceNames();
  await page.route(/\.js(\?.*)?$/, async route => {
    const asked = new URL(route.request().url()).pathname.slice(1);
    const rel = SOURCE.get(asked);
    if (!rel) return route.continue();
    /* Read from the source tree, which the old build serves as written (every test here needs source files), not
       fetched through the server: about 190 files fetched at once reset CI's connections (ECONNRESET, "socket hang
       up"), and the file's text is what the server would send. */
    const body = `(globalThis.__fvRan ||= []).push(${JSON.stringify(rel)});\n` + builtText(asked) + (after[rel] || '');
    await route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body });
  });
}

/* The page as it was before its entry: one module tag per file the entry imports, where the entry's tag is. */
async function oldPage(page) {
  await page.route(/\/teacher-mobile\/(index\.html)?(\?.*)?$/, async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const html = await res.text();
    const block = /<script[^>]*entry-guard\.js"[^>]*><\/script>\s*<script[^>]*data-fv-entry><\/script>/;
    expect(html).toMatch(block);
    const tags = FILES.map(f => `<script type="module" src="/${builtFile(f)}"></script>`).join('\n    ');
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
  needsSourceFiles(test, 'it marks each module file as it runs');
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
  // The early files ran once each: the guard's list and the entry name them both, and a module runs once.
  expect(new Set(now).size).toBe(now.length);
  expect(errors).toEqual([]);
});

/* The early files (teacher-mobile/entry-early.js, which the guard starts: docs/plans/es-modules-plan.md, "Early
   files"): with a late file held back, the loading line shows, the outbox has opened its IndexedDB and the session's
   client is made (supabase.js restores the session from it), and nothing else has run. Let go, every file runs in
   the entry's order, each once, and DOMContentLoaded and load come after the last; a listener for load added by
   shared/data.ts as it runs (as its upload resume is) hears it. */
const EARLY_FILES = entryImports(
  readFileSync('teacher-mobile/entry-early.js', 'utf-8'),
  'teacher-mobile/entry-early.js',
);
const EARLY_ORDER = runOrder(EARLY_FILES);

test('with a late file held, the early files run; let go, DOMContentLoaded and load still come after every file', async ({
  page,
}) => {
  needsSourceFiles(test, 'it holds one module file while the early list runs');
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await markModules(page, {
    'shared/data.ts': '\nwindow.addEventListener("load", () => (window.__fvDataHeardLoad = true));\n',
  });
  await page.addInitScript(() => {
    window.__fvOpened = [];
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, version) => {
      window.__fvOpened.push(name);
      return open(name, version);
    };
    document.addEventListener('DOMContentLoaded', () => (globalThis.__fvRan ||= []).push('DOMContentLoaded'));
    addEventListener('load', () => (globalThis.__fvRan ||= []).push('load'));
  });
  let release;
  const held = new Promise(r => (release = r));
  await page.route('**/' + builtFile('teacher-mobile/tab-bar.ts'), async route => {
    await held;
    await route.fallback();
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//, { waitUntil: 'commit' });

  // Held: the line under the logo, the outbox's database, the session's client, and only the early files run.
  await expect(page.locator('#m-loading .app-loading-text')).toHaveText(/\S/);
  await expect.poll(() => page.evaluate(() => window.__fvOpened)).toContain('fv-outbox');
  expect(await page.evaluate(() => typeof window.getSupabase)).toBe('function');
  const whileHeld = await page.evaluate(() => globalThis.__fvRan);
  expect(whileHeld).toEqual(EARLY_ORDER);
  expect(EARLY_ORDER).toEqual(ORDER.slice(0, EARLY_ORDER.length));

  release();
  await expect(page.locator('#m-tab-bar')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => globalThis.__fvRan.includes('load'))).toBe(true);
  const ran = await page.evaluate(() => globalThis.__fvRan);
  const modules = ran.filter(x => x !== 'DOMContentLoaded' && x !== 'load');
  expect(modules).toEqual(ORDER);
  expect(ran.indexOf('DOMContentLoaded')).toBe(modules.length);
  expect(ran.indexOf('load')).toBe(modules.length + 1);
  expect(await page.evaluate(() => window.__fvDataHeardLoad)).toBe(true);
  expect(errors).toEqual([]);
});

test('an early file that does not download: Could Not Open, one report', async ({ page }) => {
  needsSourceFiles(test, 'it fails a file of the early list');
  await watchSentry(page);
  await page.route('**/' + builtFile('shared/loading-screen.ts'), route => route.abort());
  await openPhone(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
});

test('an early file that arrives after Could Not Open is up leaves the screen as it is', async ({ page }) => {
  needsSourceFiles(test, 'it holds a file of the early list');
  await watchSentry(page);
  let release;
  const held = new Promise(r => (release = r));
  await page.route('**/' + builtFile('shared/loading-screen.ts'), async route => {
    await held;
    await route.continue();
  });
  await page.route('**/' + builtFile('teacher-mobile/tab-bar.ts'), route => route.abort());
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//, { waitUntil: 'commit' });
  await expect(page.locator('#m-loading .app-loading-title')).toHaveText('FullVision Could Not Open');
  release();
  // The early list finishes (loading-screen.js has run and set FVLoading), and the screen is still the guard's.
  await expect.poll(() => page.evaluate(() => typeof window.FVLoading)).toBe('object');
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
});

test('an early file that throws as it runs: Could Not Open, reported once, through the entry', async ({ page }) => {
  needsSourceFiles(test, 'it adds a throw to a file of the early list');
  await watchSentry(page);
  const thrown = [];
  page.on('pageerror', e => thrown.push(e.message));
  await page.route('**/' + builtFile('shared/loading-screen.ts'), async route => {
    const res = await route.fetch();
    await route.fulfill({
      response: res,
      body: (await res.text()) + "\nthrow new Error('an early file that breaks');\n",
    });
  });
  await openPhone(page);
  await expectCouldNotOpen(page, null, BROKE);
  expect(thrown).toEqual(['an early file that breaks']);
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
/* After a throw the guard draws its own screen over everything (the files before the one that threw may still be at
   work on #m-loading); after a failed download or a hang it uses #m-loading. */
async function expectCouldNotOpen(page, why, hint = NETWORK) {
  const screen = page.locator(hint === BROKE ? 'body > .app-loading.is-failed' : '#m-loading');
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
  await page.route(gone('teacher-mobile/tab-bar.ts'), route => (blocked ? route.abort() : route.continue()));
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
  await page.route('**/' + part('teacher-mobile/tab-bar.ts'), async route => {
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
    const keep = document.querySelector('.app-loading.is-failed');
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
  needsSourceFiles(test, 'it adds a throw to one module file');
  await watchSentry(page);
  page.on('pageerror', () => {});
  await page.route('**/' + builtFile('teacher-mobile/tab-bar.ts'), async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await openPhone(page);
  await expectCouldNotOpen(page, null, BROKE);
  await expectQuietBehind(page);
});

/* shell.js, the entry's last file, starts boot() as its last line, and boot() hides #m-loading once the app has
   drawn. Had a throw come after that line, a screen in #m-loading would have gone with it, leaving the app on screen,
   inert, with nothing said. The guard's own screen, after a throw, stays. */
test('a throw after the app has started to open: Could Not Open stays when the app hides its loading screen', async ({
  page,
}) => {
  needsSourceFiles(test, 'it adds a throw to one module file');
  await watchSentry(page);
  page.on('pageerror', () => {});
  await page.route('**/' + builtFile('teacher-mobile/shell.ts'), async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('after boot');\n" });
  });
  await openPhone(page);
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('#m-tab-bar')).toBeVisible();
  await expectCouldNotOpen(page, null, BROKE);
  await expect(page.locator('body > .app-loading.is-failed')).toBeVisible();
  await expectQuietBehind(page);
});

test('behind Could Not Open after a failed download, the page is inert and hears no key', async ({ page }) => {
  await watchSentry(page);
  await page.route(gone('teacher-mobile/tab-bar.ts'), route => route.abort());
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
  needsSourceFiles(test, 'it holds module files back one at a time');
  await watchSentry(page);
  const files = ['teacher-mobile/tab-bar.ts', 'teacher-mobile/tab-grade.ts', 'shared/calc.ts', 'shared/data.ts'].map(
    f => builtFile(f),
  );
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
  const late = part('teacher-mobile/tab-bar.ts');
  const release = await openHolding(page, [late]);
  await page.clock.runFor(30_000);
  await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
  await page.clock.runFor(20_000);
  /* It names the files that had not arrived. WebKit queues some files behind the test's held request, so there
     the first it names may be those, in page order. */
  const named = browserName === 'webkit' ? '\\/[^)]+\\.js[^)]*' : '/' + late.replace(/\./g, '\\.');
  await expectCouldNotOpen(
    page,
    new RegExp(`^error: FullVision could not open: nothing arrived for 45 s while it was on screen \\(${named}\\)$`),
  );

  release[late]();
  await expect(page.locator('#m-loading')).not.toHaveClass(/is-failed/);
  await expect(page.locator('#m-loading .app-loading-title')).toHaveText('FullVision');
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
});
