import { test, expect } from '@playwright/test';

/* A slider's lit pill only slides: the copy that moves has the lit pill's own colour from its first frame, and no
   real pill shows under it while it moves, so nothing fades out, fades in or pops at the end (shared/seg-glide.js;
   Colin, Dec 6 2026: "they don't only slide, they both slide and flash"). The phone's buttons fade their colour
   in 0.2 s, so the copy took the new pill's colour at the start of its fade (clear), the old pill faded out under
   it, and the new one popped in when the copy went. */

test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });

const SLOW = Number(process.env.FV_SLOW) || 0; // FV_SLOW=4 runs it with the CPU slowed four times (docs/testing.md, Timing)
async function slow(page) {
  if (!SLOW || test.info().project.use.browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
}

/** Each frame while a glide runs in `track`: the copy's colour and every real button's. */
function watch(page, track) {
  return page.evaluate(track => {
    window.__frames = [];
    const t0 = performance.now();
    const look = () => {
      const t = document.querySelector(track);
      const g = t && t.querySelector('.seg-glide');
      if (g)
        window.__frames.push({
          copy: getComputedStyle(g).backgroundColor,
          real: [...t.children].filter(b => b !== g).map(b => getComputedStyle(b).backgroundColor),
        });
      if (performance.now() - t0 < 600) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, track);
}

function onlySlid(frames) {
  expect(frames.length).toBeGreaterThan(3);
  for (const f of frames) {
    expect(f.copy).not.toBe('rgba(0, 0, 0, 0)');
    expect(f.real.every(c => c === 'rgba(0, 0, 0, 0)')).toBe(true);
  }
}

test('the phone’s Observe filter: the pill only slides', async ({ page }) => {
  await slow(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.locator('.m-tab-item[data-tab="observe"]').click();
  const track = '.m-obs-track';
  await expect(page.locator(track)).toBeVisible();
  await page.waitForTimeout(400);
  await watch(page, track);
  await page.locator(track + ' .m-seg-btn', { hasText: 'Growth' }).click();
  await page.waitForTimeout(700);
  onlySlid(await page.evaluate(() => window.__frames));
  await expect(page.locator(track + ' .m-seg-btn', { hasText: 'Growth' })).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );
});
