/**
 * The Assignments calendar, slice B3 (docs/plans/assignments-calendar-plan.md, section B): the bar's menu
 * and its submenus stay inside the window at both edges, a right-click on an empty weekday opens its
 * menu, and a drag across empty days opens the form with those dates, in view with the keyboard in it.
 * Demo Mode, the build flag assignCalendar on, at 1366 × 640. Each test is one interaction; the drag runs
 * with the CPU slowed six times and waits on frames. What each item does is unit tested
 * (tests/assign-calendar-menus.test.js).
 */
import { test, expect } from '@playwright/test';
import { openView } from './helpers.js';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 1366, height: 640 } });

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function demo(page) {
  await page.addInitScript(() => localStorage.setItem('fv-build-assignCalendar', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  await page.goto('/assignments');
  await openView(page, 'calendar');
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

/* Drawing: a drag from one week's Friday to the next week's Tuesday, and Cancel on the drawn form
   closes it without asking (nothing was typed). */
async function drawAcross(page, a, b) {
  const from = await page.locator('.acal-day[data-day="' + a + '"]').boundingBox();
  const to = await page.locator('.acal-day[data-day="' + b + '"]').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height - 8);
  await page.mouse.down();
  for (const f of [0.3, 0.6, 1]) {
    await page.mouse.move(
      from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * f,
      from.y + from.height - 8 + (to.y - from.y) * f,
    );
    await frame(page);
  }
  await page.mouse.up();
}
async function emptyMonth(page) {
  await demo(page);
  await page.locator('[data-acal="undated"]').click();
  await page.locator('[data-acal="next"]').click();
  await page.locator('[data-acal="next"]').click();
  return page.locator('.acal-week').nth(1).locator('.acal-day');
}

test('a draw across a week row gives both dates; Cancel on the untouched form asks nothing', async ({ page }) => {
  const days = await emptyMonth(page);
  const fri = await days.nth(5).getAttribute('data-day');
  const tue = await page.locator('.acal-week').nth(2).locator('.acal-day').nth(2).getAttribute('data-day');
  await page.locator('.acal-week').nth(2).scrollIntoViewIfNeeded();
  await drawAcross(page, fri, tue);
  await expect(page.locator('#af-title')).toBeFocused();
  expect(await page.locator('#af-date-assigned').inputValue()).toBe(fri);
  expect(await page.locator('#af-due').inputValue()).toBe(tue);
  await page.locator('#new-assess-form [data-action="cancelAssessForm"]').click();
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(page.locator('#new-assess-form')).toBeHidden();
});

test('a draw across a month’s end, with a form open and typed in, asks first', async ({ page }) => {
  const days = await emptyMonth(page);
  const last = await page.locator('.acal-day:not(.is-out)').last().getAttribute('data-day');
  const next = await page.locator('.acal-day.is-out').last().getAttribute('data-day');
  await page.locator('.acal-day.is-out').last().scrollIntoViewIfNeeded();
  // A form already open, with a title typed.
  await page.locator('.atb-new [data-action="showNewForm"]').click();
  await page.locator('#af-title').fill('Half Written');
  await page.locator('.acal-day.is-out').last().scrollIntoViewIfNeeded();
  await drawAcross(page, last, next);
  await expect(page.locator('.confirm-overlay')).toContainText('Discard This Assessment?');
  await page.locator('.confirm-overlay button', { hasText: 'Discard' }).click();
  await expect(page.locator('#af-title')).toHaveValue('');
  expect(await page.locator('#af-date-assigned').inputValue()).toBe(last);
  expect(await page.locator('#af-due').inputValue()).toBe(next);
  expect(days).toBeTruthy();
});
