/**
 * The Bulletins tile on a short screen (Demo Mode, Dashboard). A tile 580 px wide is notes at any height (Colin, Nov 26:
 * "always notes"); on a 1366 x 640 or 1536 x 740 laptop it is about 160 px tall and the notes are compact. Every note sits
 * inside the tile, none overlaps another, and each note's words and Seen by are apart. Under 580 px the rows stay, and are
 * held to the same rules.
 */
import { test, expect } from '@playwright/test';

const SIZES = [
  { name: '1366 x 640', width: 1366, height: 640, dpr: 1, notes: true },
  { name: '1536 x 740 at 1.25', width: 1536, height: 740, dpr: 1.25, notes: true },
  { name: '1728 x 960', width: 1728, height: 960, dpr: 1, notes: true },
  // The tile is about 547 px across here, under the 580 px notes need.
  // A tile 580 to 650 px across: two notes and the blank one.
  { name: '1000 x 700 (narrow notes)', width: 1000, height: 700, dpr: 1, notes: true },
  // iPad landscape: the tile is 149 to 172 px tall and about 640 px wide; every control keeps 44 px.
  { name: 'iPad 1180 x 750', width: 1180, height: 750, dpr: 2, notes: true, tablet: true },
  { name: 'iPad 1180 x 820', width: 1180, height: 820, dpr: 2, notes: true, tablet: true },
  { name: 'iPad 1194 x 834', width: 1194, height: 834, dpr: 2, notes: true, tablet: true },
  { name: '1100 x 640 (rows)', width: 1100, height: 640, dpr: 1, notes: false },
];

const WIDE_FONT =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

for (const wide of [false, true]) {
  for (const s of SIZES) {
    test(`${s.name}${wide ? ' in a wide font' : ''}: the tile is ${s.notes ? 'notes' : 'rows'} and nothing is cut or overlaps`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        viewport: { width: s.width, height: s.height },
        deviceScaleFactor: s.dpr,
      });
      const page = await ctx.newPage();
      await page.goto('/login.html?demo=1');
      await page.waitForURL(/dashboard/, { timeout: 15000 });
      await page.locator('.dash-glance').waitFor();
      if (s.tablet) {
        await page.evaluate(() => {
          document.documentElement.classList.add('fv-tablet');
          PageDashboard.render();
        });
        await page.locator('.dash-glance').waitFor();
      }
      if (wide) await page.addStyleTag({ content: WIDE_FONT });
      const tile = page.locator('.dash-bulletins-tile');
      await expect(tile).toBeVisible();
      await expect(tile).toHaveClass(s.notes ? /is-notes/ : /^(?!.*is-notes)/);
      await expect(page.locator('.dash-bulletins-row:visible').first()).toBeVisible();

      const r = await page.evaluate(() => {
        const box = el => {
          const b = el.getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, left: b.left, right: b.right };
        };
        const apart = (a, b) =>
          a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
        const t = document.querySelector('.dash-bulletins-tile');
        const tb = box(t);
        const rows = [...document.querySelectorAll('.dash-bulletins-row')].filter(e => e.getClientRects().length);
        const blank = document.querySelector('.dash-bulletins-blank-btn');
        const out = {
          blankCut: blank
            ? blank.scrollHeight - blank.clientHeight > 1 || blank.scrollWidth - blank.clientWidth > 1
            : false,
          tiny: [],
          count: rows.length,
          outside: [],
          overlap: [],
          wordsSeen: [],
          pin: [],
          clamp: [],
        };
        rows.forEach((row, i) => {
          const b = box(row);
          if (b.top < tb.top - 0.5 || b.bottom > tb.bottom + 0.5 || b.left < tb.left - 0.5 || b.right > tb.right + 0.5)
            out.outside.push(i);
          rows.slice(i + 1).forEach((o, j) => {
            if (!apart(b, box(o))) out.overlap.push([i, i + 1 + j]);
          });
          const w = row.querySelector('.dash-bulletins-words');
          const se = row.querySelector('.dash-bulletins-seen');
          // A note is turned a degree or so, which fattens its rectangle: compare the layout boxes (offset*), which it does not move.
          // Seen by and the words have padding above and below that a negative margin takes back (a bigger target, nothing moves): compare their text lines.
          if (w && se) {
            const pad = parseFloat(getComputedStyle(se).paddingTop) || 0;
            const wpad = parseFloat(getComputedStyle(w).paddingTop) || 0;
            const side =
              w.offsetLeft + w.offsetWidth <= se.offsetLeft + 0.5 ||
              se.offsetLeft + se.offsetWidth <= w.offsetLeft + 0.5;
            const stack =
              w.offsetTop + w.offsetHeight - wpad <= se.offsetTop + pad + 0.5 ||
              se.offsetTop + se.offsetHeight - pad <= w.offsetTop + wpad + 0.5;
            if (!side && !stack) out.wordsSeen.push(i);
          }
          // Seen by answers a press 44 px tall on an iPad, 24 px elsewhere, hit area included.
          if (se && getComputedStyle(se).pointerEvents !== 'none') {
            const need = document.documentElement.classList.contains('fv-tablet') ? 44 : 24;
            if (se.getBoundingClientRect().height < need - 1) out.tiny.push(i);
          }
          // The pin is the row's ::before, 4 px above its top edge: it must still be inside the tile.
          if (t.classList.contains('is-notes')) out.pin.push(b.top - 4 >= tb.top);
          // Words are clamped with an ellipsis, so they never run past the row.
          if (w && w.offsetTop + w.offsetHeight > row.offsetTop + row.offsetHeight + 0.5) out.clamp.push(i);
        });
        return out;
      });
      expect(r.count).toBeGreaterThan(0);
      expect(r.outside).toEqual([]);
      expect(r.overlap).toEqual([]);
      expect(r.wordsSeen).toEqual([]);
      expect(r.clamp).toEqual([]);
      expect(r.tiny).toEqual([]);
      expect(r.blankCut).toBe(false);
      expect(r.pin.every(Boolean)).toBe(true);
      await ctx.close();
    });
  }
}
