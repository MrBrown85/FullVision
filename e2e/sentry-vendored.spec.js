import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { resolve } from 'path';

/* Sentry's SDK from this site (vendor/sentry/README.md) under the live site's
   policy (scripts/e2e-server.mjs): nothing fetched on page load, then on the
   first error the copy in vendor/, started with the DSN, and the error and a
   message that waited for it sent to the DSN's ingest host, with no policy
   violation. sentry-init.js skips localhost, so it is served here switched
   on; the ingest host is answered here, so nothing reaches Sentry. */

const INIT = readFileSync(resolve(__dirname, '../shared/sentry-init.js'), 'utf-8');
const DSN = INIT.match(/SENTRY_DSN = '([^']+)'/)[1];
const INGEST = new URL(DSN).origin;

test.use({ serviceWorkers: 'block' });

test('the SDK comes from this site on the first error, and the report goes to the ingest host', async ({ page }) => {
  const violations = [];
  page.on('console', m => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.route('**/shared/sentry-init.js', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: INIT.replace('ENABLE_ON_LOCALHOST = false', 'ENABLE_ON_LOCALHOST = true'),
    }),
  );
  const envelopes = [];
  await page.route(INGEST + '/**', route => {
    envelopes.push({ url: route.request().url(), body: route.request().postData() || '' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  const sdkRequests = [];
  page.on('request', r => {
    if (/sentry/.test(r.url()) && !r.url().startsWith(INGEST)) sdkRequests.push(r.url());
  });

  await page.goto('/health.html');
  await page.waitForLoadState('load');
  expect(sdkRequests.filter(u => /bundle/.test(u))).toEqual([]);

  await page.evaluate(() => {
    window.Sentry.captureMessage('Sentry check: waited for the SDK', 'warning');
    setTimeout(() => {
      throw new Error('Sentry check: thrown before the SDK');
    });
  });
  await expect.poll(() => envelopes.length, { timeout: 15000 }).toBeGreaterThanOrEqual(2);

  const base = new URL(page.url()).origin;
  expect(sdkRequests).toEqual([base + '/shared/sentry-init.js', base + '/vendor/sentry/bundle.min.js']);
  expect(await page.evaluate(() => window.Sentry.SDK_VERSION)).toBe('10.78.0');
  const project = new URL(DSN).pathname.slice(1);
  for (const e of envelopes) expect(e.url).toMatch(new RegExp('^' + INGEST + '/api/' + project + '/envelope/'));
  const sent = envelopes.map(e => e.body).join('\n');
  expect(sent).toContain('Sentry check: waited for the SDK');
  expect(sent).toContain('Sentry check: thrown before the SDK');
  expect(sent).toContain('"environment":"development"');
  expect(violations).toEqual([]);
});

test('a blocked SDK file is asked for once, then errors are dropped quietly', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.route('**/shared/sentry-init.js', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: INIT.replace('ENABLE_ON_LOCALHOST = false', 'ENABLE_ON_LOCALHOST = true'),
    }),
  );
  const ingest = [];
  await page.route(INGEST + '/**', route => {
    ingest.push(route.request().url());
    return route.fulfill({ status: 200, body: '{}' });
  });
  let bundleRequests = 0;
  await page.route('**/vendor/sentry/bundle.min.js', route => {
    bundleRequests++;
    return route.abort();
  });

  await page.goto('/health.html');
  await page.waitForLoadState('load');
  await page.evaluate(() => {
    window.Sentry.captureMessage('first');
    setTimeout(() => {
      throw new Error('Sentry check: thrown while blocked');
    });
  });
  await expect.poll(() => bundleRequests).toBe(1);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.Sentry.captureException(new Error('later'));
    window.Sentry.captureMessage('later');
  });
  await page.waitForTimeout(500);

  expect(bundleRequests).toBe(1);
  expect(ingest).toEqual([]);
  // Only the error the test threw itself; nothing from the loader.
  expect(pageErrors).toEqual(['Sentry check: thrown while blocked']);
  await expect(page.locator('body')).toBeVisible();
});
