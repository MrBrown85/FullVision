/**
 * An older copy of s/index.html, one that names student.js but not the screen files (questionnaire.js, app.js,
 * assignments.js): s/student.js's whenScreensAreIn fetches each one missing, once the page is read. Each is a module,
 * so it is fetched by import(), one after the other in the page's order (docs/plans/es-modules-plan.md, slice 9).
 * Fetched by a classic script tag, as it was until then, each failed on its first import line ("Cannot use import
 * statement outside a module") and the page never started. The page here is the real one with those three tags
 * taken out, served through the e2e server (the production edge function and its CSP).
 */
import { test, expect } from '@playwright/test';

const SCREENS = ['questionnaire.js', 'app.js', 'assignments.js'];

/* Serve /s/ without the screen files' tags, and collect every script error. */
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

test('an older copy of the page fetches the questionnaire as a module and opens it', async ({ page }) => {
  const errors = await oldCopy(page);
  await page.goto('/s/#demo');
  await expect(page.getByRole('heading', { name: 'Hi Cece!' })).toBeVisible();
  await page.getByLabel('Student Number').fill('1');
  await page.getByRole('button', { name: 'Yes, Start' }).tap();
  await expect(page.locator('#sp-count')).toBeVisible();
  expect(errors).toEqual([]);
});

test('an older copy of the page fetches the card screens as modules and opens a card', async ({ page }) => {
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
