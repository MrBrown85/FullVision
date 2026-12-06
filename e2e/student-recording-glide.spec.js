import { test, expect } from '@playwright/test';

/* Your Recording: a part that changes place glides from where it was to where it lands (s/rec-glide.js;
   docs/design.md, Motion; artboard 15: 220 ms). Demo Mode's group of eight (#demo-card-rec-group, eleven
   parts) with the `recordings` flag on. Each glide is read in the same task as the press that moves the
   part, so a slow runner cannot let it end before it is seen. Everything again at 4x slowed CPU. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function start(page, { slow = false, reduce = false, size = '' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' });
  if (slow && test.info().project.name.startsWith('webkit')) test.skip(true, 'WebKit: no CDP to slow the CPU');
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('/s/#demo-card-rec-group');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  if (size) {
    await page.locator('.sp-view').first().waitFor();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('.sp-set-size[data-size="' + size + '"]').click();
    await page.locator('.sp-set-done').click();
  }
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  await page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(11);
  return errors;
}

const ids = page => page.locator('.sp-rec-row[data-part]').evaluateAll(rows => rows.map(r => r.dataset.part));

/* In the page: run `act`, then, in the same task, read every glide on a part's row (CSS transitions left out),
   with where each row is now. `hold` keeps the main thread busy that many ms after the press. */
function pressAndRead(page, sel, key, hold = 0) {
  return page.evaluate(
    ([sel, key, hold]) => {
      const el = document.querySelector(sel);
      el.focus();
      if (key) el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      else el.click();
      const glides = document
        .getAnimations()
        .filter(
          a => !(a instanceof CSSTransition) && a.effect && a.effect.target && a.effect.target.matches('li[data-part]'),
        )
        .map(a => {
          const frames = a.effect.getKeyframes();
          const t = a.effect.getTiming();
          return {
            id: a.effect.target.dataset.part,
            from: frames[0].transform,
            to: frames[frames.length - 1].transform,
            duration: t.duration,
            easing: t.easing,
            fades: frames.some(f => 'opacity' in f),
          };
        });
      const end = performance.now() + hold;
      while (performance.now() < end) {
        /* the page is busy */
      }
      return glides;
    },
    [sel, key, hold],
  );
}

/** Waits for every glide to end, then each row's transform and order. */
async function settled(page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        a => !a.effect || !a.effect.target || !a.effect.target.matches('li[data-part]') || a.playState === 'finished',
      ),
  );
  return page.locator('.sp-rec-row[data-part]').evaluateAll(rows =>
    rows.map(r => ({
      id: r.dataset.part,
      transform: getComputedStyle(r).transform,
      gliding: r.classList.contains('is-gliding'),
    })),
  );
}

function expectGlides(glides, want) {
  expect(glides.map(g => g.id).sort()).toEqual(Object.keys(want).sort());
  for (const g of glides) {
    expect(g.to).toBe('none');
    expect(g.duration).toBe(220);
    expect(g.easing).toBe('cubic-bezier(0.2, 0.7, 0.2, 1)');
    expect(g.fades).toBe(false);
    const dy = Number(/translateY\((-?[\d.]+)px\)/.exec(g.from)[1]);
    // Down a row or up a row: the sign says where it came from.
    expect(Math.sign(dy)).toBe(want[g.id]);
    expect(Math.abs(dy)).toBeGreaterThan(40);
  }
}

