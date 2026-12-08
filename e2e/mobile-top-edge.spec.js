/**
 * The edge iOS reads its top colour from (Colin, Dec 7 2026: "still fuzzy up there";
 * docs/decisions/2026-12-07-top-edge-strip.md). iOS 26 blurs a Home Screen web app's top edge unless WebKit finds,
 * at the top centre 4 px down, a fixed or sticky box at least 90% of the width and over 10 px tall. Each screen's
 * top bar is absolute inside its screen, so #m-top-edge is that box on every tab, and a sheet's backdrop lies over it.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });

/** The app drawn and the boot screen gone. The tab bar is in the page's markup and shows while the boot screen still
 * covers it, so it says nothing of the boot; under load (five workers, or CI) the edge was read with the boot screen
 * still on top, on main as well, whatever the quizCard switch. */
async function booted(page) {
  await expect(page.locator('#m-tab-bar')).toBeVisible();
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
}

/** What WebKit would take as the top edge: the first fixed or sticky box up from the top centre, 4 px down. */
function topEdge(page) {
  return page.evaluate(() => {
    let n = document.elementFromPoint(innerWidth / 2, 4);
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        const r = n.getBoundingClientRect();
        return {
          id: n.id,
          wide: r.width >= 0.9 * (innerWidth - 8),
          tall: r.top <= 0 && r.height > 10,
          solid: cs.backgroundColor,
          glass: (cs.backdropFilter || cs.webkitBackdropFilter || 'none') !== 'none',
        };
      }
      n = n.parentElement;
    }
    return null;
  });
}

test('every tab has a fixed, full-width, solid strip at the top for iOS to take its colour from', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await booted(page);
  await expect(page.locator('.m-nav-bar:visible').first()).toBeVisible();
  const surface = await page
    .locator('.m-nav-bar:visible')
    .first()
    .evaluate(b => getComputedStyle(b).backgroundColor);
  for (const tab of ['students', 'observe', 'grade', 'bulletins']) {
    await page.locator(`#m-tab-bar [data-tab="${tab}"]`).click();
    await page.waitForTimeout(400);
    expect(await topEdge(page), tab).toEqual({
      id: 'm-top-edge',
      wide: true,
      tall: true,
      solid: surface,
      glass: false,
    });
  }
});

test('the strip hides none of the top bar: its words and buttons start below it', async ({ page }) => {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await booted(page);
  await expect(page.locator('.m-nav-bar:visible').first()).toBeVisible();
  const { strip, first } = await page.evaluate(() => {
    const strip = document.getElementById('m-top-edge').getBoundingClientRect().bottom;
    const bar = [...document.querySelectorAll('.m-nav-bar')].find(b => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.left === 0 && r.top === 0;
    });
    // The top of each thing the bar paints: a word's line, an icon, or a filled box.
    let first = Infinity;
    for (const e of bar.querySelectorAll('*')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || e.children.length) continue;
      const filled = getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)';
      const text = e.firstChild && e.firstChild.nodeType === 3 && e.textContent.trim();
      if (!filled && !text && e.tagName !== 'svg' && e.tagName !== 'path') continue;
      const cs = getComputedStyle(e);
      let top = cs.backgroundClip === 'border-box' ? r.top : r.top + parseFloat(cs.borderTopWidth);
      if (text && !filled) {
        const range = document.createRange();
        range.selectNodeContents(e);
        top = range.getBoundingClientRect().top;
      }
      first = Math.min(first, top);
    }
    return { strip, first };
  });
  expect(first).toBeGreaterThanOrEqual(strip);
});

test('a sheet lies over the strip, so iOS takes the dimmed colour while it is open', async ({ page }) => {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await booted(page);
  await page.evaluate(() => MComponents.presentSheet('<p>Sheet</p>'));
  await expect(page.locator('#m-sheet-backdrop')).toBeVisible();
  expect((await topEdge(page)).id).toBe('m-sheet-backdrop');
});
