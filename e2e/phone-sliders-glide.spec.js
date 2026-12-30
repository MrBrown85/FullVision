/**
 * The phone's sliders glide from the choice left to the choice taken, even one drawn again on the tap
 * (docs/decisions/2026-12-02-page-follows-panels.md).
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

/* Every frame from a click on `go`: the glide's place, and the lit button's
   name and pill colour in `track`. It watches until the glide has run and
   gone, and a few frames after, not for a fixed time: on GitHub's runner a
   page drawn again on the click held the glide up past the 700 ms this once
   watched, so no frame after it was seen (Nov 26, 2026, as the top tabs'
   test above). `ms` ends a glide that never comes. */
async function glideFrames(page, track, go, ms = 10000) {
  const frames = page.evaluate(
    ([track, ms]) =>
      new Promise(resolve => {
        const out = [];
        const start = performance.now();
        let seenGlide = false;
        let after = 0;
        const tick = () => {
          const glide = document.querySelector('.seg-glide');
          if (glide) seenGlide = true;
          else if (seenGlide) after++;
          const t = document.querySelector(track);
          const on = t && SegGlide.lit(t);
          out.push([
            glide ? glide.getBoundingClientRect().left : null,
            on ? on.textContent.trim() : '',
            on ? getComputedStyle(on).backgroundColor : '',
          ]);
          if (after < 5 && performance.now() - start < ms) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
    [track, ms],
  );
  await page.locator(go).click();
  return frames;
}

/* The glide ran, and once its pill was gone the lit button's own pill was
   there in full: no frame with neither, no fade back in. */
function glidedAndLanded(seen, name, thumb) {
  const first = seen.findIndex(([x]) => x !== null);
  expect(first).toBeGreaterThanOrEqual(0);
  const after = seen.slice(first).filter(([x]) => x === null);
  expect(after.length).toBeGreaterThan(0);
  expect(after.every(([, lit, bg]) => lit.startsWith(name) && bg === thumb)).toBe(true);
}

test.describe('every slider', () => {
  test.use({ reducedMotion: 'no-preference' });

  test("the phone's sliders glide too (Grade: To Return)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const track = '.m-obs-track';
    await page.locator(track).waitFor();
    const thumb = await page.evaluate(
      t => getComputedStyle(SegGlide.lit(document.querySelector(t))).backgroundColor,
      track,
    );
    const seen = await glideFrames(page, track, track + ' .m-seg-btn:nth-child(2)');
    glidedAndLanded(seen, 'Strength', thumb);
  });
});
