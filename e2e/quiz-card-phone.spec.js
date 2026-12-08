import { test, expect } from '@playwright/test';

/* The teacher's phone in Demo Mode with the quizCard switch on. The phone loads no quiz data layer, and Demo Mode's
   sample quizzes for the card used it, so the phone's Demo Mode stopped loading ("_quizDemoReply is not defined")
   the moment the switch was on. It loads, with nothing thrown, and the Grade tab opens. */

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the phone’s Demo Mode loads with the quizCard switch on', async ({ page }) => {
  const thrown = [];
  page.on('pageerror', e => thrown.push(String(e)));
  await page.goto('/login.html');
  await page.evaluate(() => localStorage.setItem('fv-build-quizCard', '1'));
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await expect(page.locator('#m-grade-list .m-tg-row:not([hidden])').first()).toBeVisible();
  expect(thrown).toEqual([]);
});
