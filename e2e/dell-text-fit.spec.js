/**
 * Text on a 1366 x 640 school Dell (the older Dell audit, Nov 28 2026): words
 * Colin chose are never cut, nothing is under the app's 12 px floor, and a
 * skill's row in Write Comments is two set lines rather than wherever its
 * pieces fall. Each check also runs in the wide stand-in font
 * (docs/testing.md), as on a Linux runner or a Chromebook. Demo Mode,
 * Science 8.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function open(page, wide) {
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  if (wide) await page.addStyleTag({ content: WIDE });
}

// Visible text set below 12 px, as "tag.class 11px".
const tinyText = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter(
        el => el.getClientRects().length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()),
      )
      .filter(el => parseFloat(getComputedStyle(el).fontSize) < 12)
      .map(el => el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' ' + getComputedStyle(el).fontSize),
  );

for (const wide of [false, true]) {
  const font = wide ? ' (wide font)' : '';

  test('Dashboard: every card says "Last observed …" whole, and no text is under 12 px' + font, async ({ page }) => {
    await open(page, wide);
    await page.locator('.dash-card').first().waitFor();
    const cut = await page.$$eval('.dash-obs-when', els =>
      els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent),
    );
    expect(cut).toEqual([]);
    expect(await tinyText(page)).toEqual([]);
  });

  test('Gradebook: no text under 12 px, and Late’s L clears the score' + font, async ({ page }) => {
    await open(page, wide);
    await page.evaluate(r => window.Router.navigate(r), '/gradebook');
    await page.locator('.gb-scores-val .gb-late').first().waitFor({ state: 'attached' });
    expect(await tinyText(page)).toEqual([]);
    const overlaps = await page.$$eval('.gb-scores-val .gb-late', ls =>
      ls
        .map(l => {
          const val = l.parentElement;
          const text = [...val.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
          if (!text) return null;
          const range = document.createRange();
          range.selectNodeContents(text);
          // The digits' ink, not the line box: the top 80% of the text's box.
          const t = range.getBoundingClientRect();
          const ink = { left: t.left, right: t.right, top: t.top, bottom: t.top + t.height * 0.8 };
          const b = l.getBoundingClientRect();
          const hit = b.left < ink.right && b.right > ink.left && b.top < ink.bottom && b.bottom > ink.top;
          return hit ? val.textContent.trim() : null;
        })
        .filter(Boolean),
    );
    expect(overlaps).toEqual([]);
  });

  test(
    'Write Comments: a skill’s row is its name, bar and level, then its chips and button' + font,
    async ({ page }) => {
      await open(page, wide);
      await page.evaluate(r => window.Router.navigate(r), '/reports?tab=questionnaire');
      for (const part of ['Strength', 'Next Step']) {
        await page.locator('.wc-head', { hasText: part }).first().click();
        // Two lines; in the wide stand-in the button may take a third, still at the right.
        const MAX_LINES = wide ? 3 : 2;
        const rows = await page.$$eval(
          '.wc-fact',
          (facts, MAX_LINES) =>
            facts
              .filter(f => f.querySelector(':scope > .wc-bar') && f.getClientRects().length)
              .map(f => {
                const mid = el => {
                  const r = el.getBoundingClientRect();
                  return r.top + r.height / 2;
                };
                const name = f.querySelector('.wc-fact-name');
                const kids = [...f.children].filter(k => k.getBoundingClientRect().width > 0);
                const lines = new Set(kids.map(k => Math.round(mid(k) / 10))).size;
                const right = f.getBoundingClientRect().right;
                const out = kids.some(k => k.getBoundingClientRect().right > right + 1);
                // The sentence's button (or the No Sentence Yet pair) ends at the row's right edge.
                const act = f.querySelector(':scope > .wc-say, :scope > .wc-btn');
                return {
                  name: name.textContent,
                  lines: lines <= MAX_LINES,
                  buttonAtRight: !act || Math.abs(act.getBoundingClientRect().right - right) < 2,
                  levelBesideName: Math.abs(mid(f.querySelector('.wc-val')) - mid(name)) < 8,
                  barWidth: Math.round(f.querySelector(':scope > .wc-bar').getBoundingClientRect().width),
                  out,
                };
              }),
          MAX_LINES,
        );
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows)
          expect(r, r.name).toMatchObject({
            lines: true,
            buttonAtRight: true,
            levelBesideName: true,
            barWidth: 120,
            out: false,
          });
        await page.locator('.wc-head', { hasText: part }).first().click();
      }
    },
  );
}

test('Write Comments at 1728: a skill’s row keeps its one line', async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 1117 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.evaluate(r => window.Router.navigate(r), '/reports?tab=questionnaire');
  await page.locator('.wc-head', { hasText: 'Strength' }).first().click();
  const lines = await page.$$eval('.wc-fact', facts =>
    facts
      .filter(f => f.querySelector(':scope > .wc-bar') && f.getClientRects().length)
      .map(
        f =>
          new Set(
            [...f.children].map(k => {
              const r = k.getBoundingClientRect();
              return Math.round((r.top + r.height / 2) / 12);
            }),
          ).size,
      ),
  );
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.every(n => n === 1)).toBe(true);
});
