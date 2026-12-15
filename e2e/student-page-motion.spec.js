import { test, expect } from '@playwright/test';

/* The student page's motion (s/motion.js, s/motion-swipe.js, s/motion.css;
   docs/decisions/2026-12-04-student-page-motion.md), in Demo Mode with Send
   Work on. A tab slides the page, a segment slides the list, a screen opened
   from a card slides in and Back slides it out, a sheet rises; a sideways swipe
   on a phone moves between tabs. The new screen is the real one from the first
   frame; the screen leaving is a copy no test and no tap can reach. Nothing
   moves with Reduce Motion, and a stalled animation clock never leaves a copy
   on screen. FV_SLOW=6 runs it with the CPU slowed six times. */

const PHONE = { width: 390, height: 844 };
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SLOW = Number(process.env.FV_SLOW) || 0;

async function slow(page) {
  if (!SLOW || test.info().project.use.browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
}

async function demo(page, opts = {}) {
  await slow(page);
  await page.goto('/s/#demo-card-send');
  if (opts.wide) await page.addStyleTag({ content: WIDE });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await tab(page, 'assignments');
  await expect(page.locator('.sp-deck .sp-piece').first()).toBeVisible();
  await settled(page);
}

const tab = (page, id) =>
  page
    .locator('.sp-tab[data-tab="' + id + '"]')
    .locator('visible=true')
    .first()
    .click();
const lit = page =>
  page.locator('.sp-tab[aria-current="page"]').locator('visible=true').first().getAttribute('data-tab');
// No move playing: the copy is gone and nothing on the page is animating.
async function settled(page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const host = document.querySelector('.sp-motion-host');
        const showing = host && getComputedStyle(host).display !== 'none';
        const moving = document.getAnimations().some(a => a.playState === 'running');
        return showing || moving;
      }),
    )
    .toBe(false);
}
// The parts of the page moving now, by what they are, and 'ghost' while the copy of the screen leaving shows.
const moving = page =>
  page.evaluate(() => {
    const parts = document
      .getAnimations()
      .filter(a => a.playState === 'running' && a.effect && a.effect.target)
      .map(a => a.effect.target)
      .filter(t => t.closest('#app'))
      .map(t => t.tagName.toLowerCase() + '.' + [...t.classList].join('.'));
    const host = document.querySelector('.sp-motion-host');
    return host && getComputedStyle(host).display !== 'none' ? parts.concat('ghost') : parts;
  });
const hostZ = page =>
  page.evaluate(() => {
    const host = document.querySelector('.sp-motion-host');
    return host ? getComputedStyle(host).display + ' ' + getComputedStyle(host).zIndex : 'none';
  });

