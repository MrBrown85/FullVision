import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

// A short window (a 1366 × 768 laptop's browser, or 125% display scaling)
// shows more students: rows are 32px, the slanted header stops at 120px and
// the key is tighter. The names, the scores and the Class Average stay in
// step, and nothing in a row is cut. A tall window is unchanged.

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function openGradebook(page, width, height, wide) {
  await page.setViewportSize({ width, height });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard|teacher-mobile/, { timeout: 15000 });
  await appBooted(page);
  if (wide)
    await page.addInitScript(css => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
      });
    }, WIDE);
  await page.goto('/gradebook');
  await page.locator('.gb-grid-colhead').first().waitFor();
}

function measure(page) {
  return page.evaluate(() => {
    const box = el => el.getBoundingClientRect();
    const heads = [...document.querySelectorAll('#gb-rowheads .gb-grid-rowhead:not(.gb-grid-rowhead-stats)')];
    const rows = [...document.querySelectorAll('#gb-data tbody tr.gb-scores-row')];
    const keyTop = box(document.querySelector('.gb-key')).top;
    const limit = Math.min(box(document.querySelector('#gb-rowheads')).bottom, keyTop);
    return {
      head: Math.round(box(document.querySelector('.gb-grid-colhead')).height),
      rowH: Math.round(box(heads[0]).height),
      shown: heads.filter(h => box(h).bottom <= limit + 1).length,
      // Each name sits level with its scores.
      offStep: heads.slice(0, rows.length).filter((h, i) => Math.abs(box(h).top - box(rows[i]).top) > 1).length,
      // Nothing inside a name's row spills out of it (the two-line Overall).
      cut: heads.filter(h => h.scrollHeight > h.clientHeight + 1).length,
    };
  });
}

for (const s of [
  { w: 1366, h: 640, min: 11 },
  { w: 1229, h: 592, min: 8, name: '1536 × 740 at 125%' },
]) {
  for (const wide of [false, true]) {
    test(`${s.name || s.w + ' × ' + s.h}${wide ? ', wide font' : ''}: more students, rows in step`, async ({
      page,
    }) => {
      await openGradebook(page, s.w, s.h, wide);
      const m = await measure(page);
      expect(m.rowH).toBe(32);
      expect(m.head).toBeLessThanOrEqual(122);
      expect(m.shown).toBeGreaterThanOrEqual(s.min);
      expect(m.offStep).toBe(0);
      expect(m.cut).toBe(0);
    });
  }
}

test('a tall window keeps 40px rows and the taller header', async ({ page }) => {
  await openGradebook(page, 1440, 900, false);
  const m = await measure(page);
  expect(m.rowH).toBe(40);
  expect(m.head).toBeGreaterThan(122);
  expect(m.offStep).toBe(0);
});
