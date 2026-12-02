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
import { readFileSync } from 'fs';

// A timer's length as the source sets it (`var NAME = 80;`), so the bounds below follow the code.
const timer = (file, name) => Number(new RegExp('var ' + name + ' = (\\d+);').exec(readFileSync(file, 'utf8'))[1]);
const NET = {
  scan: timer('shared/motion-safety.js', 'SCAN_MS'),
  margin: timer('shared/motion-safety.js', 'MARGIN'),
  confirm: timer('shared/motion-safety.js', 'CONFIRM'),
  glide: timer('shared/open-glide.js', 'MS'),
  glideMargin: timer('shared/open-glide.js', 'MARGIN'),
};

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

/* A press on the cell, then what is moving, read in the click's own task: just after the grader's watcher has
   started the glide, before a frame can end it. The pointer is moved there for real; the press itself
   (pointerdown, mousedown, mouseup, click) is sent inside the page in one task. Pressed from Playwright, the
   time between the press and the click was a round trip to the test runner, which on a busy GitHub runner
   passed the 1.5 s in which the grader counts a press as the one that opened it (OpenGlide PRESS_MS). Read at
   setTimeout(0), a runner drawing a frame every few hundred ms had already played the glide out (issue #2090). */
async function pressAndRead(page, cell) {
  const box = await cell.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  return page.evaluate(
    ({ x, y }) =>
      new Promise(resolve => {
        const at = document.elementFromPoint(x, y);
        const cellBox = at.getBoundingClientRect();
        const mouse = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
        at.dispatchEvent(new PointerEvent('pointerdown', { ...mouse, pointerType: 'mouse', isPrimary: true }));
        at.dispatchEvent(new MouseEvent('mousedown', mouse));
        at.dispatchEvent(new MouseEvent('mouseup', mouse));
        at.click();
        // After the watcher's own callback, which the click queued first.
        queueMicrotask(() => {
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
          const held = d ? own(d).filter(a => a.effect.getKeyframes().some(k => k.opacity !== undefined)).length : 0;
          const moved = d ? own(d).filter(a => a.effect.getKeyframes().some(k => k.transform !== undefined)).length : 0;
          resolve({ glides, held, moved, cellBox: { w: cellBox.width, h: cellBox.height } });
        });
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

/* A slow laptop: the page is busy for 600 ms just after the grader opens, so no frame is drawn. The glide plays
   when frames resume, start to end. Its safety net used to go by the wall clock: the card showed for one frame
   at the cell and went (issue #2090). */
test('a page busy for 600 ms after the grader opens still plays the whole glide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const cell = await toGradebook(page);
  await page.evaluate(() => {
    window.__frames = [];
    new MutationObserver((list, obs) => {
      if (!document.getElementById('grader-overlay')) return;
      obs.disconnect();
      const start = performance.now();
      while (performance.now() - start < 600) {
        /* busy */
      }
      // Every frame from when the page is free, until the card has been drawn and then is gone.
      const frame = () => {
        const card = !!document.querySelector('.open-glide-card');
        window.__frames.push({ at: performance.now(), card });
        const done = !card && window.__frames.some(f => f.card);
        if (!done && performance.now() - start < 10000) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }).observe(document.body, { childList: true });
  });
  const seen = await pressAndRead(page, cell);
  expect(seen.glides).toHaveLength(1);
  await expect
    .poll(() => page.evaluate(() => window.__frames.some(f => f.card) && !window.__frames.at(-1).card))
    .toBe(true);
  const frames = await page.evaluate(() => window.__frames);
  const first = frames.findIndex(f => f.card);
  const gone = frames.findIndex((f, i) => i > first && !f.card);
  // The card stays on screen for the glide's 220 ms from the first frame that draws it, however few frames a slow
  // machine draws in that time: the old net took it off in the very next frame, about 20 ms later. Counting frames
  // (more than two) failed on a GitHub runner that drew only two in the glide (runs 46738943606, 46739368943).
  expect(frames[gone].at - frames[first].at).toBeGreaterThanOrEqual(200);
  await expect
    .poll(() => page.locator('#grader-overlay .grader-dialog').evaluate(d => getComputedStyle(d).opacity))
    .toBe('1');
});

test("if the page's animation clock cannot advance, the grader still appears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const cell = await toGradebook(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  /* The dialog must be in sight once the nets' own timers have run, measured in the page from the moment it is
     added. A chain of timers of the nets' lengths runs alongside on the same thread, so a busy runner makes it
     late exactly as it makes theirs late: shared/motion-safety.js's scan, the pop-in's length (or the glide's,
     the longer) plus its margin, then its confirming look; OpenGlide's own net (its length, margin and a
     confirming look of the same margin) ends no later. A fixed 500 ms from the click failed on a runner
     drawing the grader slowly (main run 46776628712): the click alone took 0.4 s there, and on the Mac the
     dialog shows 453 ms after it is added. */
  await page.evaluate(NET => {
    window.__shown = null;
    new MutationObserver((list, obs) => {
      const d = document.querySelector('#grader-overlay .grader-dialog');
      if (!d) return;
      obs.disconnect();
      const t0 = performance.now();
      const pop = d.getAnimations().find(a => a.animationName === 'fv-pop-in');
      const popMs = pop ? pop.effect.getComputedTiming().endTime : 0;
      const after = (ms, then) => setTimeout(then, ms);
      after(NET.scan, () =>
        after(Math.max(popMs, NET.glide + NET.glideMargin - NET.margin) + NET.margin, () =>
          after(Math.max(NET.confirm, NET.glideMargin), () => (window.__nets = getComputedStyle(d).opacity)),
        ),
      );
      const look = () => {
        if (getComputedStyle(d).opacity === '1') window.__shown = performance.now() - t0;
        else setTimeout(look, 5);
      };
      look();
    }).observe(document.body, { childList: true });
  }, NET);
  const box = await cell.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => window.__shown !== null && window.__nets !== undefined)).toBe(true);
  const { shown, nets } = await page.evaluate(() => ({ shown: window.__shown, nets: window.__nets }));
  // In sight when the nets' own timers have run, never left hidden.
  expect(nets).toBe('1');
  expect(shown).not.toBeNull();
  await expect(page.locator('.open-glide-card')).toHaveCount(0);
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