test.describe('the student page moves (phone)', () => {
  test.use({ viewport: PHONE });

  test('a tab slides the page; the new page is the real one at once, and the copy leaving is out of reach', async ({
    page,
  }) => {
    await demo(page);
    await tab(page, 'learning');
    // Changed at once: the bar's colour, the page under it.
    expect(await lit(page)).toBe('learning');
    await expect(page.locator('.sp-ml-work')).toBeVisible();
    // The copy of Assignments is in no locator's reach while it slides away.
    await expect(page.locator('.sp-deck')).toHaveCount(0);
    // The lit pill in the bar along the bottom glides with it (docs/decisions/2026-12-05-tab-bar-glide.md).
    expect(await moving(page)).toEqual(expect.arrayContaining(['main.sp-page', 'span.seg-glide']));
    await expect(page.locator('.sp-tabs-bottom .seg-glide')).toHaveCount(1);
    await settled(page);
    expect(await page.locator('.sp-view > main').evaluate(el => el.style.transform)).toBe('');
    // A row on the new page takes a tap.
    await page.locator('[data-act="feedback"]').locator('visible=true').first().click();
    await expect(page.locator('#sp-fb-title')).toBeVisible();
  });

  test('To Do and Coming Up: the list slides and the lit segment glides', async ({ page }) => {
    await demo(page);
    await page.locator('[data-act="segment"][data-segment="upcoming"]').click();
    await expect(page.locator('[data-act="segment"][data-segment="upcoming"]')).toHaveAttribute('aria-pressed', 'true');
    const parts = await moving(page);
    expect(parts).toContain('ghost');
    expect(parts.some(p => /sp-split|sp-deck/.test(p))).toBe(true);
    expect(parts).not.toContain('main.sp-page');
    await expect(page.locator('.sp-segments .seg-glide')).toHaveCount(1);
    await settled(page);
    await expect(page.locator('.sp-segments .seg-glide')).toHaveCount(0);
  });

  test('a screen opened from a card slides in over the page, and Back slides it out', async ({ page }) => {
    await demo(page);
    await page.locator('[data-act="segment"][data-segment="upcoming"]').click();
    await settled(page);
    await page.locator('.sp-piece', { hasText: 'Science Fair Proposal' }).locator('[data-act="send-open"]').click();
    await expect(page.locator('.sp-send-head')).toBeVisible();
    expect(await moving(page)).toEqual(expect.arrayContaining(['ghost']));
    await settled(page);
    // Back: the screen leaving is a copy over the page, which is already drawn and working.
    await page.locator('[data-act="send-back"]').click();
    await expect(page.locator('.sp-deck')).toBeVisible();
    expect(await hostZ(page)).toBe('block 50');
    await settled(page);
    await expect(page.locator('.sp-send-head')).toHaveCount(0);
  });

  test('a sheet rises from the bottom and its scrim fades in', async ({ page }) => {
    await demo(page);
    await page.locator('.sp-gear').click();
    await page.locator('.sp-set [data-act="logout-ask"]').click();
    await expect(page.locator('.sp-logout')).toBeVisible();
    const parts = await moving(page);
    expect(parts).toEqual(expect.arrayContaining(['div.sp-sheet.sp-logout', 'button.sp-sheet-back.sp-set-back']));
    await settled(page);
    // Sign Out? ignores presses for its first 400 ms (s/app.js, LOGOUT_SETTLE_MS).
    await page.waitForTimeout(450);
    await page.locator('.sp-logout [data-act="logout-cancel"]').click();
    await expect(page.locator('.sp-logout')).toHaveCount(0);
  });

  // A pressed element's scale and transform, with :active forced through the DevTools protocol (Chromium only).
  async function pressed(page, sel) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: false });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] });
    await page.waitForTimeout(300);
    const s = await page.locator(sel).evaluate(el => {
      const c = getComputedStyle(el);
      // How much the transform grows it: 1 for none or the identity.
      return { scale: c.scale, grow: new DOMMatrix(c.transform === 'none' ? '' : c.transform).a };
    });
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    return s;
  }
  const TAB = '.sp-tabs-bottom .sp-tab[data-tab="learning"]';

  test('every button dips when pressed, the tabs along the bottom too', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Forcing :active is Chromium’s');
    await demo(page);
    expect((await pressed(page, '.sp-gear')).scale).toBe('0.97');
    expect((await pressed(page, '[data-act="segment"][data-segment="upcoming"]')).scale).toBe('0.97');
    // A tab along the bottom dips and grows its pill, as iOS 26's tab bar does.
    expect(await pressed(page, TAB)).toEqual({ scale: '0.97', grow: 1.08 });
  });

  test('with Reduce Motion a pressed button keeps its size, the tabs along the bottom too', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Forcing :active is Chromium’s');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await demo(page);
    expect((await pressed(page, '.sp-gear')).scale).toBe('none');
    expect(await pressed(page, TAB)).toEqual({ scale: 'none', grow: 1 });
  });

  /* Reduce Motion fades instead of switching motion off (docs/design.md "Motion"): the screen leaving fades out and
     the one coming fades in; no animation on the page moves, scales or turns anything. */
  const kinds = page =>
    page.evaluate(() => {
      const out = new Set();
      for (const a of document.getAnimations()) {
        if (a.playState !== 'running' || !a.effect || !a.effect.target) continue;
        for (const kf of a.effect.getKeyframes())
          for (const k of Object.keys(kf))
            if (['opacity', 'transform', 'translate', 'scale', 'rotate', 'clipPath'].includes(k)) out.add(k);
      }
      return [...out];
    });
  test('with Reduce Motion the screens fade and nothing moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await demo(page);
    await tab(page, 'learning');
    await expect(page.locator('.sp-ml-work')).toBeVisible();
    let seen = await kinds(page);
    expect(seen).toContain('opacity');
    expect(seen).not.toEqual(expect.arrayContaining(['transform']));
    await settled(page);
    await page.locator('[data-act="feedback"]').locator('visible=true').first().click();
    await expect(page.locator('#sp-fb-title')).toBeVisible();
    seen = await kinds(page);
    expect(seen).toContain('opacity');
    for (const k of ['transform', 'translate', 'scale', 'rotate', 'clipPath']) expect(seen).not.toContain(k);
    await settled(page);
    expect(await hostZ(page)).toMatch(/^none/);
  });

  test('a stalled animation clock never leaves the copy on screen', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Stopping the clock is Chromium’s');
    await demo(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await tab(page, 'learning');
    await expect(page.locator('.sp-ml-work')).toBeVisible();
    // shared/motion-safety.js finishes the moves; the copy goes and the page is where it belongs.
    await settled(page);
    const off = await page
      .locator('.sp-view > main')
      .evaluate(el => el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left - el.offsetLeft);
    expect(Math.round(off)).toBe(0);
    expect(await page.evaluate(() => MotionSafety.finished)).toBeGreaterThan(0);
  });
});

