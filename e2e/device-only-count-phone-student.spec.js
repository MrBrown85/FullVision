import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { mockAuth, seedCourse } from './helpers.js';

/* What is only on this device, counted for Sentry once a day (shared/device-only-count.ts; the counts themselves are
   tests/device-only-count.test.js). The phone reports once, a minute after it opens; the student page loads none of it.
   localhost has no Sentry, so each page gets a stand-in that keeps what it is sent. */
test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

const NOW = new Date(2026, 11, 15, 9, 0);

async function sentryStandIn(page) {
  await page.addInitScript(() => {
    window.__sentry = [];
    window.Sentry = {
      captureMessage: (text, context) => window.__sentry.push({ text, context }),
      captureException: () => {},
      getClient: () => ({}), // the SDK, started
    };
  });
}

const reports = page => page.evaluate(() => window.__sentry.filter(r => /^Device-only count/.test(r.text)));

test('the phone reports too', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: NOW });
  await mockAuth(page);
  await seedCourse(page);
  await sentryStandIn(page);
  await page.goto('/teacher-mobile/');
  await appBooted(page);
  await page.clock.runFor(61_000);
  expect(await reports(page)).toHaveLength(1);
});

test('the student page loads none of it', async ({ page }) => {
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  await page.goto('/s/');
  await page.waitForLoadState('networkidle');
  expect(asked.some(u => /device-only-count|term-ratings-load-send/.test(u))).toBe(false);
  expect(asked.some(u => /\/s\//.test(u))).toBe(true);
});
