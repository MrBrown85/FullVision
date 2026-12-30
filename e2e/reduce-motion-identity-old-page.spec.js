/**
 * The old computer app's part of e2e/reduce-motion-identity.spec.js: its four pages, and the surfaces that animate when
 * opened (the New Assessment dialog, a toast, the student list, the Help panel), held to
 * e2e/fixtures/reduce-motion-off-old-page.json. It goes with teacher/, and so does that file. Dec 8 2026: the seven sample
 * quizzes the quizTypes switch adds to Assignments, each card's line the same as every other card's, added by hand. Dec 13
 * 2026: retaken after boot finishes (appBooted).
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { sampleQuizzesUnreturned } from './demo-quizzes.js';
import { dumpStyles, fresh, opened, sameAsKept } from './motion-fingerprint.js';

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });

const got = {};
const record = (k, v) => {
  got[k] = v;
};

async function teacherDemo(page, route) {
  await page.route('**/help/index.json', r => r.fulfill({ contentType: 'application/json', body: '[]' }));
  // The sample class's grades as they were: Demo Mode's confirm and return of two sample quizzes is not made.
  await sampleQuizzesUnreturned(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  if (route !== '/dashboard') await page.evaluate(r => window.Router.navigate(r), route);
  await page.locator('.page-main').waitFor();
  // The start-up screen goes once the first page is drawn; it is no part of a page's fingerprint. With the quizCard
  // switch on, a GitHub runner drew the first page late enough that /gradebook's dump still held it, fading.
  await expect(page.locator('#app-loading')).toHaveCount(0, { timeout: 15000 });
  await page.waitForTimeout(1500);
}

async function teacherPages(browser) {
  for (const route of ['/dashboard', '/assignments', '/gradebook', '/observations']) {
    const page = await fresh(browser, { width: 1440, height: 900 });
    await teacherDemo(page, route);
    record('styles ' + route, await page.evaluate(dumpStyles));
    await page.context().close();
  }
}

async function teacherSurfaces(browser) {
  const page = await fresh(browser, { width: 1440, height: 900 });
  await teacherDemo(page, '/assignments');
  record(
    'dialog',
    await opened(page, () =>
      page
        .getByRole('button', { name: /^(\+ )?New Assessment$/ })
        .first()
        .click(),
    ),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  record(
    'toast',
    await opened(page, () => page.evaluate(() => window.showUndoToast && window.showUndoToast('Moved', () => {}))),
  );
  await page.waitForTimeout(300);
  record('sidebar', await opened(page, () => page.click('[data-action="toggleSidebar"]')));
  await page.waitForTimeout(600);
  // The slide has ended and the class picker's fade with it, so neither lands in the next read.
  await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-(sliding|settled)/);
  record('help', await opened(page, () => page.click('[data-action="toggleHelp"]')));
  await page.waitForTimeout(600);
  await expect(page.locator('#page-layout')).not.toHaveClass(/help-sliding/);
  record('styles after panels', await page.evaluate(dumpStyles));
  await page.context().close();
}

test('Reduce Motion off: the old pages are the same as the fingerprint taken before the change', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  await teacherPages(browser);
  await teacherSurfaces(browser);
  sameAsKept(got, 'reduce-motion-off-old-page.json');
});
