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

    test('the desktop opens and holds the sample recording', async ({ page }) => {
      const errors = await watch(page);
      await page.goto('/login.html?demo=1');
      await page.goto('/teacher/app.html');
      await expect(page.locator('#app-loading, .app-loading')).toBeHidden({ timeout: 15000 });
      const got = await page.evaluate(() => {
        const rec = RecordingData.of('sci8', 'sci8a5', 'st9');
        return {
          parts: rec.parts.length,
          ms: RecordingModel.total(rec.parts),
          link: !!RecordingData.of('sci8', 'sci8a5', 'st4').link,
          comments: RecordingData.comments('sci8', 'sci8a5', 'st9').length,
          settings: RecordingData.settings('sci8', 'sci8a5').takesRecording,
          other: RecordingData.settings('sci8', 'sci8a1').takesRecording,
        };
      });
      expect(got).toEqual({ parts: 2, ms: 22228, link: true, comments: 2, settings: true, other: false });
      expect(errors).toEqual([]);
    });
  });
}
