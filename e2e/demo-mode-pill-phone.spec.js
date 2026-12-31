/**
 * Demo Mode says so in each tab's header of the phone app: an amber Demo Mode pill whose sheet explains Demo Mode and
 * offers Create an Account, Sign In and Reset Demo Data.
 */
import { test, expect } from '@playwright/test';

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('each tab shows the pill, and it opens the Demo Mode sheet', async ({ page }) => {
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/teacher-mobile\//);
    await expect(page.locator('#m-loading')).toBeHidden();
    const pill = page.locator('.m-screen .m-tabbar-demo');
    await expect(pill).toHaveCount(1);
    await expect(pill).toBeVisible();
    // The class name at the left, as on the student page's header, and the pill right after it.
    const bar = await page.locator('.m-tabbar-inner').first().boundingBox();
    const p = await pill.boundingBox();
    const name = await page.locator('.m-screen .m-tabbar-class').first().boundingBox();
    expect(name.x).toBeLessThan(p.x);
    expect(p.x + p.width).toBeLessThanOrEqual(bar.x + bar.width);

    for (const tab of ['observe', 'grade', 'students']) {
      await page.locator(`#m-tab-bar [data-tab="${tab}"]`).click();
      await expect(page.locator('.m-screen .m-tabbar-demo')).toBeVisible();
    }

    await pill.click();
    const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Demo Mode');
    await expect(sheet).toContainText('Nothing is saved to an account.');
    await expect(sheet.getByRole('button', { name: 'Create an Account' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Sign In' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Reset Demo Data' })).toBeVisible();

    // Reset Demo Data asks inside the sheet; Cancel goes back.
    await sheet.getByRole('button', { name: 'Reset Demo Data' }).click();
    await expect(sheet).toContainText(
      'All classes are deleted and the sample Science 8 class is restored. This cannot be undone.',
    );
    await expect(sheet.getByRole('button', { name: 'Reset', exact: true })).toBeVisible();
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet.getByRole('button', { name: 'Create an Account' })).toBeVisible();

    // A change from before December 29 2026 that never went stops Sign In inside the sheet.
    await page.evaluate(() =>
      localStorage.setItem('fv-sync-queue-v1', '{"entries":[{"id":"one","endpoint":"upsert_score","payload":{}}]}'),
    );
    await sheet.getByRole('button', { name: 'Sign In' }).click();
    await expect(sheet).toContainText('Unsent Changes');
    await expect(sheet).toContainText(
      '1 change has not reached the server. Leaving Demo Mode signs out and deletes it.',
    );
    await expect(sheet.getByRole('button', { name: 'Leave Demo Mode' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet.getByRole('button', { name: 'Create an Account' })).toBeVisible();

    // Reset runs it: the sample class comes back after the reload.
    await sheet.getByRole('button', { name: 'Reset Demo Data' }).click();
    await sheet.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.waitForLoadState('load');
    await expect(page.locator('#m-loading')).toBeHidden();
    await expect(page.locator('.m-screen .m-tabbar-demo')).toBeVisible();
    await expect(page.locator('.m-tabbar-name').first()).toHaveText('Science 8');
  });
});
