/**
 * Observation follow-ups (docs/DECISIONS.md, "Observation follow-ups") on the phone, in Demo Mode: the card shows them, and
 * + Follow Up opens as the sheet's second page. Demo Mode's sample class has one concern with two follow-ups (Ethan
 * Dubois, "Needed a few reminders...").
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const SEEDED = 'qo_seed_st6_0';

async function enterDemo(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
}

test.describe('Observation follow-ups on the phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the card shows them and + Follow Up opens as the sheet’s second page', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    await page.locator('.m-obs-track .m-seg-btn[data-filter="sentiment:concern"]').click();
    const card = page.locator('.m-obs-card[data-obid="' + SEEDED + '"]');
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('.obs-fu-toggle')).toHaveText(/^2 follow-ups · last /);
    await card.locator('.obs-fu-toggle').click();
    await expect(card.locator('.obs-fu-item')).toHaveCount(2);
    // The strip never opens the observation's sheet.
    await expect(page.locator('#m-obs-edit')).toHaveCount(0);

    await card.getByRole('button', { name: '+ Follow Up' }).click();
    const pick = page.locator('#m-obs-edit-picker');
    await expect(pick).toBeVisible();
    await expect(pick.locator('.m-edit-title')).toHaveText('Follow Up');
    await expect(pick.locator('.obs-fu-chip')).toHaveCount(4);
    await pick.getByRole('button', { name: 'Spoke With Student' }).click();
    await pick.locator('textarea').fill('Talked at lunch.');
    await pick.getByRole('button', { name: 'Save' }).click();
    // Back on the observation's sheet, the new follow-up listed.
    await expect(pick).toBeHidden();
    const panel = page.locator('#m-obs-edit .obs-fu-panel');
    await expect(panel.locator('.obs-fu-item')).toHaveCount(3);
    // On a concern, so its words wait for Show.
    await expect(panel).not.toContainText('Talked at lunch.');
    await page.locator('#m-obs-edit [data-pw-toggle]').click();
    await expect(panel).toContainText('Talked at lunch.');
    await page.locator('#m-obs-edit [data-action="m-obs-delete"]').click();
    await expect(page.locator('#m-confirm-title')).toHaveText('Delete this observation and its 3 follow-ups?');
  });
});
