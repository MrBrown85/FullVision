/**
 * Standard-resolution screens (the older Dell audit, Nov 28 2026): shared/styles.css darkens the page a shade for a
 * computer under 2x. The phone app keeps the values the Mac shows. Demo Mode, Science 8.
 */
import { test, expect } from '@playwright/test';

/* Each colour as the browser resolves it, a token's (by its name) and an expected one alike: a build's stylesheet may
   write the same colour another way (#00000017 for rgba(0, 0, 0, 0.09)). */
const resolved = (page, colours) =>
  page.evaluate(colours => {
    const probe = document.body.appendChild(document.createElement('i'));
    const as = c => ((probe.style.color = c.startsWith('--') ? `var(${c})` : c), getComputedStyle(probe).color);
    const out = Object.fromEntries(Object.entries(colours).map(([k, c]) => [k, as(c)]));
    probe.remove();
    return out;
  }, colours);
const NAMES = { bg: '--bg', bg2: '--bg-secondary', text2: '--text-2', divider: '--divider-subtle' };
const tokens = page => resolved(page, NAMES);

const MAC = { bg: '#f5f5f7', bg2: '#ececf0', text2: '#636366', divider: 'rgba(0, 0, 0, 0.06)' };

test('the phone app keeps the Mac values on a 1x screen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile/, { timeout: 15000 });
  await page.locator('body.mobile-mode').waitFor();
  expect(await tokens(page)).toEqual(await resolved(page, MAC));
  await context.close();
});
