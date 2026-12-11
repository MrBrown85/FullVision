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

  await page.goto('/login.html');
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