/* Text Size zooms the page, and the glide measured the screen's pixels and drew in the page's: at Large the pill
   slid 15 percent too far and too wide, past a 320 px phone's edge, then jumped back (issue 2587). Its first and
   last frames (the curve never overshoots) are on the screen, and the last is where the lit segment is. */
test.describe('the lit segment glides onto Coming Up at each Text Size', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  for (const size of ['normal', 'large', 'larger']) {
    test(size + ' on a 320 px phone', async ({ page }) => {
      await demo(page);
      if (size !== 'normal') {
        await page.locator('.sp-gear').click();
        await page.locator('.sp-set-size[data-size="' + size + '"]').click();
        await page.locator('.sp-set-done').click();
        await expect(page.locator('.sp-view.sp-text-' + size)).toBeVisible();
        await settled(page);
      }
      await page.locator('[data-act="segment"][data-segment="upcoming"]').locator('visible=true').first().click();
      await expect(page.locator('.sp-segments .seg-glide')).toHaveCount(1);
      const at = await page.evaluate(() => {
        const g = document.querySelector('.sp-segments .seg-glide');
        const a = g.getAnimations()[0];
        a.pause();
        const frame = t => {
          a.currentTime = t;
          const r = g.getBoundingClientRect();
          return [r.left, r.right];
        };
        const out = { first: frame(0), last: frame(a.effect.getTiming().duration - 1) };
        const on = g.parentElement.querySelector('[data-segment="upcoming"]').getBoundingClientRect();
        out.lit = [on.left, on.right];
        a.play();
        return out;
      });
      for (const edge of [...at.first, ...at.last]) {
        expect(edge).toBeGreaterThanOrEqual(-1);
        expect(edge).toBeLessThanOrEqual(321);
      }
      expect(Math.abs(at.last[0] - at.lit[0])).toBeLessThanOrEqual(1.5);
      expect(Math.abs(at.last[1] - at.lit[1])).toBeLessThanOrEqual(1.5);
      await settled(page);
    });
  }
});

/* A swipe is a finger's: Chromium's touch events through CDP. */
test.describe('a sideways swipe moves between tabs (phone)', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'Touch through CDP is Chromium’s');

  async function finger(page) {
    const cdp = await page.context().newCDPSession(page);
    const at = (type, x, y) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    return async (x, y, path, ms = 16) => {
      await at('touchStart', x, y);
      for (const [dx, dy] of path) {
        await at('touchMove', x + dx, y + dy);
        await page.waitForTimeout(ms);
      }
      await at('touchEnd');
      await settled(page);
    };
  }
  const steps = (to, n, dy = 0) => Array.from({ length: n }, (_, i) => [Math.round((to * (i + 1)) / n), dy]);
  // The card's title: not the handout's pages, which scroll sideways themselves.
  const TITLE = '.sp-piece-missing h2, .sp-piece-missing .sp-piece-title';

  test('past a fifth of the width, the page goes on to the next tab; short of it, it slides back', async ({ page }) => {
    await demo(page);
    const swipe = await finger(page);
    const t = await page.locator(TITLE).first().boundingBox();
    const y = t.y + t.height / 2;
    // Slow and short: back where it was.
    await swipe(300, y, steps(-60, 12), 40);
    expect(await lit(page)).toBe('assignments');
    expect(await page.locator('.sp-view > main').evaluate(el => el.style.transform)).toBe('');
    // Past the line: My Learning.
    await swipe(300, y, steps(-160, 10));
    expect(await lit(page)).toBe('learning');
    await expect(page.locator('.sp-ml-work')).toBeVisible();
    // And back to Assignments, the other way.
    await swipe(80, 300, steps(160, 10));
    expect(await lit(page)).toBe('assignments');
  });

  test('the page beside follows the finger, one to one', async ({ page }) => {
    await demo(page);
    const cdp = await page.context().newCDPSession(page);
    const t = await page.locator(TITLE).first().boundingBox();
    const y = t.y + t.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y }] });
    for (const dx of [-4, -12, -40, -100]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 + dx, y }] });
    }
    await expect(page.locator('.sp-view > main')).toHaveAttribute('style', /translateX\(-100px\)/);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.sp-motion-host')).display)).toBe(
      'block',
    );
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settled(page);
  });

  test('up and down scrolls; the handout’s pages swipe themselves; the first tab goes no further', async ({ page }) => {
    await demo(page);
    const swipe = await finger(page);
    await swipe(
      200,
      600,
      steps(-300, 10, 0).map(([dx]) => [Math.round(dx / 20), dx]),
    );
    expect(await lit(page)).toBe('assignments');
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
    await page.evaluate(() => scrollTo(0, 0));
    const track = page.locator('.sp-car-track').first();
    const r = await track.boundingBox();
    await swipe(r.x + r.width - 40, r.y + r.height / 2, steps(-200, 10));
    expect(await lit(page)).toBe('assignments');
    expect(await track.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await tab(page, 'bulletins');
    await settled(page);
    await swipe(60, 400, steps(200, 10));
    expect(await lit(page)).toBe('bulletins');
  });
});

