/**
 * The Bulletins notes keep their bottom edge (Colin, Nov 29: "still some clipping at the bottom of the
 * bulletins cards"). A note is tilted up to 1° and casts a shadow 10 px below it; the notes' box cut both
 * at its own bottom. The fitted notes now draw into the tile's 16 px padding: at every window size a tilted
 * note's lowest corner sits at least 10 px above the tile's edge, so its shadow is whole.
 */
import { test, expect } from '@playwright/test';

const SIZES = [
  [2000, 1110],
  [1920, 1080],
  [1728, 1000],
  [1600, 1000],
  [1512, 860],
  [1440, 800],
  [1366, 657],
  [1280, 720],
];

test('every fitted note, tilted, ends at least 10 px above the tile edge, and nothing cuts it', async ({ page }) => {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance').waitFor();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const tile = document.querySelector('.dash-bulletins-tile.is-fit');
            if (!tile) return 'not fitted';
            const rows = tile.querySelector('.dash-bulletins-rows');
            if (getComputedStyle(rows).overflowY !== 'visible') return 'the notes box cuts';
            const notes = [...tile.querySelectorAll('.dash-bulletins-row')].filter(n => n.offsetParent);
            const lowest = Math.max(...notes.map(n => n.getBoundingClientRect().bottom));
            return tile.getBoundingClientRect().bottom - 1 - lowest >= 10 ? 'ok' : 'too low';
          }),
        { message: width + ' x ' + height },
      )
      .toBe('ok');
  }
});
