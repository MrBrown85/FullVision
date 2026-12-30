/**
 * The sign-in page's one entry module (shared/login-entry.ts) when the network goes as it arrives. A file that does not
 * download stops every file, so shared/entry-guard.js shows FullVision Could Not Open with Try Again. This page has no
 * loading screen, so the guard draws its own, styled. The timer's cases are in tests/entry-guard.test.js. Served through
 * the production edge function, so the nonce policy applies. FV_CPU=6 runs the page on a CPU slowed six times
 * (docs/testing.md, Timing; Chromium only).
 */
import { test, expect } from '@playwright/test';
import { dashboardAskedFor } from './dashboard-asked-for.js';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_CPU || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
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

/* `why` is the one report the guard sends. */
async function expectCouldNotOpen(page, why, screen) {
  await expect(screen).toHaveAttribute('role', 'alert');
  await expect(screen).toHaveClass(/is-failed/);
  await expect(screen.locator('.app-loading-title')).toHaveText('FullVision Could Not Open');
  await expect(screen.locator('.app-loading-message')).toHaveText(NETWORK);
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
  await expect.poll(() => page.evaluate(() => window.__sentry)).toEqual([expect.stringMatching(why)]);
}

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
    await expectCouldNotOpen(page, /^error: FullVision could not open: a file did not download/, screen);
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
    const sentToTheDashboard = await dashboardAskedFor(page);
    await page.locator('#demo-mode-btn').click();
    // A phone-wide window opens the phone's app; a wide one asks for the computer's.
    if (width < 768) await page.waitForURL(/teacher-mobile\//);
    else await sentToTheDashboard();
  });
