/**
 * s/student.ts's whenScreensAreIn: a screen file (questionnaire.js, app.js, assignments.js) that has not added its
 * screens once the page is read is fetched again, by import(), one after the other in the page's order
 * (docs/plans/es-modules-plan.md, slice 9). Until slice 10 that was the second try for a page whose tag for a screen
 * file failed to load (the network dropped it). Since slice 10 the page loads one module, s/entry.js: a file that
 * fails to download stops every file, student.js too, so the second try never runs for that. It runs only when a file
 * the entry imports between student.js and a screen file throws as it runs: the entry stops there, the screen files
 * after it never run, and student.js, which has run, fetches them at DOMContentLoaded (under shared/entry-guard.js's
 * Could Not Open, which then covers the page). This test proves that fetch still works: the three screen files'
 * import lines are taken out of s/entry.js (and their preload links off the page), which student.js cannot tell from
 * files that never ran, served through the e2e server (the production edge function and its CSP). Until slice 9 the
 * second try added a classic tag, and each screen file, a module, failed on its first import line ("Cannot use
 * import statement outside a module"), so the page never started.
 */
import { test, expect } from '@playwright/test';
import { needsSourceFiles } from '../scripts/e2e-build.mjs';

needsSourceFiles(test, 'it takes import lines out of the entry module, s/entry.js');

const SCREENS = ['questionnaire.js', 'app.js', 'assignments.js'];

/* Serve /s/ as if the screen files had not run (taken out of the entry), and collect every script error. */
async function oldCopy(page) {
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  await page.route(/\/s\/(index\.html)?(\?.*)?$/, async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const f of SCREENS) {
      const name = f.replace('.', '\\.');
      // The build's preload link, which would fetch the file without running it.
      const link = new RegExp(`\\s*<link rel="modulepreload" href="/s/${name}"[^>]*>`);
      expect(body, f).toMatch(link);
      body = body.replace(link, '');
    }
    await route.fulfill({ response, body });
  });
  await page.route('**/s/entry.js', async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const f of SCREENS) {
      const line = `import './${f}';\n`;
      expect(body, f).toContain(line);
      body = body.replace(line, '');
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
  expect(fetched.sort()).toEqual(['/s/app.ts', '/s/assignments.ts', '/s/questionnaire.ts']);
  expect(errors).toEqual([]);
});
