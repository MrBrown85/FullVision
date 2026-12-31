// The four level colours in the rebuilt Gradebook (features/gradebook/), read off the page in Demo Mode, light and dark:
// line C14 of gradebook-parity.md (git tag before-lean).
import { expect, test } from '@playwright/test';
import { findLowContrastText } from './contrast-check.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

/** Complete's tick and Incomplete's cross are signs, which need 3:1, and the owner has not been shown them darker. */
const SIGNS = ['[data-kind="complete"]', '[data-kind="incomplete"]'];

/** Every pair under 4.5:1 in a view that has a level's colour in it, as its words or behind them. */
async function lowPairs(page, view, options) {
  await page.getByRole('tab', { name: view }).click();
  await expect(page.getByRole('gridcell').first()).toBeVisible();
  const levels = await page.evaluate(() =>
    [1, 2, 3, 4]
      .flatMap(level => [`--mark-${level}`, `--mark-${level}-words`])
      .map(name => getComputedStyle(document.documentElement).getPropertyValue(name)),
  );
  const low = await findLowContrastText(page, { textTokens: [], maxPx: Infinity, ...options });
  const pairs = low.map(({ fg, bg, ratio, text }) => ({ fg, bg, ratio, text, isTile: levels.includes(bg) }));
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

    // A row or column lit by the pointer is not in it: C14 is not done until it is.
    test('at rest, every level colour is 4.5:1 or better with what it is drawn on (part of C14)', async ({ page }) => {
      const words = { skip: SIGNS };
      expect([...(await lowPairs(page, 'Competencies', words)), ...(await lowPairs(page, 'Scores', words))]).toEqual(
        [],
      );
      for (const sign of SIGNS) {
        const drawn = await page.locator(sign).allInnerTexts();
        expect(new Set(drawn.map(text => text.trim())), sign).toEqual(
          new Set([sign.includes('"complete') ? '✓' : '✗']),
        );
      }
      expect(await lowPairs(page, 'Scores', { min: 3 })).toEqual([]);
    });
  });
