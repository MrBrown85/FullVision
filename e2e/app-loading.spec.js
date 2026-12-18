/**
 * Between signing in and the first page, app.html shows a loading screen
 * instead of a blank grey page. Boot removes it once the page is drawn.
 */
import { test, expect } from '@playwright/test';
import { builtFile, needsSourceFiles } from '../scripts/e2e-build.mjs';

test('the phone and the student page use the same loading screen', async ({ page }) => {
  needsSourceFiles(test, 'it reads each page’s entry module, entry.js');
  const phone = await (await page.request.get('/teacher-mobile/index.html')).text();
  expect(phone).toContain('id="m-loading"');
  expect(phone).toContain('data-fv-loading="teacher"');
  // The phone runs its files from one module, teacher-mobile/entry.js (docs/plans/es-modules-plan.md, slice 10).
  expect(phone).toMatch(/<script nonce="[^"]+" type="module" src="..\/teacher-mobile\/entry.js" data-fv-entry>/);
  const entry = await (await page.request.get('/teacher-mobile/entry.js')).text();
  expect(entry).toContain(`import '../${builtFile('shared/loading-screen.ts')}';`);
  const student = await (await page.request.get('/s/index.html')).text();
  expect(student).toContain('../shared/loading-screen.css');
  // The student page too runs its files from one module, s/entry.js.
  expect(student).toMatch(/<script nonce="[^"]+" type="module" src="..\/s\/entry.js" data-fv-entry>/);
  const studentEntry = await (await page.request.get('/s/entry.js')).text();
  expect(studentEntry).toContain(`import '../${builtFile('shared/loading-screen.ts')}';`);
});

test('the phone loading screen goes once the class list is drawn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login.html?demo=1');
  await page.goto('/teacher-mobile/');
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('#m-loading .app-loading-logo')).toHaveCount(1);
});
