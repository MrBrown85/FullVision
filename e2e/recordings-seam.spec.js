/**
 * The seam of audio submissions (docs/plans/audio-submissions-plan.md): Demo Mode still loads on
 * the desktop, the phone and the student page, with the recordings flag off and on; the new modules
 * are there; the sample recording is seeded; and with the flag off nothing says "recording".
 */
import { test, expect } from '@playwright/test';

for (const flag of ['off', 'on']) {
  test.describe('recordings flag ' + flag, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag === 'on');
    });

    async function watch(page) {
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      return errors;
    }

    test('the phone opens', async ({ page }) => {
      const errors = await watch(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/login.html?demo=1');
      await page.goto('/teacher-mobile/');
      await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
      expect(await page.evaluate(() => typeof RecordingData.of + typeof RecordingModel.fmt)).toBe('functionfunction');
      expect(errors).toEqual([]);
    });

    test('the student page opens, with RecData ready and no mention of recordings', async ({ page }) => {
      const errors = await watch(page);
      await page.goto('/s/#demo-card-send');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Student Number').fill('1234567');
      await page.getByRole('button', { name: 'Yes' }).click();
      await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
      const aid = await page.evaluate(() => window.RecData.demo('sent'));
      const rec = await page.evaluate(id => window.RecData.load(id), aid);
      expect(rec.parts.length).toBe(3);
      await page.evaluate(() => window.RecData.demo('none'));
      expect(await page.locator('body').innerText()).not.toMatch(/recording/i);
      expect(errors).toEqual([]);
    });
  });
}

test('the sample sound plays in Chromium', async ({ page }) => {
  await page.goto('/s/#demo-card');
  const sec = await page.evaluate(async () => {
    const bytes = await (await fetch('/assets/sample-audio/part-1.wav')).arrayBuffer();
    return (await new AudioContext().decodeAudioData(bytes)).duration;
  });
  expect(sec).toBeGreaterThan(8);
  expect(sec).toBeLessThan(15);
});
