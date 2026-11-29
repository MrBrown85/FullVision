import { test } from '@playwright/test';
test('shot', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  await page.goto('/login.html?demo=1'); await page.waitForURL(/dashboard/);
  const t = page.locator('.dash-comp-list .dash-comp-tick').first(); await t.waitFor(); await t.hover();
  const b = await t.boundingBox();
  await page.screenshot({ path: process.env.SHOT, clip: { x: Math.max(0, b.x - 30), y: b.y - 30, width: 160, height: 60 } });
});
