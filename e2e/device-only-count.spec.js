import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { mockAuth, seedCourse, TEST_COURSE } from './helpers.js';

/* What is only on this device, counted for Sentry once a day (shared/device-only-count.ts; the counts themselves are
   tests/device-only-count.test.js). Here the real app: a signed-in page reports once, a minute after it opens, with
   kinds and counts only; a reload the same day does not report again; Demo Mode never reports; the phone reports
   too; and the student page loads none of it. localhost has no Sentry, so each page gets a stand-in that keeps what
   it is sent. */
test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

const CID = TEST_COURSE.id;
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

// Values only this device holds, put there once (a reload keeps what the app left). The last two are dead
// leftovers an older build left: start-up and the class load remove them (shared/dead-leftovers.ts).
async function onlyHere(page, cid) {
  await page.addInitScript(id => {
    if (sessionStorage.getItem('e2e-only-here')) return;
    sessionStorage.setItem('e2e-only-here', '1');
    localStorage.setItem('gb-category-draft-' + id, JSON.stringify({ rows: [{ name: 'Tests', weight: 40 }] }));
    localStorage.setItem('gb-mig-bak-statuses-' + id, JSON.stringify({ data: '{}', ts: 1 }));
    localStorage.setItem('gb-term-ratings-' + id, JSON.stringify({ s1: { 'term-1': { dims: { engagement: 3 } } } }));
  }, cid);
}

const reports = page => page.evaluate(() => window.__sentry.filter(r => /^Device-only count/.test(r.text)));

test('signed in: one report a minute after the page opens, kinds and counts only, and not again that day', async ({
  page,
}) => {
  await page.clock.install({ time: NOW });
  await mockAuth(page);
  await seedCourse(page);
  await sentryStandIn(page);
  await onlyHere(page, CID);
  await page.goto('/dashboard');
  await appBooted(page);

  await page.clock.runFor(55_000);
  expect(await reports(page)).toEqual([]);
  await page.clock.runFor(6_000);
  const sent = await reports(page);
  expect(sent).toHaveLength(1);
  expect(sent[0].context).toEqual({ level: 'info', fingerprint: ['device-only-count'] });
  expect(sent[0].text).toMatch(/^Device-only count\. Held: A1 0, .*H drafts 1, I backups 0, .*\. KB: .*\.$/);
  expect(sent[0].text).not.toContain(CID);
  expect(sent[0].text).not.toContain('Tests');

  // The same day, the page opened again.
  await page.reload();
  await appBooted(page);
  await page.clock.runFor(2 * 60 * 60 * 1000);
  expect(await reports(page)).toEqual([]);
});

test('Demo Mode counts nothing and sends nothing', async ({ page }) => {
  await page.clock.install({ time: NOW });
  await sentryStandIn(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.clock.runFor(2 * 60 * 60 * 1000);
  expect(await reports(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('device-only-count'))).toBeNull();
});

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
