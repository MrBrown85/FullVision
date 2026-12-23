// The four level colours in the rebuilt Gradebook (features/gradebook/), read off the page in Demo Mode, light and dark:
// line C14 of docs/plans/gradebook-parity.md.
import { expect, test } from '@playwright/test';
import { findLowContrastText } from './contrast-check.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

/** Every pair under 4.5:1 in a view that has a level's colour in it, as its words or behind them. */
async function lowPairs(page, view) {
  await page.getByRole('tab', { name: view }).click();
  await expect(page.getByRole('gridcell').first()).toBeVisible();
  const levels = await page.evaluate(() =>
    [1, 2, 3, 4]
      .flatMap(level => [`--mark-${level}`, `--mark-${level}-words`])
      .map(name => getComputedStyle(document.documentElement).getPropertyValue(name)),
  );
  const low = await findLowContrastText(page, { textTokens: [], maxPx: Infinity });
  const pairs = low.map(({ fg, bg, ratio }) => ({ fg, bg, ratio, isTile: levels.includes(bg) }));
  return pairs.filter(({ fg, isTile }) => isTile || levels.includes(fg));
}

for (const colorScheme of ['light', 'dark'])
  test.describe(`in ${colorScheme}`, () => {
    test.use({ colorScheme, viewport: { width: 2400, height: 1000 } });
    test.beforeEach(async ({ page }) => {
      await openDemo(page);
      await page.goto(NEW_APP + '/gradebook');
    });

    test('a number on each level’s tile is 4.5:1 or better', async ({ page }) => {
      const low = await lowPairs(page, 'Competencies');
      for (const level of [1, 2, 3, 4])
        await expect(page.locator(`[role=gridcell] [data-level="${level}"]`).first()).toHaveText(/\d/);
      expect(low.filter(({ isTile }) => isTile)).toEqual([]);
    });

    // The level words and numbers on a pale tint, or on the grey page, are not there yet, and the colours are the
    // owner's to change. Once they are, this test fails until test.fail comes off, and C14 can be ticked.
    test.fail('every level colour is 4.5:1 or better with what it is drawn on (C14)', async ({ page }) => {
      expect([...(await lowPairs(page, 'Scores')), ...(await lowPairs(page, 'Competencies'))]).toEqual([]);
    });
  });
