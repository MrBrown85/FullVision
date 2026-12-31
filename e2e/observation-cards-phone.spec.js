import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* The observation cards, sheet and quick menu on the phone (docs/DECISIONS.md, "Observation cards, 2026-10-19"), in Demo
   Mode. */

async function enterDemo(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
}

test.describe('Observation cards, phone', () => {
  test('cards carry no buttons; tapping one opens its sheet', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const card = page.locator('#m-obs-cards .m-obs-card').first();
    await expect(card).toBeVisible();
    await expect(page.locator('.m-obs-edit-btn, .m-obs-delete-btn')).toHaveCount(0);
    await expect(card.locator('.m-obs-chev')).toBeVisible();
    // The day is the heading over the card; the card says no time.
    await expect(card.locator('.m-obs-time')).toHaveCount(0);
    await expect(page.locator('.m-obs-day').first()).toHaveText(
      /^(Today|Yesterday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|\w{3}, \w{3} \d{1,2}(, \d{4})?)$/,
    );

    await card.locator('.m-obs-chev').click();
    // A private one's words wait for Show in the sheet too.
    const show = page.locator('#m-obs-edit [data-pw-toggle]');
    if (await show.count()) await show.click();
    await expect(page.locator('.m-sheet.m-sheet-visible #m-obs-text')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete Observation' })).toBeVisible();
  });

  test('Delete Observation in the sheet hides the card with Undo', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const card = page.locator('#m-obs-cards .m-obs-card').first();
    const obId = await card.getAttribute('data-obid');
    await card.locator('.m-obs-chev').click();
    await page.getByRole('button', { name: 'Delete Observation' }).click();
    await expect(page.locator('#m-obs-cards .m-obs-card[data-obid="' + obId + '"]')).toHaveCount(0);
    await expect(page.getByText('Observation deleted')).toBeVisible();
  });
});

test.describe('Observation cards, phone swipe', () => {
  test.use({ hasTouch: true });
  test('swiping a card left deletes it with Undo', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const card = page.locator('#m-obs-cards .m-obs-card').first();
    await expect(card).toBeVisible();
    const obId = await card.getAttribute('data-obid');
    await card.evaluate(el => {
      const r = el.getBoundingClientRect();
      const y = r.top + r.height / 2;
      const at = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      const fire = (type, x) =>
        el.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: type === 'touchend' ? [] : [at(x)],
            changedTouches: [at(x)],
          }),
        );
      fire('touchstart', r.right - 20);
      for (let x = r.right - 40; x > r.left - 40; x -= 30) fire('touchmove', x);
      fire('touchend', r.left - 40);
    });
    await expect(page.locator('#m-obs-cards .m-obs-card[data-obid="' + obId + '"]')).toHaveCount(0);
    await expect(page.getByText('Observation deleted')).toBeVisible();
  });
});

test.describe('Observation editor (D3), phone', () => {
  test('Context row opens a picker with None last; tags are chips', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const card = page.locator('#m-obs-cards .m-obs-card').first();
    const obId = await card.getAttribute('data-obid');
    await card.locator('.m-obs-chev').click();
    const sheet = page.locator('#m-obs-edit');
    await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Save' })).toBeVisible();

    await sheet.getByRole('button', { name: 'Concern' }).click();
    await expect(sheet.locator('.obs-band-tab.on')).toHaveText('Concern');

    await sheet.locator('#m-obs-ctx-row').click();
    const rows = sheet.locator('.m-pick-row');
    await expect(rows.locator('span:first-child')).toHaveText([
      'Whole Class',
      'Small Group',
      'Independent',
      'Presentation',
      'Discussion',
      'None',
    ]);
    await rows.filter({ hasText: 'None' }).click();
    await expect(sheet.locator('#m-obs-ctx-row')).toContainText('None');
    await sheet.locator('#m-obs-ctx-row').click();
    await sheet.locator('.m-pick-row', { hasText: 'Discussion' }).click();
    await expect(sheet.locator('#m-obs-ctx-row')).toContainText('Discussion');

    await sheet.getByRole('button', { name: '+ Add Tag' }).click();
    await sheet.locator('.m-pick-row', { hasText: 'Collaboration' }).click();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet.locator('.m-edit-tags .obs-tag-chip', { hasText: 'Collaboration' })).toBeVisible();

    await sheet.getByRole('button', { name: 'Save' }).click();
    const saved = page.locator('#m-obs-cards .m-obs-card[data-obid="' + obId + '"]');
    await expect(saved.locator('.m-obs-type')).toHaveText('Concern');
    await expect(saved.locator('.m-obs-context')).toHaveText('Discussion');
    await expect(saved.locator('.m-obs-tag-chip', { hasText: 'Collaboration' })).toBeVisible();
  });
});

