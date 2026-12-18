/**
 * The desktop's one entry module (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): teacher/app.html loads
 * teacher/entry.js, which imports the files its 488 module tags used to load, in their order, and ends with
 * teacher/router.ts (Router.boot()). The sign-in page does the same with shared/login-entry.ts.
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
import { builtFile, entryFile, needsSourceFiles } from '../scripts/e2e-build.mjs';
import { appBooted } from './app-booted.js';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const ENTRY = 'teacher/entry.js';
const FILES = entryImports(readFileSync(ENTRY, 'utf-8'), ENTRY);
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
const gone = rel => '**/' + (builtFile(rel) || entryFile('teacher/app.html').slice(1));
/* The file a test adds a throw to or holds back. A build has it inside a bigger file, so there the test takes
   a chunk the entry imports and the sign-in page does not, the one the build names for shared/calc.ts. */
const part = rel => {
  const file = builtFile(rel);
  return file === rel || file === rel.replace(/\.ts$/, '.js') ? file : builtFile('shared/calc.ts');
};

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

/* Each module, as it starts to run, adds its path to window.__fvRan. A file the router loads later (Reports, the
   rubric library) is not one of them. */
async function markModules(page, after = {}) {
  const SOURCE = sourceNames();
  await page.route(/\.js(\?.*)?$/, async route => {
    const asked = new URL(route.request().url()).pathname.slice(1);
    const rel = SOURCE.get(asked);
    if (!rel) return route.continue();
    const res = await route.fetch();
    const body =
      `(globalThis.__fvRan ||= []).push(${JSON.stringify(rel)});\n` + (await res.text()) + (after[rel] || '');
    await route.fulfill({ response: res, body });
  });
}

/* The page as it was before its entry: one module tag per file the entry imports, where the entry's tag is. */
async function oldPage(page) {
  await page.route(/\/dashboard(\?.*)?$/, async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    const html = await res.text();
    const block = /<script[^>]*entry-guard\.js"[^>]*><\/script>\s*<script[^>]*data-fv-entry><\/script>/;
    expect(html).toMatch(block);
    const tags = FILES.map(f => `<script type="module" src="/${builtFile(f)}"></script>`).join('\n    ');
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
  needsSourceFiles(test, 'it marks each module file as it runs');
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

  expect(before.length).toBeGreaterThanOrEqual(489);
  expect(now).toEqual(before);
  expect(now).toEqual(ORDER);
  // The early files ran once each: the guard's list and the entry name them both, and a module runs once.
  expect(new Set(now).size).toBe(now.length);
  expect(errors).toEqual([]);
});

/* The early files (teacher/entry-early.js, which the guard starts: docs/plans/es-modules-plan.md, "Early files"):
   with a late file held back, the loading line shows, the outbox has opened its IndexedDB, the session's client is
   made, and nothing else has run. Let go, every file runs in the entry's order, each once, and DOMContentLoaded and
   load come after the last; a load listener shared/data.ts adds as it runs (as its upload resume is) hears it. */
const EARLY_ORDER = runOrder(entryImports(readFileSync('teacher/entry-early.js', 'utf-8'), 'teacher/entry-early.js'));

test('with a late file held, the early files run; let go, DOMContentLoaded and load still come after every file', async ({
  page,
}) => {
  needsSourceFiles(test, 'it holds one module file while the early list runs');
  test.setTimeout(120_000);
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
  await page.route('**/' + builtFile('teacher/page-dashboard.ts'), async route => {
    await held;
    await route.fallback();
  });
  await page.goto('/login.html?demo=1', { waitUntil: 'commit' });
  await page.waitForURL(/\/dashboard/, { waitUntil: 'commit' });

  // Held: the line under the logo, the outbox's database, the session's client, and only the early files run.
  await expect(page.locator('#app-loading .app-loading-text')).toHaveText(/\S/);
  await expect.poll(() => page.evaluate(() => window.__fvOpened)).toContain('fv-outbox');
  expect(await page.evaluate(() => typeof window.getSupabase)).toBe('function');
  expect(EARLY_ORDER).toEqual(ORDER.slice(0, EARLY_ORDER.length));
  expect(await page.evaluate(() => globalThis.__fvRan)).toEqual(EARLY_ORDER);

  release();
  await opened(page);
  await expect.poll(() => page.evaluate(() => globalThis.__fvRan.includes('load'))).toBe(true);
  const ran = await page.evaluate(() => globalThis.__fvRan);
  const modules = ran.filter(x => x !== 'DOMContentLoaded' && x !== 'load');
  expect(modules).toEqual(ORDER);
  expect(ran.indexOf('DOMContentLoaded')).toBe(modules.length);
  expect(ran.indexOf('load')).toBe(modules.length + 1);
  expect(await page.evaluate(() => window.__fvDataHeardLoad)).toBe(true);
  expect(errors).toEqual([]);
});

/* Behind Could Not Open the desktop is quiet: everything beside #app-loading (and its ancestors) is inert, Tab
   reaches Try Again and not Skip to Main Content, and ? opens no Keyboard Shortcuts (teacher/ui.ts listens on
   document). */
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
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Keyboard Shortcuts')).toHaveCount(0);
}

/* The last file throws after the app has booted and drawn: the router has already started fading #app-loading out
   and removes it 200 ms later, so the guard draws its own screen, which stays. */
