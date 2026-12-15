/**
 * The ring round a tick in the Dashboard's Competencies tile is never cut (Colin, Nov 29: the first tick's
 * ring was cut at the list's left edge). The list scrolls, and a scroller cuts what sticks out of it, so the
 * list reaches 6 px past each end of the bars: a ring (2 px) and a focus outline (2 px out, 2 px wide) fit.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

for (const [width, height] of [
  [1440, 900],
  [1366, 657],
  [2000, 1110],
]) {
  test(
    'at ' + width + ' x ' + height + ' the first and last ticks have 4 px inside the list on their outer side',
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/login.html?demo=1');
      await page.waitForURL(/dashboard/, { timeout: 15000 });
      await appBooted(page);
      const tick = page.locator('.dash-comp-list .dash-comp-tick').first();
      await expect(tick).toBeVisible();
      const room = await page.evaluate(() => {
        const list = document.querySelector('.dash-comp-list');
        const l = list.getBoundingClientRect();
        const inner = { left: l.left + list.clientLeft, right: l.left + list.clientLeft + list.clientWidth };
        const ticks = [...list.querySelectorAll('.dash-comp-tick')].map(t => t.getBoundingClientRect());
        return {
          left: Math.min(...ticks.map(r => r.left)) - inner.left,
          right: inner.right - Math.max(...ticks.map(r => r.right)),
        };
      });
      expect(room.left).toBeGreaterThanOrEqual(4);
      expect(room.right).toBeGreaterThanOrEqual(4);
      // The ring itself, drawn: the first tick under the pointer.
      await tick.hover();
      await expect(tick).toHaveCSS('box-shadow', /0px 0px 0px 2px/);
    },
  );
}
