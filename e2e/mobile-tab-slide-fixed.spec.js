import { test, expect } from '@playwright/test';

/* A tapped tab slides the page (teacher-mobile/tab-slide.js), and what the page holds fixed on screen stays where it
   is while it slides: Observe's + button comes in at its own height above the tab bar, never low in it, and does
   not jump when the move ends (Colin, Dec 6 2026: it "starts clipped into the bottom menu bar then jumps above
   it"); and Bulletins' two buttons slid in at the top before the feed had loaded: "jarring"). In Safari the screens run on under the toolbar, taller than what fixed measures from, so a copy's fixed
   button sat that much lower; the spec makes the screens taller the same way. The copies sit in a closed shadow root; this spec opens it to measure them. Demo Mode, 402 x 874. */

test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });

const SLOW = Number(process.env.FV_SLOW) || 0; // FV_SLOW=4 runs it with the CPU slowed four times (docs/testing.md, Timing)
async function slow(page) {
  if (!SLOW || test.info().project.use.browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
}

test('Observe’s + button slides in at its own height above the tab bar', async ({ page }) => {
  await page.addInitScript(() => {
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) {
      const root = attach.call(this, Object.assign({}, init, { mode: 'open' }));
      window.__slideRoot = root;
      return root;
    };
  });
  await slow(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('.m-tab-item[data-tab="students"]')).toBeVisible();
  // As in Safari, the page runs on under the toolbar: the screens are taller than what fixed measures from.
  await page.addStyleTag({ content: '#m-nav-stack { flex: none !important; height: calc(100vh + 80px) !important; }' });
  // Watch the copies for the move's first frames: where the copy's + button sits.
  await page.evaluate(() => {
    window.__fabs = [];
    const look = () => {
      const fab = window.__slideRoot && window.__slideRoot.querySelector('.m-tab-ghosts .m-fab');
      if (fab) window.__fabs.push(fab.getBoundingClientRect().bottom);
      if (window.__fabs.length < 3) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.locator('.m-tab-item[data-tab="observe"]').click();
  await expect.poll(() => page.evaluate(() => window.__fabs.length)).toBeGreaterThan(0);
  const real = await page.locator('#m-screen-observe .m-fab, .m-fab').first().boundingBox();
  const bar = await page.locator('#m-tab-bar').boundingBox();
  const seen = await page.evaluate(() => window.__fabs);
  for (const bottom of seen) {
    expect(Math.abs(bottom - (real.y + real.height))).toBeLessThan(1);
    expect(bottom).toBeLessThan(bar.y);
  }
});

test('Bulletins slides in with its two buttons at the bottom even before the feed has loaded', async ({ page }) => {
  await page.addInitScript(() => {
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) {
      const root = attach.call(this, Object.assign({}, init, { mode: 'open' }));
      window.__slideRoot = root;
      return root;
    };
  });
  await slow(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('.m-tab-item[data-tab="students"]')).toBeVisible();
  // The feed not loaded yet, as a signed-in phone has it for a moment: the copy that slides in has no bubbles.
  await page.evaluate(() => {
    window.getBulletins = () => [];
    window.__tops = [];
    const look = () => {
      const g = window.__slideRoot && window.__slideRoot.querySelector('.m-tab-ghosts [data-m-bulletin="photo"]');
      if (g) window.__tops.push(g.getBoundingClientRect().top);
      if (window.__tops.length < 3) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.locator('.m-tab-item[data-tab="bulletins"]').click();
  await expect.poll(() => page.evaluate(() => window.__tops.length)).toBeGreaterThan(0);
  // The page's own button (document.querySelector does not reach into the copies' shadow root).
  const real = await page.evaluate(
    () => document.querySelector('[data-m-bulletin="photo"]').getBoundingClientRect().top,
  );
  for (const top of await page.evaluate(() => window.__tops)) expect(Math.abs(top - real)).toBeLessThan(1);
});
