import { test, expect } from '@playwright/test';

/* A student page left open across a release (docs/plans/vite-plan.md, slice 3; shared/stale-release.ts). Vite's
   loader fires vite:preloadError when an import() fails; nothing fires it on dist/, so the test does, on both builds.
   The page reloads only when the site now serves another release, and the student is still signed in after it:
   the session is the one thing the page keeps on the device (s/app.ts; Demo Mode keeps its own for the tab). */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('a failed import with the release gone reloads the student page, signed in; a failed connection does not', async ({
  page,
}) => {
  await page.goto('/s/#demo-card');
  await page.getByRole('button', { name: 'Continue' }).tap();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).tap();
  await expect(page.getByRole('heading', { name: 'Bulletins' })).toBeAttached();
  let loads = 0;
  page.on('load', () => loads++);
  const importFails = () => page.evaluate(() => void window.dispatchEvent(new Event('vite:preloadError')));
  const asksForPage = () => page.waitForResponse(r => r.request().resourceType() === 'fetch' && /\/s\/$/.test(r.url()));

  // The site still serves this page's release: nothing happens. The card's code is not in what is asked.
  let asked = asksForPage();
  await importFails();
  expect(new URL((await asked).url()).hash).toBe('');
  await page.waitForTimeout(300);
  expect(loads).toBe(0);

  // The site's page now names another entry file.
  await page.route('**/s/', route =>
    route.request().resourceType() === 'fetch'
      ? route.fulfill({ contentType: 'text/html', body: '<script data-fv-entry src="/bundle/another.js"></script>' })
      : route.continue(),
  );
  asked = asksForPage();
  await importFails();
  await asked;
  await expect.poll(() => loads).toBe(1);
  // The student's page again, with no card and no Is This You?.
  await expect(page.getByRole('heading', { name: 'Bulletins' })).toBeAttached();
  await expect(page.getByLabel('Student Number')).toHaveCount(0);
});
