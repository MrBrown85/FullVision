/**
 * The desktop's one entry module: teacher/app.html loads teacher/entry.js, which ends with teacher/router.ts
 * (Router.boot()), and the sign-in page loads shared/login-entry.ts. The build makes each one file and a few chunks.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into FullVision Could Not Open with Try Again. A file blocked (one report to Sentry), a file
 * that throws as it runs (no report of its own: sentry-init.js has it), a file that never arrives (45 s with
 * nothing, one report, and the logo again when it comes); Try Again reloads, and with the file back the app opens.
 * The timer's other cases are in tests/entry-guard.test.js. On the sign-in page, which has no loading screen, the guard draws its own, styled. Served through the production edge function, so the nonce
 * policy applies. FV_CPU=6 runs the page on a CPU slowed six times (docs/testing.md, Timing; Chromium only).
 */
import { test, expect } from '@playwright/test';
import { builtFile, entryFile } from '../scripts/e2e-build.mjs';
import { appBooted } from './app-booted.js';

/* The page's entry file, which holds most of its own files: the one a test fails to download. Read when a test runs. */
const entryOf = () => '**' + entryFile('teacher/app.html');
/* A chunk the entry imports and the sign-in page does not: the one a test adds a throw to, or holds back. */
const chunk = () => builtFile('shared/calc.ts');

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

async function openDesktop(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/);
}

async function opened(page) {
  await appBooted(page);
  await expect(page.locator('#main')).not.toBeEmpty();
}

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

/* The entry's last act, after every file of the app has run, is to mark the page as opened. Here it throws instead. The
   build puts that line in the entry's file or in the chunk it imports, both named for the page. */
async function throwAtTheEnd(page) {
  const mark = /document\.documentElement\.setAttribute\([`'"]data-fv-entry-ran[`'"],\s*[`'"]{2}\)/;
  await page.route('**/bundle/app-*.js', async route => {
    const res = await route.fetch();
    const body = (await res.text()).replace(mark, "(() => { throw new Error('a file that breaks'); })()");
    await route.fulfill({ response: res, body });
  });
}

/* The last file throws after the app has booted and drawn: the router has already started fading #app-loading out
   and removes it 200 ms later, so the guard draws its own screen, which stays. */
test("a throw after the app has drawn: the guard's own screen, which stays; the page is inert and ? opens nothing", async ({
  page,
}) => {
  await watchSentry(page);
  page.on('pageerror', () => {});
  await throwAtTheEnd(page);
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
  await page.route(entryOf(), route => route.abort());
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
  await page.route(entryOf(), route => (blocked ? route.abort() : route.continue()));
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
  await page.route('**/' + chunk(), async route => {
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

test('a file that never arrives: Could Not Open after 45 s with nothing, and the logo again when it comes', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await watchSentry(page);
  const late = chunk();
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
