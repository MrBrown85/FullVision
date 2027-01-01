// A question about grades waits for a press of its own: the Enter that raised it, still down or held, doesn't answer it.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { onAClearDay, openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(onAClearDay);

const WORK = 'Ecosystem Connections Essay';
const question = page => page.getByRole('alertdialog');
const row = page => page.getByRole('row', { name: new RegExp(WORK) });

async function open(page, view) {
  await page.goto(`${NEW_APP}/assignments`);
  await page.getByRole('tab', { name: view }).click();
}

const BOXES = {
  'a Date Assigned in Bulk Edit': {
    typed: '2026-08-01',
    find: async page => {
      await open(page, 'Bulk Edit');
      return row(page).locator('input[type=date]').first();
    },
  },
  'a Factor in Bulk Edit': {
    typed: '3',
    find: async page => {
      await open(page, 'Bulk Edit');
      return row(page).getByLabel('Factor', { exact: true });
    },
  },
  'Assigned in the Calendar': {
    typed: '2026-08-01',
    find: async page => {
      await open(page, 'Calendar');
      await page
        .getByRole('button', { name: new RegExp(`^${WORK}`) })
        .first()
        .click();
      return page.getByRole('textbox', { name: 'Assigned' });
    },
  },
};

for (const [name, { typed, find }] of Object.entries(BOXES))
  test(`Enter in ${name} asks, and a held Enter does not answer`, async ({ page }) => {
    await openDemo(page);
    let box = await find(page);
    const before = await box.inputValue();
    await box.fill(typed);
    await page.keyboard.down('Enter');
    for (let times = 0; times < 3; times += 1) await page.keyboard.down('Enter');
    await expect(question(page)).toBeVisible();
    await page.keyboard.up('Enter');
    await expect(question(page)).toBeVisible();
    // Left unanswered, nothing was changed.
    await page.reload();
    box = await find(page);
    await expect(box).toHaveValue(before);

    await box.fill(typed);
    await page.keyboard.press('Enter');
    await expect(question(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(question(page)).toBeHidden();
    await expect(box).toHaveValue(typed);
  });
