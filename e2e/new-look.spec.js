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

for (const how of ['once', 'twice', 'after a change'])
  test('the elements a label names, asked ' + how, async ({ page }) => {
    page.on('crash', () => console.log('LOOK crash', how));
    await page.setContent('<b id=n>name</b><i id=i aria-labelledby=n>x</i>');
    const got = await page
      .evaluate(how => {
        const i = document.getElementById('i');
        const a = i.ariaLabelledByElements;
        if (how === 'once') return String(a?.length);
        if (how !== 'twice') i.setAttribute('aria-labelledby', 'i');
        return [a?.length, i.ariaLabelledByElements === a];
      }, how)
      .catch(e => e.message);
    console.log('LOOK label', how, JSON.stringify(got));
  });
