/**
 * The student page's one entry module: s/index.html loads s/entry.js, which the build makes one file and a few
 * chunks.
 *
 * One failed file: with one entry, a file that does not download stops every file, so shared/entry-guard.js turns
 * the hopping logo into This Page Could Not Open with Try Again, in a student's words (its tag says
 * data-fv-words="student"). Its screen is its own, over the first frame: s/student.ts draws over #app, and a file
 * after it that throws must not leave the half-loaded page on top. A file blocked, a file that throws as it runs,
 * and a file that never arrives (45 s with nothing); Try Again reloads, and with the file back the page opens. The
 * timer's other cases are in tests/entry-guard.test.js. The student page loads no Sentry
 * (docs/plans/student-page-build-plan.md), so nothing is sent anywhere.
 * Served through the production edge function, so the nonce policy applies. In Chromium and WebKit
 * (e2e/webkit/student/entry-student.txt).
 */
import { test, expect } from '@playwright/test';
import { builtFile, entryFile } from '../scripts/e2e-build.mjs';

/* The page's entry file, which holds most of its own files: the one a test fails to download. Read when a test runs. */
const entryOf = () => '**' + entryFile('s/index.html');
/* The first chunk the entry imports: the one a test adds a throw to, or holds back. */
const chunk = () => builtFile('shared/html.ts');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// FV_CPU=6 runs the page on a CPU slowed six times (docs/testing.md, Timing; Chromium only).
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

const cardOpen = page => expect(page.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 15000 });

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
  await page.route(entryOf(), route => (blocked ? route.abort() : route.continue()));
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
  // The real file, with a throw after it: it loads and links, then stops as it runs.
  await page.route('**/' + chunk(), async route => {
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

/* Every file the page names but `held` of them in, before the test moves the page's clock: they come in real time, and
   one that lands while the clock jumps starts the guard's 45 s again. */
async function othersIn(page, held) {
  const waiting = () =>
    page.evaluate(() => {
      const path = u => new URL(u, location.href).pathname;
      const got = new Set(window.__arrived.map(path));
      const named = document.querySelectorAll(
        'link[rel="modulepreload"], link[rel="preload"], link[rel="stylesheet"], script[src]',
      );
      return new Set([...named].map(el => path(el.href || el.src)).filter(file => !got.has(file))).size;
    });
  await expect.poll(waiting, { timeout: 30_000 }).toBe(held);
}

test('a file that never arrives: the screen after 45 s with nothing, and the page opens when it comes', async ({
  page,
  browserName,
}) => {
  const urls = watchRequests(page);
  const late = chunk();
  const release = await openHolding(page, [late]);
  // WebKit queues some files behind the held one, so there they never all come.
  if (browserName !== 'webkit') await othersIn(page, 1);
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
