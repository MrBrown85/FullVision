/**
 * The Assignments calendar, slice B3 (docs/plans/assignments-calendar-plan.md, section B): the bar's menu
 * and its submenus stay inside the window at both edges, a right-click on an empty weekday opens its
 * menu, and a drag across empty days opens the form with those dates, in view with the keyboard in it.
 * Demo Mode, the build flag assignCalendar on, at 1366 × 740. Each test is one interaction; the drag runs
 * with the CPU slowed six times and waits on frames. What each item does is unit tested
 * (tests/assign-calendar-menus.test.js).
 */
import { test, expect } from '@playwright/test';
import { clickToolbarItem } from './helpers.js';

test.use({ viewport: { width: 1366, height: 740 } });

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function demo(page) {
  await page.addInitScript(() => localStorage.setItem('fv-build-assignCalendar', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  await page.goto('/assignments');
  await clickToolbarItem(page, 'more', '[data-acal="open"]');
  await expect(page.locator('#main .acal-page')).toBeVisible();
}
const inside = loc =>
  loc.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  });

for (const edge of ['left', 'right']) {
  test(`a bar’s menu and its Module submenu stay inside the window at the ${edge} edge`, async ({ page }) => {
    await demo(page);
    // A bar across the whole week: its ends are at the window's edges.
    const i = await page
      .locator('.acal-week')
      .nth(1)
      .locator('.acal-bar')
      .evaluateAll(els => els.findIndex(el => el.getBoundingClientRect().width > 1200));
    const b = await page.locator('.acal-week').nth(1).locator('.acal-bar').nth(i).boundingBox();
    const x = edge === 'left' ? b.x + 4 : b.x + b.width - 4;
    await page.mouse.click(x, b.y + b.height / 2, { button: 'right' });
    const menu = page.locator('.acal-ctx .acal-menu');
    await expect(menu).toBeVisible();
    expect(await inside(menu)).toBe(true);
    await page.locator('.acal-ctx .assess-sub-btn').last().hover();
    const sub = page.locator('.acal-ctx .assess-submenu:not([hidden])');
    await expect(sub).toBeVisible();
    expect(await inside(sub)).toBe(true);
    // Escape closes it, and the keyboard is back on the bar.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('.acal-ctx')).toHaveCount(0);
    await expect(page.locator('.acal-bar:focus')).toHaveCount(1);
  });
}

test('a right-click on an empty weekday opens No School This Day', async ({ page }) => {
  await demo(page);
  // With the pieces that have no due date hidden, next month has empty days.
  await page.locator('[data-acal="undated"]').click();
  await page.locator('[data-acal="next"]').click();
  const cell = page.locator('.acal-week').nth(2).locator('.acal-day').nth(3);
  const c = await cell.boundingBox();
  await page.mouse.click(c.x + c.width / 2, c.y + c.height - 8, { button: 'right' });
  await expect(page.locator('.acal-ctx .assess-menu-item').first()).toHaveText('No School This Day');
});

test('a drag across empty days opens the form with those dates, in view, the keyboard in its title', async ({
  page,
}) => {
  await demo(page);
  await page.locator('[data-acal="undated"]').click();
  await page.locator('[data-acal="next"]').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const days = page.locator('.acal-week').nth(2).locator('.acal-day');
  const from = await days.nth(1).boundingBox();
  const to = await days.nth(3).boundingBox();
  const y = from.y + from.height - 10;
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  for (const f of [0.3, 0.6, 1]) {
    await page.mouse.move(from.x + from.width / 2 + (to.x - from.x) * f, y);
    await frame(page);
  }
  await expect(days.nth(2)).toHaveClass(/is-target/);
  await page.mouse.up();
  await expect(page.locator('#af-title')).toBeFocused();
  expect(await page.locator('#af-date-assigned').inputValue()).toBe(await days.nth(1).getAttribute('data-day'));
  expect(await page.locator('#af-due').inputValue()).toBe(await days.nth(3).getAttribute('data-day'));
  expect(await inside(page.locator('#af-title'))).toBe(true);
});
