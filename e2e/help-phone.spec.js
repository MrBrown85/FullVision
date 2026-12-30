/** The phone app's Settings leads to the help site. */
import { test, expect } from '@playwright/test';

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  test('Settings links to the help site', async ({ page }) => {
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/teacher-mobile\//);
    await expect(page.locator('#m-loading')).toBeHidden();
    await page.locator('[data-action="m-settings"]').first().click();
    const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
    const link = sheet.getByRole('link', { name: 'Help' });
    await expect(link).toHaveAttribute('href', '/help');
    await expect(link).toHaveAttribute('target', '_blank');
  });
});
