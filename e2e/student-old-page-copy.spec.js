/**
 * s/student.js's whenScreensAreIn: a screen file (questionnaire.js, app.js, assignments.js) that has not added its
 * screens once the page is read is fetched again, by import(), one after the other in the page's order
 * (docs/plans/es-modules-plan.md, slice 9). That is the second try for a current page whose tag for a screen file
 * failed to load (the network dropped it). A truly old copy of index.html never gets here: it loads student.js as a
 * classic script, which fails on its own import line. Until slice 9 the second try added a classic tag, and each
 * screen file, a module, failed on its first import line ("Cannot use import statement outside a module"), so the
 * page never started. The page here is the real one with those three tags (and their preload links) taken out,
 * which the page cannot tell from tags that failed, served through the e2e server (the production edge function
 * and its CSP).
 */
import { test, expect } from '@playwright/test';

const SCREENS = ['questionnaire.js', 'app.js', 'assignments.js'];

/* Serve /s/ as if the screen files' tags had failed (taken out), and collect every script error. */
async function oldCopy(page) {
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  await page.route(/\/s\/(index\.html)?(\?.*)?$/, async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const f of SCREENS) {
      const name = f.replace('.', '\\.');
      // The tag (the edge function stamps its nonce on it), and the build's preload link, which an older copy lacked.
      const tag = new RegExp(`\\s*<script [^>]*src="${name}"[^>]*></script>`);
      expect(body, f).toMatch(tag);
      body = body.replace(tag, '').replace(new RegExp(`\\s*<link rel="modulepreload" href="/s/${name}"[^>]*>`), '');
    }
    await route.fulfill({ response, body });
  });
  return errors;
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('screen tags that failed: the questionnaire is fetched again as a module and opens', async ({ page }) => {
  const errors = await oldCopy(page);
  await page.goto('/s/#demo');
  await expect(page.getByRole('heading', { name: 'Hi Cece!' })).toBeVisible();
  await page.getByLabel('Student Number').fill('1');
  await page.getByRole('button', { name: 'Yes, Start' }).tap();
  await expect(page.locator('#sp-count')).toBeVisible();
  expect(errors).toEqual([]);
});

test('screen tags that failed: the card screens are fetched again as modules and a card opens', async ({ page }) => {
  const errors = await oldCopy(page);
  await page.goto('/s/#demo-card');
  await page.getByRole('button', { name: 'Continue' }).tap();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).tap();
  // The sample class has bulletins, so the page opens on them (B1g).
  await expect(page.getByRole('heading', { name: 'Bulletins' })).toBeAttached();
  // Each screen file ran once: fetched by the page itself, never twice.
  const fetched = await page.evaluate(
    names =>
      performance
        .getEntriesByType('resource')
        .map(r => new URL(r.name).pathname)
        .filter(p => names.some(n => p === '/s/' + n)),
    SCREENS,
  );
  expect(fetched.sort()).toEqual(['/s/app.js', '/s/assignments.js', '/s/questionnaire.js']);
  expect(errors).toEqual([]);
});
