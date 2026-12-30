import { test, expect } from '@playwright/test';

/* One name on screen for a student: the preferred name, then the last name. Demo Mode's Jasper Gill goes by Jas, so the
   phone says "Jas Gill". */
test.use({ viewport: { width: 1440, height: 900 } });

test('the phone says Jas Gill', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('.m-card-stack-item[data-depth="0"]')).toBeVisible();
  // The All Students sheet lists every student by the same name.
  await page.locator('.m-card-stack-item[data-depth="0"] .m-sc-who').click();
  const cell = page.locator('.m-cell[data-sid="st7"]').first();
  await expect(cell).toContainText('Jas Gill');
  await expect(cell.locator('.m-cell-avatar')).toHaveText('JG');
});