/* The same swipe in any engine (WebKit too), as the pointer events a finger sends. */
test.describe('a swipe, as pointer events', () => {
  test.use({ viewport: PHONE });

  test('past the line it goes on to the next tab; short of it, it stays', async ({ page }) => {
    await demo(page);
    const send = (dxs, gap) =>
      page.evaluate(
        async ({ dxs, gap }) => {
          const el = document.querySelector('.sp-piece-missing .sp-piece-title');
          const r = el.getBoundingClientRect();
          const x = r.left + r.width - 30;
          const y = r.top + r.height / 2;
          const ev = (type, dx) =>
            el.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                pointerId: 7,
                pointerType: 'touch',
                isPrimary: true,
                clientX: x + dx,
                clientY: y,
              }),
            );
          ev('pointerdown', 0);
          for (const dx of dxs) {
            await new Promise(res => setTimeout(res, gap));
            ev('pointermove', dx);
          }
          ev('pointerup', dxs[dxs.length - 1]);
        },
        { dxs, gap },
      );
    await send([-4, -12, -24, -36, -48, -60], 60);
    await settled(page);
    expect(await lit(page)).toBe('assignments');
    await send([-10, -30, -60, -100, -140, -180], 16);
    await settled(page);
    expect(await lit(page)).toBe('learning');
    await expect(page.locator('.sp-ml-work')).toBeVisible();
  });

  /* The lift after a swipe eats the click under the finger for 400 ms. A swipe that falls short and one past the line
     inside that time: the second still goes on (it once ate the second swipe's own tab press, and the page stayed). */
  test('a short swipe then a long one straight after: the long one still goes on', async ({ page }) => {
    await demo(page);
    const send = (runs, gap) =>
      page.evaluate(
        async ({ runs, gap }) => {
          const el = document.querySelector('.sp-piece-missing .sp-piece-title');
          const r = el.getBoundingClientRect();
          const x = r.left + r.width - 30;
          const y = r.top + r.height / 2;
          const ev = (type, dx) =>
            el.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                pointerId: 7,
                pointerType: 'touch',
                isPrimary: true,
                clientX: x + dx,
                clientY: y,
              }),
            );
          for (const dxs of runs) {
            ev('pointerdown', 0);
            for (const dx of dxs) {
              await new Promise(res => setTimeout(res, gap));
              ev('pointermove', dx);
            }
            ev('pointerup', dxs[dxs.length - 1]);
          }
        },
        { runs, gap },
      );
    await send(
      [
        [-4, -12, -24],
        [-10, -30, -60, -100, -140, -180],
      ],
      30,
    );
    await settled(page);
    expect(await lit(page)).toBe('learning');
  });
});

test.describe('on a Chromebook', () => {
  test.use({ viewport: { width: 1366, height: 657 } });

  for (const wide of [false, true]) {
    test('the lit tab glides and the page slides' + (wide ? ', in a wide font' : ''), async ({ page }) => {
      await demo(page, { wide });
      await tab(page, 'learning');
      await expect(page.locator('.sp-tabs-top .seg-glide')).toHaveCount(1);
      expect(await moving(page)).toEqual(expect.arrayContaining(['main.sp-page', 'span.seg-glide', 'ghost']));
      await settled(page);
      // The page lands where it is drawn: no part of it left beside the window.
      const off = await page
        .locator('.sp-view > main')
        .evaluate(
          el => el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left - el.offsetLeft,
        );
      expect(Math.round(off)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
});
