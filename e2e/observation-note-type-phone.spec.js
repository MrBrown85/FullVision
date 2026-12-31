import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* The fourth observation type, Note: neutral, yellow, beside Strength, Growth and Concern (docs/DECISIONS.md, "Observations
   (2026-10-18)", item 13), on the phone. Demo Mode, Science 8, light and dark. Set NOTE_SHOTS to a folder to save a
   screenshot of each surface. */

const YELLOW = { light: 'rgb(242, 194, 0)', dark: 'rgb(255, 214, 10)' };
const DARK_TEXT = 'rgb(29, 29, 31)';

async function enterDemo(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
}

async function shot(target, name) {
  if (!process.env.NOTE_SHOTS) return;
  // Let sheets and transitions settle; only screenshot runs wait.
  await new Promise(r => setTimeout(r, 500));
  await target.screenshot({ path: process.env.NOTE_SHOTS + '/' + name + '.png' });
}

/* A solid Note block or tab: yellow with dark text. */
async function expectSolidNote(loc, scheme = 'light') {
  await expect(loc).toHaveCSS('background-color', YELLOW[scheme]);
  await expect(loc).toHaveCSS('color', DARK_TEXT);
}

async function storedObs(page, sid) {
  return page.evaluate(id => JSON.parse(localStorage.getItem('gb-quick-obs-sci8') || '{}')[id] || [], sid);
}

for (const scheme of ['light', 'dark']) {
  test.describe(`Note type, phone, ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('the sheet adds a Note, the card is yellow, and the Note pill filters the feed', async ({ page }) => {
      await enterDemo(page);
      await page.locator('.m-tab-item[data-tab="observe"]').click();
      const avatar = page.locator('.m-obs-face[data-action="m-obs-quick-menu"]').first();
      const sid = await avatar.getAttribute('data-sid');
      await avatar.click();
      await page.getByRole('button', { name: 'Write Your Own…' }).click();
      const sheet = page.locator('#m-obs-edit');
      await expect(sheet.locator('.obs-band-tab')).toHaveText(['Strength', 'Growth', 'Concern', 'Note']);
      await sheet.getByRole('button', { name: 'Note' }).click();
      await expectSolidNote(sheet.locator('.obs-band-tab.on'), scheme);
      await sheet.locator('#m-obs-text').fill('Forgot the permission form again');
      await shot(sheet, `phone-sheet-${scheme}`);
      await sheet.locator('#m-obs-submit').click();
      await expect.poll(async () => (await storedObs(page, sid)).map(o => o.sentiment)).toContain('note');

      const filter = page.locator('.m-obs-track .m-seg-btn[data-filter="sentiment:note"]');
      await expect(filter).toHaveText('Note');
      await filter.click();
      const blocks = page.locator('#m-obs-cards .m-obs-card .m-obs-type');
      await expect(blocks.first()).toHaveText('Note');
      expect(new Set(await blocks.allTextContents())).toEqual(new Set(['Note']));
      await expectSolidNote(blocks.first(), scheme);
      const { id } = (await storedObs(page, sid)).find(o => o.text === 'Forgot the permission form again');
      const card = page.locator(`#m-obs-cards .m-obs-card[data-obid="${id}"]`);
      await expect(card).toContainText('Hidden on screen.');
      await card.getByRole('button', { name: /^Show Note About/ }).click();
      await expect(card).toContainText('Forgot the permission form again');
      await shot(page, `phone-feed-${scheme}`);
    });

    test('the class sweep offers Note and saves it', async ({ page }) => {
      await enterDemo(page);
      await page.locator('.m-tab-item[data-tab="observe"]').click();
      await page.getByRole('button', { name: 'Sweep' }).click();
      await expect(page.locator('#m-screen-obs-sweep')).toBeVisible();
      await page.locator('.m-sweep-tile[data-state=""]').first().click();
      const types = page.locator('.m-sweep-type');
      await expect(types).toHaveText(['Strength', 'Growth', 'Concern', 'Note']);
      await page.locator('.m-sweep-type[data-val="note"]').click();
      await expect(page.locator('.m-sweep-type.m-selected')).toHaveAttribute('data-val', 'note');
      await page.locator('[data-action="m-sweep-write"]').click();
      await page.locator('#m-sweep-text').fill('Away for the lab today');
      await shot(page, `phone-sweep-${scheme}`);
      await page.locator('#m-sweep-save').click();
      await expect(page.locator('#m-toast')).toContainText('Saved for');
    });
  });
}
