import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* The tag search in the observation editor's Add Tag popover. Typing in it
   threw "filterPopoverItems is not defined": the filter panel's rebuild
   removed the function but left the search box that calls it. It narrows the
   tags again. */

test('typing in the Add Tag search narrows the tags and throws nothing', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.goto('/observations');
  const card = page.locator('.obs-card').first();
  await expect(card).toBeVisible();
  await card.click();
  const ed = page.locator('#obs-focus-card');
  await expect(ed).toBeVisible();
  await ed.getByRole('button', { name: '+ Add Tag' }).click();
  const pop = page.locator('#focus-tag-dropdown');
  await expect(pop).toBeVisible();
  const items = pop.locator('.obs-popover-item');
  const all = await items.count();
  expect(all).toBeGreaterThan(1);
  const first = ((await items.first().textContent()) || '').trim();
  const visible = () => items.evaluateAll(els => els.filter(e => e.style.display !== 'none').length);
  await pop.locator('.obs-popover-search').fill(first.slice(0, 4));
  expect(await visible()).toBeGreaterThan(0);
  await pop.locator('.obs-popover-search').fill('zzzzqq');
  expect(await visible()).toBe(0);
  await pop.locator('.obs-popover-search').fill('');
  expect(await visible()).toBe(all);
  expect(errors).toEqual([]);
});
