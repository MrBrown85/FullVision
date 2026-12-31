// Download All My Data in the rebuilt app's account menu (app/AccountMenu.tsx), in Demo Mode, against the file the old
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

// A kept copy of ExcelJS would answer in place of the one held back below.
test.use({ serviceWorkers: 'block', timezoneId: 'America/Vancouver', locale: 'en-CA' });

const LIBRARY = '**/vendor/exceljs.min.js*';
const words = page => page.getByRole('status').filter({ hasText: /Loading class|Building the file|could not be made/ });

async function choose(page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Download All My Data' }).click();
}

test('says what it is doing, and to try again when the file can’t be made (E10)', async ({ page }) => {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem')).toHaveCount(27);
  let go;
  const held = new Promise(resolve => (go = resolve));
  await page.route(LIBRARY, async route => {
    await held;
    await route.abort();
  });
  await choose(page);
  await expect(words(page)).toHaveText('Loading classes…');
  go();
  await expect(words(page)).toHaveText('The file could not be made. Please try again.');
  await expect(words(page)).toHaveCount(0);

  await page.unroute(LIBRARY);
  await Promise.all([page.waitForEvent('download'), choose(page)]);
  await expect(words(page)).toHaveCount(0);
});
