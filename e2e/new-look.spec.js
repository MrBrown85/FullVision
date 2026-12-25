import { test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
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

const PROPS = [
  'ariaLabelledByElements',
  'ariaDescribedByElements',
  'ariaControlsElements',
  'ariaOwnsElements',
  'ariaDetailsElements',
  'ariaFlowToElements',
  'ariaErrorMessageElements',
  'ariaActiveDescendantElement',
  'ariaActionsElements',
];
for (const first of ['page', 'role', 'role twice'])
  test('a label read by the page after the tool, ' + first, async ({ page }) => {
    page.on('crash', () => console.log('LOOK crash', first));
    await page.setContent('<b id=n>name</b><section id=i aria-labelledby=n>x</section>');
    const read = () =>
      page
        .evaluate(() => {
          const i = document.getElementById('i');
          return [i.ariaLabelledByElements?.length, i.ariaLabelledByElements?.length];
        })
        .catch(e => e.message);
    if (first === 'page') console.log('LOOK small', first, await read());
    await page.getByRole('region', { name: 'name' }).count();
    if (first === 'role twice')
      console.log(
        'LOOK small',
        first,
        await page
          .getByRole('region', { name: 'name' })
          .count()
          .catch(e => e.message),
      );
    console.log('LOOK small', first, 'then page', await read());
  });
for (const prop of PROPS)
  test('all of the Dashboard, ' + prop, async ({ page }) => {
    await openDemo(page);
    page.on('crash', () => console.log('LOOK crash', prop));
    const read = () =>
      page
        .evaluate(prop => {
          let n = 0;
          for (const el of document.querySelectorAll('*')) for (const i of [1, 2]) if (el[prop]) n += i;
          return n;
        }, prop)
        .catch(e => e.message);
    console.log('LOOK dashboard', prop, await read(), await read());
    console.log(
      'LOOK region',
      await page
        .getByRole('region', { name: 'Class at a Glance' })
        .count()
        .catch(e => e.message),
    );
    console.log('LOOK dashboard again', prop, await read());
  });
