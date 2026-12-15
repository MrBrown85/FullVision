/**
 * A device that cannot play a recording's type (older Safari and Opus) gets each part decoded and played
 * as a WAV (shared/audio-output.js). Every screen hands the player an object URL from
 * RecordingData.openPart, and the page's policy (connect-src 'self', served here as on the live site)
 * lets no script fetch a blob: address back, so the data module tells the player which file each URL
 * stands for (AudioPlayer.remember) and the fallback decodes that file.
 *
 * Here Chromium is made to refuse every type (canPlayType says ''), and the desktop grader plays Priya's
 * sample recording in Demo Mode through the fallback. Chromium decoding a WAV is not an old iPhone
 * decoding Opus: what that device does is unproven until one plays it.
 */
import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { appBooted } from './app-booted.js';

test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: chromiumArgs(['--autoplay-policy=no-user-gesture-required']) },
});

async function openDemo(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('fv-build-recordings', '1');
    } catch (e) {
      /* storage blocked */
    }
    // A device that can play none of the recording's types.
    HTMLMediaElement.prototype.canPlayType = () => '';
    window.__played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__played.push(this);
      return play.call(this);
    };
    window.__decoded = 0;
    const watch = setInterval(() => {
      if (!window.AudioPeaks) return;
      clearInterval(watch);
      const decode = window.AudioPeaks.decode;
      window.AudioPeaks.decode = blob => (window.__decoded++, decode(blob));
    }, 1);
  });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof RecordingData !== 'undefined' &&
      !!getActiveCourse() &&
      RecordingData.of(getActiveCourse(), 'sci8a5', 'st9'),
  );
}

test('the grader plays a part this device cannot play, decoded from the remembered file', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openDemo(page);
  // The page's policy is the live site's: a script cannot read a blob: address.
  const blocked = await page.evaluate(async () => {
    const url = URL.createObjectURL(new Blob(['x'], { type: 'audio/wav' }));
    try {
      await fetch(url);
      return false;
    } catch (e) {
      return true;
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  expect(blocked).toBe(true);

  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="st9"][data-aid="sci8a5"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.gra-card')).toBeVisible();
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  const asMs = t => t.split(':').reduce((n, x) => n * 60 + Number(x), 0) * 1000;
  await expect
    .poll(async () => asMs((await dialog.locator('[data-gra-now]').textContent()) || '0:00'), { timeout: 15000 })
    .toBeGreaterThanOrEqual(2000);
  // It is sound, not only a clock: a part was decoded, and its element plays on from the WAV.
  expect(await page.evaluate(() => window.__decoded)).toBeGreaterThanOrEqual(1);
  const playing = () =>
    page.evaluate(() =>
      window.__played.filter(a => !a.paused && a.src.startsWith('blob:')).map(a => Math.round(a.currentTime * 1000)),
    );
  const before = (await playing())[0];
  expect(before).toBeGreaterThan(500);
  await expect.poll(async () => (await playing())[0], { timeout: 5000 }).toBeGreaterThan(before + 300);
  await expect(dialog.locator('[data-gra-note]')).toBeHidden();
  expect(errors).toEqual([]);
});