for (const slow of [false, true]) {
  test.describe(slow ? 'at 4x slowed CPU' : 'at full speed', () => {
    test('Move Down from the sheet: the two parts that change place glide, and only those', async ({ page }) => {
      const errors = await start(page, { slow });
      const before = await ids(page);
      await page.getByRole('button', { name: 'Open Mackenzie King' }).click();
      await expect(page.getByRole('button', { name: 'Move Down' })).toBeVisible();
      const glides = await pressAndRead(page, '[data-act="rec-down"]');
      // dp-2 went down a row (it came from above: a negative start); dp-3 went up (from below).
      expectGlides(glides, { 'dp-2': -1, 'dp-3': 1 });
      const after = before.slice();
      after.splice(1, 2, 'dp-3', 'dp-2');
      expect(await ids(page)).toEqual(after);
      const rows = await settled(page);
      expect(rows.every(r => r.transform === 'none' && !r.gliding)).toBe(true);
      // The server's answer draws the screen again: the order holds and nothing glides back.
      await expect.poll(() => ids(page)).toEqual(after);
      expect(errors).toEqual([]);
    });

    test('the arrow key on a handle: the parts glide, the handle keeps the focus, and a second press moves it again', async ({
      page,
    }) => {
      await start(page, { slow });
      const glides = await pressAndRead(page, '[data-handle="dp-1"]', 'ArrowDown');
      expectGlides(glides, { 'dp-1': -1, 'dp-2': 1 });
      await settled(page);
      await expect(page.locator('[data-handle="dp-1"]')).toBeFocused();
      const again = await pressAndRead(page, '[data-handle="dp-1"]', 'ArrowDown');
      expectGlides(again, { 'dp-1': -1, 'dp-3': 1 });
      await settled(page);
      expect((await ids(page)).slice(0, 3)).toEqual(['dp-2', 'dp-3', 'dp-1']);
    });

    test('a drag: the part glides from where it is let go to its place, the rows it passed are already there', async ({
      page,
    }) => {
      await start(page, { slow });
      const handle = page.locator('[data-handle="dp-1"]');
      const box = await handle.boundingBox();
      const h = (await page.locator('li[data-part="dp-1"]').boundingBox()).height;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      // A row is passed once the dragged row's middle reaches its middle: let go 0.3 rows past the slot it lands in.
      const to = y + h * 2.3;
      for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + ((to - y) * i) / 10);
      await expect(page.locator('.sp-rec-row.is-drag')).toHaveCount(1);
      await page.evaluate(() => {
        window.__glides = null;
        new MutationObserver((_, obs) => {
          if (window.__glides) return;
          window.__glides = document
            .getAnimations()
            .filter(a => !(a instanceof CSSTransition) && a.effect?.target?.matches?.('li[data-part]'))
            .map(a => ({ id: a.effect.target.dataset.part, from: a.effect.getKeyframes()[0].transform }));
          obs.disconnect();
        }).observe(document.body, { childList: true, subtree: true });
      });
      const topAt = () => page.locator('li[data-part="dp-1"]').evaluate(r => r.getBoundingClientRect().top);
      const letGo = await topAt();
      await page.mouse.up();
      await expect.poll(() => page.evaluate(() => window.__glides)).not.toBeNull();
      const glides = await page.evaluate(() => window.__glides);
      // Only the dragged part glides; the two it passed stepped aside under the finger and stay put.
      expect(glides.map(g => g.id)).toEqual(['dp-1']);
      const dy = Number(/translateY\((-?[\d.]+)px\)/.exec(glides[0].from)[1]);
      await settled(page);
      // It starts exactly where it was let go (past its place) and glides up the rest of the way.
      expect(dy).toBeGreaterThan(0);
      expect(dy).toBeLessThan(h);
      expect(Math.abs(letGo - (await topAt()) - dy)).toBeLessThan(1);
      expect((await ids(page)).slice(0, 3)).toEqual(['dp-2', 'dp-3', 'dp-1']);
    });

    test('a busy page (the main thread held 600 ms) still ends with the parts in their new places', async ({
      page,
    }) => {
      await start(page, { slow });
      await page.getByRole('button', { name: 'Open Opening' }).click();
      const glides = await pressAndRead(page, '[data-act="rec-down"]', '', 600);
      expectGlides(glides, { 'dp-1': -1, 'dp-2': 1 });
      const rows = await settled(page);
      expect(rows.slice(0, 2).map(r => r.id)).toEqual(['dp-2', 'dp-1']);
      expect(rows.every(r => r.transform === 'none' && !r.gliding)).toBe(true);
      // Each row sits in its slot: one under the other, no gap and no overlap.
      const tops = await page
        .locator('.sp-rec-row[data-part]')
        .evaluateAll(rs => rs.map(r => r.getBoundingClientRect().top));
      for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1] + 20);
    });
  });
}

test('Reduce Motion: the parts take their places at once and fade up, none moving', async ({ page }) => {
  await start(page, { reduce: true });
  await page.getByRole('button', { name: 'Open Opening' }).click();
  const glides = await pressAndRead(page, '[data-act="rec-down"]');
  expect(glides.map(g => g.id).sort()).toEqual(['dp-1', 'dp-2']);
  for (const g of glides) {
    expect(g.from).toBeUndefined();
    expect(g.to).toBeUndefined();
    expect(g.fades).toBe(true);
    expect(g.duration).toBe(150);
  }
  expect((await ids(page)).slice(0, 2)).toEqual(['dp-2', 'dp-1']);
});

test('a gliding part takes no taps until it is in its place', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Open Opening' }).click();
  const taps = await page.evaluate(() => {
    document.querySelector('[data-act="rec-down"]').click();
    return [...document.querySelectorAll('li.is-gliding')].map(r => getComputedStyle(r).pointerEvents);
  });
  expect(taps).toEqual(['none', 'none']);
});

test('at a larger Text Size the glide is in the row’s own pixels: it starts exactly where the row was', async ({
  page,
}) => {
  await start(page, { size: 'larger' });
  const box = r => r.getBoundingClientRect().top - r.parentElement.getBoundingClientRect().top;
  const row = page.locator('li[data-part="dp-1"]');
  // Zoomed: the row is taller on the screen than in its own pixels.
  expect(await row.evaluate(r => r.getBoundingClientRect().height / r.offsetHeight)).toBeGreaterThan(1.2);
  // Within the list, so a scroll to the focused handle changes nothing.
  const was = await row.evaluate(box);
  const glides = await pressAndRead(page, '[data-handle="dp-1"]', 'ArrowDown');
  expectGlides(glides, { 'dp-1': -1, 'dp-2': 1 });
  // Held at its first frame, the row is drawn where it was.
  const seen = await row.evaluate(r => {
    const a = r.getAnimations()[0];
    a.pause();
    a.currentTime = 0;
    return r.getBoundingClientRect().top - r.parentElement.getBoundingClientRect().top;
  });
  expect(Math.abs(seen - was)).toBeLessThan(1);
});
