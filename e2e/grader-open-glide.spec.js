/**
 * The grader grows out of what was pressed to open it (shared/open-glide.js):
 * from a gradebook cell, it starts at the cell's row and grows to its own size
 * in 220 ms. The dialog itself is drawn in place at once (held out of sight
 * while a plain card grows over it), so a click in that moment lands where it
 * was aimed. With Reduce Motion it just appears. Run at the Mac's speed and with
 * the CPU slowed four times (docs/testing.md, "Timing"). Demo Mode, Science 8,
 * Cell Microscope Lab, at 1440 x 860.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 860 } });

const LAB = 'sci8a1';

async function toGradebook(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  const sid = await page.evaluate(() => sortStudents(getStudents(getActiveCourse()), 'lastName')[0].id);
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  return cell;
}

/* A press on the cell, then, in the same task as the click, what is moving: a slow runner still sees the glide
   start even if it ends between two of its frames. The pointer is moved there for real; the press itself
   (pointerdown, mousedown, mouseup, click) is sent inside the page in one task. Pressed from Playwright, the
   time between the press and the click was a round trip to the test runner, which on a busy GitHub runner
   passed the 1.5 s in which the grader counts a press as the one that opened it (OpenGlide PRESS_MS), so no
   glide started (issue #2090; reproduced on the Mac with a 1.6 s wait there). A teacher's press and click are
   one gesture, handled back to back. */
async function pressAndRead(page, cell) {
  const box = await cell.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  return page.evaluate(
    ({ x, y }) =>
      new Promise(resolve => {
        const at = document.elementFromPoint(x, y);
        const cellBox = at.getBoundingClientRect();
        document.addEventListener(
          'click',
          () =>
            setTimeout(() => {
              const d = document.querySelector('#grader-overlay .grader-dialog');
              // Script animations only: the dialog's own CSS transitions are other things.
              const own = el =>
                el.getAnimations().filter(a => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation));
              const card = document.querySelector('.open-glide-card');
              const glides = card
                ? card.getAnimations().map(a => {
                    const kf = a.effect.getKeyframes();
                    return {
                      duration: a.effect.getTiming().duration,
                      from: kf[0].transform,
                      to: kf[kf.length - 1].transform,
                    };
                  })
                : [];
              // The dialog itself: held out of sight, never moved.
              const held = d
                ? own(d).filter(a => a.effect.getKeyframes().some(k => k.opacity !== undefined)).length
                : 0;
              const moved = d
                ? own(d).filter(a => a.effect.getKeyframes().some(k => k.transform !== undefined)).length
                : 0;
              resolve({ glides, held, moved, cellBox: { w: cellBox.width, h: cellBox.height } });
            }, 0),
          { once: true },
        );
        const mouse = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
        at.dispatchEvent(new PointerEvent('pointerdown', { ...mouse, pointerType: 'mouse', isPrimary: true }));
        at.dispatchEvent(new MouseEvent('mousedown', mouse));
        at.dispatchEvent(new MouseEvent('mouseup', mouse));
        at.click();
      }),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
}

for (const rate of [1, 4]) {
  test(`the grader grows from the cell pressed, and a click during it lands (CPU ${rate}x)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const cell = await toGradebook(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const seen = await pressAndRead(page, cell);

    // A card grows from the cell's own size to the dialog's in 220 ms; the dialog never moves.
    expect(seen.glides).toHaveLength(1);
    expect(seen.glides[0].duration).toBe(220);
    expect(seen.glides[0].to).toBe('none');
    const [sx, sy] = seen.glides[0].from
      .match(/scale\(([\d.]+), ([\d.]+)\)/)
      .slice(1)
      .map(Number);
    expect(sx).toBeLessThan(0.5);
    expect(sy).toBeLessThan(0.5);
    expect(seen.held).toBe(1);
    expect(seen.moved).toBe(0);

    // A click straight away, while the card is still growing, sets what it was aimed at.
    const late = page.locator('#grader-overlay .grader-status [data-status="LATE"]');
    await late.click();
    await expect(late).toHaveAttribute('aria-pressed', 'true');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    // At the end the card is gone and the dialog is simply there.
    await expect(page.locator('.open-glide-card')).toHaveCount(0);
    const dialog = page.locator('#grader-overlay .grader-dialog');
    await expect.poll(() => dialog.evaluate(d => getComputedStyle(d).opacity)).toBe('1');
    expect(await dialog.evaluate(d => getComputedStyle(d).transform)).toBe('none');
  });
}

test("if the page's animation clock cannot advance, the grader still appears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const cell = await toGradebook(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  const box = await cell.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(page.locator('.open-glide-card')).toHaveCount(0, { timeout: 500 });
  await expect.poll(() => dialog.evaluate(d => getComputedStyle(d).opacity), { timeout: 500 }).toBe('1');
  const late = page.locator('#grader-overlay .grader-status [data-status="LATE"]');
  await late.click();
  await expect(late).toHaveAttribute('aria-pressed', 'true');
});

test('with Reduce Motion the grader just appears', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const cell = await toGradebook(page);
  const seen = await pressAndRead(page, cell);
  expect(seen.glides).toEqual([]);
  expect(seen.held).toBe(0);
  await expect(page.locator('.open-glide-card')).toHaveCount(0);
  await expect(page.locator('#grader-overlay .grader-dialog')).toBeVisible();
});
