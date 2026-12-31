/**
 * The phone's one entry module: teacher-mobile/index.html loads teacher-mobile/entry.js, which the build makes one
 * file and a few chunks.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into FullVision Could Not Open with Try Again. A file blocked (one report to Sentry), a file
 * that throws as it runs (no report of its own: sentry-init.js has it), a file that never arrives (45 s with
 * nothing, one report); Try Again reloads, and with the file back the app opens. The timer's other cases are in
 * tests/entry-guard.test.js.
 * Served through the production edge function, so the nonce policy applies.
 */
import { test, expect } from '@playwright/test';
import { builtFile, entryFile } from '../scripts/e2e-build.mjs';

/* The page's entry file, which holds most of its own files: the one a test fails to download. Read when a test runs. */
const entryOf = () => '**' + entryFile('teacher-mobile/index.html');
/* A chunk the entry imports and the sign-in page does not: the one a test adds a throw to, or holds back. */
const chunk = () => builtFile('shared/constants.ts');

test.use({ serviceWorkers: 'block' });

/* FV_CPU=6 runs each test on a CPU slowed six times (Chromium only; docs/testing.md, Timing). */
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

async function openPhone(page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
}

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
  await page.route(entryOf(), route => (blocked ? route.abort() : route.continue()));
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
  await page.route('**/' + chunk(), async route => {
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

/* The entry's last act, after every file of the app has run, is to mark the page as opened. Here it throws instead. The
   build puts that line in the entry's file or in the chunk it imports, named for the page or for its folder. */
async function throwAtTheEnd(page) {
  const mark = /document\.documentElement\.setAttribute\([`'"]data-fv-entry-ran[`'"],\s*[`'"]{2}\)/;
  await page.route(/\/bundle\/(?:index|teacher-mobile)-[^/]+\.js$/, async route => {
    const res = await route.fetch();
    const body = (await res.text()).replace(mark, "(() => { throw new Error('a file that breaks'); })()");
    await route.fulfill({ response: res, body });
  });
}

/* shell.js, the entry's last file, starts boot() as its last line, and boot() hides #m-loading once the app has
   drawn. Had a throw come after that line, a screen in #m-loading would have gone with it, leaving the app on screen,
   inert, with nothing said. The guard's own screen, after a throw, stays. */
test('a throw after the app has started to open: Could Not Open stays when the app hides its loading screen', async ({
  page,
}) => {
  await watchSentry(page);
  page.on('pageerror', () => {});
  await throwAtTheEnd(page);
  await openPhone(page);
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('#m-tab-bar')).toBeVisible();
  await expectCouldNotOpen(page, null, BROKE);
  await expect(page.locator('body > .app-loading.is-failed')).toBeVisible();
  await expectQuietBehind(page);
});

test('behind Could Not Open after a failed download, the page is inert and hears no key', async ({ page }) => {
  await watchSentry(page);
  await page.route(entryOf(), route => route.abort());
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

/* Every preloaded file but `held` of them in, before the test moves the page's clock: they come in real time, and one
   that lands while the clock jumps starts the guard's 45 s again. */
async function othersIn(page, held) {
  const waiting = () =>
    page.evaluate(() => {
      const path = u => new URL(u, location.href).pathname;
      const got = new Set(window.__arrived.map(path));
      return [...document.querySelectorAll('link[rel="modulepreload"]')].filter(l => !got.has(path(l.href))).length;
    });
  await expect.poll(waiting, { timeout: 30_000 }).toBe(held);
}

test('a file that never arrives: Could Not Open after 45 s with nothing, and the logo again when it comes', async ({
  page,
  browserName,
}) => {
  await watchSentry(page);
  const late = chunk();
  const release = await openHolding(page, [late]);
  // WebKit queues some files behind the held one, so there they never all come.
  if (browserName !== 'webkit') await othersIn(page, 1);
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
