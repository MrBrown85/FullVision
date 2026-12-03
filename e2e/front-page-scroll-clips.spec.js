/**
 * The front page's scroll moments (assets/splash/scroll-clips.js): each one
 * holds its screen while the visitor scrolls, and the scroll moves the clip
 * forward and back. A visitor who asks for less motion gets the last frames
 * and every caption, with nothing held or loaded.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

/** Scrolls to a share of a moment's clip, 0 to 1. */
async function scrollClip(page, id, share) {
  return page.evaluate(
    async ([id, share]) => {
      document.documentElement.style.scrollBehavior = 'auto';
      const sc = document.querySelector('#' + id + ' .sc');
      const top = sc.getBoundingClientRect().top + scrollY;
      const run = sc.offsetHeight - innerHeight * 1.85;
      scrollTo(0, top + innerHeight * 0.5 + share * run);
    },
    [id, share],
  );
}

test('a scroll moment plays its clip forward and back with the scroll', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveClass(/fv-sc/);
  await scrollClip(page, 'grading', 0);
  await expect(page.locator('#grading .sc-screen')).toHaveClass(/ready/, { timeout: 15000 });
  // The clip eases after the scroll and seeks a frame at a time, so its place is waited for.
  const at = () => page.locator('#grading video').evaluate(v => v.currentTime);
  await scrollClip(page, 'grading', 0.9);
  await expect.poll(at, { timeout: 15000 }).toBeGreaterThan(9);
  await expect(page.locator('#grading .sc-say li').nth(2)).toHaveClass(/on/);
  await scrollClip(page, 'grading', 0.2);
  await expect.poll(at, { timeout: 15000 }).toBeLessThan(4);
  await expect(page.locator('#grading .sc-say li').first()).toHaveClass(/on/);
});

test('the recording fills Who Spoke as its playhead runs', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#student-work .wv-card')).toBeVisible({ timeout: 15000 });
  await scrollClip(page, 'student-work', 1);
  await expect(page.locator('#student-work .wv-play')).toHaveText('18:20 / 18:20');
  await expect(page.locator('#student-work .wv-row').nth(1)).toContainText('3 Parts · 4:08');
  await expect(page.locator('#student-work .wv-row').last()).toContainText('Hasn’t Recorded');
});

test.describe('with less motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing is held or loaded; the last frames and every caption show', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('#student-work .wv-card')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('html')).not.toHaveClass(/fv-sc/);
    const sc = page.locator('#grading .sc');
    expect(await sc.evaluate(el => el.offsetHeight)).toBeLessThan(2000);
    await expect(page.locator('#grading .sc-say li')).toHaveCount(3);
    for (const li of await page.locator('#grading .sc-say li').all()) await expect(li).toBeVisible();
    await sc.scrollIntoViewIfNeeded();
    expect(await page.locator('#grading picture img').evaluate(i => i.currentSrc)).toMatch(/grader-end\.jpg$/);
    expect(await page.locator('.sc video').evaluateAll(vs => vs.filter(v => v.src).length)).toBe(0);
    await expect(page.locator('#student-work .wv-play')).toHaveText('18:20 / 18:20');
  });
});

test('a link to a section lands on it, though the moments grow taller once held', async ({ page }) => {
  await page.goto('/index.html#reports');
  await expect(page.locator('html')).toHaveClass(/fv-sc/);
  await expect
    .poll(() => page.locator('#reports').evaluate(el => Math.abs(el.getBoundingClientRect().top)), { timeout: 5000 })
    .toBeLessThan(2);
});

test('the tile grid shows its eight features with their pictures', async ({ page }) => {
  await page.goto('/index.html');
  const tiles = page.locator('#more .tile');
  await expect(tiles).toHaveCount(8);
  await tiles.first().scrollIntoViewIfNeeded();
  for (const img of await page.locator('#more img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
  }
  await expect(page.locator('#more .tile-name')).toHaveText([
    'Quizzes',
    'Observations',
    'BC Curriculum',
    'Grading Style',
    'Bulletins',
    'Offline',
    'Group Work',
    'Late Work',
  ]);
});