test.describe('Phone quick menu (D4)', () => {
  test('a student avatar opens one-tap starter rows; one tap posts', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    await page.locator('.m-obs-face[data-action="m-obs-quick-menu"]').first().click();
    const rows = page.locator('.m-quick-row:not(.m-quick-own)');
    await expect(rows.first()).toBeVisible();
    await expect(page.locator('.m-quick-title')).not.toBeEmpty();
    await expect(rows.first().locator('.m-obs-type')).toHaveText(/^(Strength|Growth|Concern|Note)$/);
    const box = await rows.first().locator('.m-obs-type').boundingBox();
    expect(Math.round(box.width)).toBe(74);
    // Write Your Own leads the list (Colin, Dec 6 2026).
    await expect(page.locator('.m-quick-row').first()).toHaveText(/Write Your Own…/);
    const text = await rows.first().locator('.m-quick-row-text').textContent();
    await rows.first().click();
    await expect(page.locator('#m-obs-cards .m-obs-card').first()).toContainText(text);
  });

  test('Write Your Own… opens the observation sheet for that student', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const avatar = page.locator('.m-obs-face[data-action="m-obs-quick-menu"]').first();
    const first = (await avatar.textContent()).trim().replace(/^[A-Z]{2}/, '');
    await avatar.click();
    await page.getByRole('button', { name: 'Write Your Own…' }).click();
    const sheet = page.locator('#m-obs-edit');
    await expect(sheet.locator('.m-edit-title')).toContainText(first);
    await expect(sheet.locator('#m-obs-stu-row')).toContainText(first);
    await expect(sheet.locator('.obs-band-tab')).toHaveText(['Strength', 'Growth', 'Concern', 'Note']);
    const addBtn = sheet.locator('#m-obs-submit');
    await expect(addBtn).toBeDisabled();
    await sheet.getByRole('button', { name: 'Strength' }).click();
    await sheet.locator('#m-obs-text').fill('Cleaned up the whole bench');
    await expect(addBtn).toBeEnabled();
    await addBtn.click();
    const card = page.locator('#m-obs-cards .m-obs-card').first();
    await expect(card).toContainText('Cleaned up the whole bench');
    await expect(card.locator('.m-obs-type')).toHaveText('Strength');
  });

  test('the + button opens the same sheet with a student picker', async ({ page }) => {
    await enterDemo(page);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    await page.getByRole('button', { name: 'New observation' }).click();
    const sheet = page.locator('#m-obs-edit');
    await expect(sheet.locator('.m-edit-title')).toHaveText('New Observation');
    await sheet.locator('#m-obs-stu-row').click();
    await sheet.locator('.m-pick-search').fill('noor');
    await sheet.locator('.m-pick-row:visible').first().click();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet.locator('#m-obs-stu-row')).toContainText('Noor');
    await sheet.locator('#m-obs-text').fill('Asked to borrow a calculator');
    await sheet.locator('#m-obs-submit').click();
    await expect(page.locator('#m-obs-cards .m-obs-card').first()).toContainText('Asked to borrow a calculator');
  });
});
