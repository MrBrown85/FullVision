/**
 * The desktop app on an iPad: the phone app's top-edge fix, and the tabs in the middle of the bar
 * (Colin, Dec 11 2026: the same 'frosting' at the top, and "it defaults to the left and i don't like that";
 * teacher/tablet.css, docs/decisions/2026-12-11-ipad-top-edge.md).
 *
 * iOS 26 frosts a Home Screen web app's top edge unless WebKit finds, at the top centre 4 px down, a fixed or
 * sticky box at least 90% of the width and over 10 px tall. #fv-top-edge is that box from the first frame;
 * #app-dock lies over it once drawn, in the same colour. A computer never gets either change.
 */
import { test, expect } from '@playwright/test';

// iPadOS asks for desktop sites with a Mac's user agent; the touch points tell it from a Mac (shared/device.js).
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function asIpad(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, userAgent: IPAD_UA });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  return context;
}

async function enterDemo(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.locator('#app-dock .tb-seg')).toBeVisible();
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

/** The strip, the dock's colour and the page's background colour and picture. */
function edges(page) {
  return page.evaluate(() => {
    const strip = document.getElementById('fv-top-edge');
    const s = getComputedStyle(strip);
    const r = strip.getBoundingClientRect();
    const body = getComputedStyle(document.body);
    return {
      strip: {
        display: s.display,
        position: s.position,
        top: r.top,
        width: r.width,
        height: r.height,
        colour: s.backgroundColor,
      },
      dock: getComputedStyle(document.getElementById('app-dock')).backgroundColor,
      bodyColour: body.backgroundColor,
      bodyPicture: body.backgroundImage,
      width: innerWidth,
    };
  });
}

// An iPad mini and Air upright (the tabs sit between the ends below 880), an iPad Pro upright, and one on its side.
for (const [w, h] of [
  [744, 1133],
  [820, 1180],
  [1024, 1366],
  [1180, 820],
]) {
  test(`iPad ${w} wide: a solid strip across the top from the first frame, the dock over it`, async ({ browser }) => {
    const context = await asIpad(browser, w, h);
    const page = await context.newPage();
    // In the page as sent, before any script draws the dock.
    const sent = await (await page.request.get('/teacher/app.html')).text();
    expect(sent).toContain('id="fv-top-edge"');

    await enterDemo(page);
    const e = await edges(page);
    expect(e.strip).toEqual({ display: 'block', position: 'fixed', top: 0, width: w, height: 11, colour: e.dock });
    // The colour iOS paints from alone is the dock's white; the page still shows its grey.
    expect(e.bodyColour).toBe(e.dock);
    expect(e.bodyPicture).toContain('gradient');
    expect(await topEdge(page)).toEqual({ id: 'app-dock', wide: true, tall: true, solid: e.dock, glass: false });

    // With the dock gone (before it is drawn), the strip is what WebKit finds.
    await page.evaluate(() => (document.getElementById('app-dock').style.display = 'none'));
    expect(await topEdge(page)).toEqual({ id: 'fv-top-edge', wide: true, tall: true, solid: e.dock, glass: false });
    await context.close();
  });

  test(`iPad ${w} wide: the tabs sit in the middle of the bar`, async ({ browser }) => {
    const context = await asIpad(browser, w, h);
    const page = await context.newPage();
    await enterDemo(page);
    for (const path of ['/dashboard', '/gradebook']) {
      await page.goto(path);
      await expect(page.locator('#app-dock .tb-seg')).toBeVisible();
      const off = await page.evaluate(() => {
        const r = document.querySelector('#app-dock .tb-seg').getBoundingClientRect();
        return Math.abs((r.left + r.right) / 2 - innerWidth / 2);
      });
      expect(off, path).toBeLessThanOrEqual(2);
    }
    await context.close();
  });
}

test('iPad: the offline banner holds the top, so the strip steps aside', async ({ browser }) => {
  const context = await asIpad(browser, 820, 1180);
  const page = await context.newPage();
  await enterDemo(page);
  await page.evaluate(() => document.body.classList.add('offline-active'));
  expect((await edges(page)).strip.display).toBe('none');
  await context.close();
});

test('a computer is unchanged: no strip, the page background still grey', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1000 } });
  const page = await context.newPage();
  await enterDemo(page);
  const e = await edges(page);
  expect(e.strip.display).toBe('none');
  expect(e.bodyPicture).toBe('none');
  expect(e.bodyColour).not.toBe(e.dock);
  await context.close();
});
