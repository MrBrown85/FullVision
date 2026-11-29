/**
 * Standard-resolution screens (the older Dell audit, Nov 28 2026): on a screen
 * under 2x in light mode, teacher/styles.css darkens the page a shade and
 * firms the hairlines and small shadows, so white cards stand off the page on
 * a dim school laptop. A Retina screen, dark mode and print keep the values
 * the Mac shows. Demo Mode, Science 8, at the 1366 x 640 Dell size.
 */
import { test, expect } from '@playwright/test';

async function open(browser, opts) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 640 }, ...opts });
  const page = await context.newPage();
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance').waitFor();
  return { context, page };
}

const tokens = page =>
  page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim();
    return { bg: v('--bg'), bg2: v('--bg-secondary'), text2: v('--text-2'), divider: v('--divider-subtle') };
  });

const MAC = { bg: '#f5f5f7', bg2: '#ececf0', text2: '#636366', divider: 'rgba(0, 0, 0, 0.06)' };

test('a 1x screen in light mode gets the darker page and firmer edges', async ({ browser }) => {
  const { context, page } = await open(browser, { deviceScaleFactor: 1, colorScheme: 'light' });
  expect(await tokens(page)).toEqual({
    bg: '#eeeff2',
    bg2: '#e5e6eb',
    text2: '#5c5c61',
    divider: 'rgba(0, 0, 0, 0.09)',
  });
  await context.close();
});

test('a 1.25x Windows screen (125% scaling) gets them too', async ({ browser }) => {
  const { context, page } = await open(browser, { deviceScaleFactor: 1.25, colorScheme: 'light' });
  expect((await tokens(page)).bg).toBe('#eeeff2');
  await context.close();
});

test('a Retina screen keeps the Mac values', async ({ browser }) => {
  const { context, page } = await open(browser, { deviceScaleFactor: 2, colorScheme: 'light' });
  expect(await tokens(page)).toEqual(MAC);
  await context.close();
});

test('dark mode and print keep their own values', async ({ browser }) => {
  const { context, page } = await open(browser, { deviceScaleFactor: 1, colorScheme: 'dark' });
  expect((await tokens(page)).bg).toBe('#1c1c1e');
  await page.emulateMedia({ media: 'print', colorScheme: 'light' });
  expect(await tokens(page)).toEqual(MAC);
  await context.close();
});

test('the phone app keeps the Mac values on a 1x screen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile/, { timeout: 15000 });
  await page.locator('body.mobile-mode').waitFor();
  const v = await page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    const t = n => cs.getPropertyValue(n).trim();
    return { bg: t('--bg'), bg2: t('--bg-secondary'), text2: t('--text-2'), divider: t('--divider-subtle') };
  });
  expect(v).toEqual(MAC);
  await context.close();
});
