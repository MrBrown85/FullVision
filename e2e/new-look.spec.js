import { test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
test('a lock refused, and caught, on a page with nothing of ours', async ({ page }) => {
  await page.route(NEW_APP + '/blank', route => route.fulfill({ contentType: 'text/html', body: 'blank' }));
  await page.goto(NEW_APP + '/blank');
  page.on('pageerror', error => console.log('LOOK pageerror', error.message));
  const said = await page.evaluate(async () => {
    const seen = [];
    addEventListener('unhandledrejection', event => seen.push('unhandled: ' + event.reason));
    addEventListener('error', event => seen.push('error: ' + event.message));
    await navigator.locks.request('x', async () => {
      try {
        await navigator.locks.request('x', { ifAvailable: true }, async lock => {
          if (!lock) throw new Error('refused');
        });
      } catch (e) {
        seen.push('caught: ' + e.message);
      }
    });
    await new Promise(done => setTimeout(done, 500));
    return seen;
  });
  console.log('LOOK lock', JSON.stringify(said));
});