test("a throw after the app has drawn: the guard's own screen, which stays; the page is inert and ? opens nothing", async ({
  page,
}) => {
  needsSourceFiles(test, 'it adds a throw to one module file');
  await watchSentry(page);
  page.on('pageerror', () => {});
  await page.route('**/' + builtFile('teacher/router.ts'), async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + "\nthrow new Error('a file that breaks');\n" });
  });
  await openDesktop(page);
  const screen = page.locator('body > .app-loading.is-failed');
  await expectCouldNotOpen(page, null, BROKE, screen);
  await page.waitForTimeout(600);
  await expect(screen).toBeVisible();
  await expect(screen).toHaveCSS('opacity', '1');
  await expectQuietBehind(page);
});

test('behind Could Not Open after a failed download, the page is inert and ? opens nothing', async ({ page }) => {
  await watchSentry(page);
  await page.route(gone('teacher/dash-overview.ts'), route => route.abort());
  await openDesktop(page);
  await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/);
  await expectQuietBehind(page);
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
   work on #app-loading); after a failed download or a hang it uses #app-loading. */
async function expectCouldNotOpen(
  page,
  why,
  hint = NETWORK,
  screen = page.locator(hint === BROKE ? 'body > .app-loading.is-failed' : '#app-loading'),
) {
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
  await page.route(gone('teacher/dash-overview.ts'), route => (blocked ? route.abort() : route.continue()));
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
  await page.route('**/' + part('teacher/ui.ts'), async route => {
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
  needsSourceFiles(test, 'it holds module files back one at a time');
  test.setTimeout(90_000);
  await watchSentry(page);
  const files = ['teacher/page-dashboard.ts', 'teacher/page-gradebook.ts', 'shared/calc.ts', 'shared/data.ts'].map(f =>
    builtFile(f),
  );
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
  const late = part('teacher/page-dashboard.ts');
  const release = await openHolding(page, [late]);
  await page.clock.runFor(30_000);
  await expect(page.locator('#app-loading')).not.toHaveClass(/is-failed/);
  await page.clock.runFor(20_000);
  /* One report, naming files. Which ones is the next test's: Playwright's clock empties the page's
     performance.getEntriesByType, so here the guard sees only the 250 entries its observer is given at once. */
  await expectCouldNotOpen(
    page,
    /^error: FullVision could not open: nothing arrived for 45 s while it was on screen \(\/[^)]+\.js[^)]*\)$/,
  );

  release[late]();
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
  needsSourceFiles(test, 'it holds one module file back');
  test.setTimeout(120_000);
  await watchSentry(page);
  let release;
  const held = new Promise(r => (release = r));
  await page.route('**/' + builtFile('teacher/page-dashboard.ts'), async route => {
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

/* The network drops right after the sign-in page arrives: the page itself, and the stylesheets and classic scripts it
   names, come; nothing after them does (no module, no font, no picture). The guard's screen is still styled, because
   the page links shared/loading-screen.css up front (scripts/modules/entry.mjs writes it), and it fits a phone and a
   wide window. */
async function dropAfterThePage(page) {
  const state = { down: true, named: new Set() };
  await page.route('**/*', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.resourceType() === 'document') {
      const res = await route.fetch();
      const html = await res.text();
      for (const [tag] of html.matchAll(/<(?:link|script)\b[^>]*>/g)) {
        if (/type="module"|rel="modulepreload"/.test(tag)) continue;
        const ref = /(?:href|src)="([^"]+)"/.exec(tag);
        if (ref && /^(<link[^>]*rel="stylesheet"|<script)/.test(tag))
          state.named.add(new URL(ref[1], req.url()).pathname);
      }
      return route.fulfill({ response: res, body: html });
    }
    if (!state.down || state.named.has(path)) return route.continue();
    return route.abort();
  });
  return state;
}

for (const width of [375, 1440])
  test(`the sign-in page with the network gone after it arrives: the guard's own screen, styled, fitting ${width} px, and one report`, async ({
    page,
  }) => {
    await watchSentry(page);
    await page.setViewportSize({ width, height: 800 });
    const net = await dropAfterThePage(page);
    await page.goto('/login.html');
    // The sign-in page has no loading screen: the guard's own, over the form, with shared/loading-screen.css.
    const screen = page.locator('body > .app-loading[data-fv-loading="teacher"]');
    await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/, NETWORK, screen);
    expect(net.named.has('/shared/loading-screen.css')).toBe(true);
    await expect(screen).toHaveCSS('position', 'fixed');
    await expect(page.locator('link[rel="stylesheet"][href$="shared/loading-screen.css"]')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(false);
    // It fits: the screen covers the window, its words and Try Again are inside it, and nothing runs off the side.
    const fit = await screen.evaluate(el => {
      const r = el.getBoundingClientRect();
      const parts = [...el.querySelectorAll('.app-loading-title, .app-loading-message, .app-loading-retry')].map(p =>
        p.getBoundingClientRect(),
      );
      return {
        covers: r.left <= 0 && r.top <= 0 && r.right >= innerWidth && r.bottom >= innerHeight,
        inside: parts.every(p => p.left >= 0 && p.right <= innerWidth && p.top >= 0 && p.bottom <= innerHeight),
        cut: [...el.querySelectorAll('.app-loading-title, .app-loading-message')].some(
          p => p.scrollWidth > p.clientWidth,
        ),
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(fit).toEqual({ covers: true, inside: true, cut: false, wide: false });

    net.down = false;
    await page.getByRole('button', { name: 'Try Again' }).click();
    await expect(page.locator('#demo-mode-btn')).toBeVisible();
    await expect(page.locator('.app-loading')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-fv-entry-ran'))).toBe(true);
    await page.locator('#demo-mode-btn').click();
    // A phone-wide window opens the phone's app; a wide one the desktop.
    if (width < 768) await page.waitForURL(/teacher-mobile\//);
    else {
      await page.waitForURL(/\/dashboard/);
      await opened(page);
    }
  });
