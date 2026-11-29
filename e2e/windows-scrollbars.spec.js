/**
 * Scrollbars on Windows (the older Dell audit, Nov 28 2026): Windows draws a
 * 17 px grey bar in every box that scrolls, so on Windows only (html.fv-windows,
 * shared/device.js) teacher/styles.css makes them thin and in the app's grey.
 * A Mac keeps its own bars. A box that hides its bar or draws its own keeps
 * its rule. Demo Mode, Science 8.
 */
import { test, expect } from '@playwright/test';

const WIN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
const MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function open(browser, userAgent) {
  const context = await browser.newContext({ userAgent, viewport: { width: 1366, height: 640 } });
  const page = await context.newPage();
  // Chrome reports its platform as well as its user agent; make both say the same.
  await page.addInitScript(ua => {
    const plat = /Windows/.test(ua) ? 'Win32' : 'MacIntel';
    Object.defineProperty(navigator, 'platform', { get: () => plat });
    Object.defineProperty(navigator, 'userAgentData', {
      get: () => ({ platform: /Windows/.test(ua) ? 'Windows' : 'macOS' }),
    });
  }, userAgent);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('#gb-roster-list').waitFor();
  return { context, page };
}

const style = (page, sel) =>
  page.evaluate(s => {
    const el = document.querySelector(s);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { width: cs.scrollbarWidth, color: cs.scrollbarColor };
  }, sel);

test('on Windows every scrolling box has a thin bar in the app grey', async ({ browser }) => {
  const { context, page } = await open(browser, WIN_UA);
  expect(await page.evaluate(() => document.documentElement.classList.contains('fv-windows'))).toBe(true);
  for (const sel of ['#gb-roster-list', '#main', 'html']) {
    const s = await style(page, sel);
    expect(s, sel).not.toBeNull();
    expect(s.width, sel).toBe('thin');
    expect(s.color, sel).toMatch(/rgba\(0, 0, 0, 0\.3\)/);
  }
  // The Gradebook grid too.
  await page.goto('/gradebook?course=sci8');
  await page.locator('#gb-data').waitFor();
  expect((await style(page, '#gb-data')).width).toBe('thin');
  await context.close();
});

test('on a Mac nothing changes: the class is not set and the bars are the system ones', async ({ browser }) => {
  const { context, page } = await open(browser, MAC_UA);
  expect(await page.evaluate(() => document.documentElement.classList.contains('fv-windows'))).toBe(false);
  expect((await style(page, '#gb-roster-list')).width).toBe('auto');
  await context.close();
});

test('on Windows a box that hides its bar keeps it hidden', async ({ browser }) => {
  const { context, page } = await open(browser, WIN_UA);
  // The top bar's tabs hide their sideways bar on a narrow window (teacher/styles.css .tb-seg).
  await page.setViewportSize({ width: 700, height: 640 });
  const s = await style(page, '.tb-seg');
  expect(s).not.toBeNull();
  expect(s.width).toBe('none');
  await context.close();
});
