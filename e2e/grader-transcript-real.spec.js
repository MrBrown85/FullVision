/**
 * One real transcript in the grader, with the real Whisper model, on the Demo recording (A10b). Skipped
 * unless FV_TRANSCRIBE_MODEL=1 (the build then puts the 77 MB model into dist/: scripts/build.sh,
 * scripts/fetch-transcribe-model.mjs). It runs under the live page policy, which carries no
 * 'wasm-unsafe-eval': the run is the proof that the worker needs none. Run in Chromium and in WebKit:
 *   FV_TRANSCRIBE_MODEL=1 PORT=8420 npx playwright test e2e/grader-transcript-real.spec.js
 *   FV_TRANSCRIBE_MODEL=1 FV_WEBKIT=1 PORT=8420 npx playwright test e2e/grader-transcript-real.spec.js --project=webkit-teacher
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

test.skip(!process.env.FV_TRANSCRIBE_MODEL, 'needs the real model: FV_TRANSCRIBE_MODEL=1');
test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

test('the real model writes out the Demo recording on this computer, under the live policy', async ({ page }) => {
  test.setTimeout(600000);
  const csp = [];
  const outside = [];
  page.on('console', m => {
    if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text());
  });
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['blob:', 'data:'].includes(u.protocol) && u.hostname !== 'localhost') outside.push(r.url());
  });
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof RecordingData !== 'undefined' &&
      !!getActiveCourse() &&
      RecordingData.of(getActiveCourse(), 'sci8a5', 'st9'),
  );
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="st9"][data-aid="sci8a5"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await dialog.locator('[data-tr="toggle"]').click();
  const started = Date.now();
  await dialog.locator('[data-tr="make"]').click();
  await expect(dialog.locator('.gra-tr-chip.is-warn')).toContainText('Made on Your Computer', { timeout: 540000 });
  const seconds = Math.round((Date.now() - started) / 1000);
  const lines = await dialog
    .locator('.gra-tr-line')
    .evaluateAll(els =>
      els.map(e => e.querySelector('.gra-tr-time').textContent + '  ' + e.querySelector('.gra-tr-words').textContent),
    );
  console.log('REAL RUN: ' + seconds + ' s, ' + lines.length + ' lines\n' + lines.join('\n'));
  expect(lines.length).toBeGreaterThan(0);
  expect(csp).toEqual([]);
  expect(outside).toEqual([]);
});
