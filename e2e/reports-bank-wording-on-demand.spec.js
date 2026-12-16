import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { builtFile } from '../scripts/e2e-build.mjs';

/* The curriculum bank's level wording (shared/bank-proficiency.js, about
   858 KB) is printed only on Feedback Pages' Tag Rubrics (speed assessment
   R6). Progress Reports fetched it, and drew the tab twice, on every first
   open of a class with bank competencies. It is fetched now only when the
   report prints rubrics: never with Rubrics off, once when it is turned on. */

/* @flaky: failed twice on CI for PR 2419 and never on the Mac; issue 2420. There the Rubrics switch stayed
   aria-checked "false" for 15 s after the click, with the tab drawn normally.

   Looked at Dec 8 (PR 2495 found a service-worker race in the test below): here the service worker installs
   during the run (none controls the page at the dashboard; one does by the Rubrics click), fetches
   bank-proficiency.js itself and then answers the page's ask for it. page.on('request') counts the page's ask
   only, so the count is not touched, and nothing in sw.js or shared/auto-update.js changes Reports on its
   takeover (a first visit does not reload). Not reproduced on main 4514c1473: 20 of 20, and 20 of 20 with the
   CPU slowed 4x. So the service worker is not shown to cause it, and is left on here.

   To find the cause next time it fails: a page or console error before the click fails the test there, with
   what it said (the lead in issue 2420: Reports' init() throwing before its click listener is added), and a
   retry on CI keeps a Playwright trace (this file's tests only), uploaded by CI's e2e-flaky job. */
test.use({ trace: 'on-first-retry' });

test('Progress Reports fetches the bank wording only when its Feedback Pages print rubrics @flaky', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push('console: ' + m.text()));
  let fetched = 0;
  page.on('request', r => r.url().includes(builtFile('/shared/bank-proficiency.js')) && fetched++);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getStudents('sci8').length > 0 && getAssessments('sci8').length > 0);
  // Demo Mode's Science 8 has competencies from the bank.
  expect(await page.evaluate(() => RubricPrint.classUsesBankLevels('sci8'))).toBe(true);
  await page.evaluate(r => window.Router.navigate(r), '/reports');
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  expect(await page.evaluate(() => !!((getReportConfig('sci8') || {}).one || {}).feedback?.rubrics)).toBe(false);
  await page.waitForTimeout(1500);
  expect(fetched).toBe(0);
  // Nothing has gone wrong on the page before the click (issue 2420).
  expect(errors, 'errors before the Rubrics click').toEqual([]);
  // Rubrics on: fetched once, and the pages are drawn again with it.
  const rubrics = page.locator('#studio-palette [data-action="oneSwitch"][data-part="fb-rubrics"]');
  await rubrics.evaluate(b => b.click());
  await expect(rubrics).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => page.evaluate(() => typeof window.BANK_PROFICIENCY)).toBe('object');
  expect(fetched).toBe(1);
  // Off and on again: nothing more to fetch.
  await rubrics.evaluate(b => b.click());
  await rubrics.evaluate(b => b.click());
  await page.waitForTimeout(500);
  expect(fetched).toBe(1);
  expect(errors).toEqual([]);
});

/* The fit line counts in the bank's wording: a count that finished before
   the wording arrived is counted again once it is here.

   With no service worker: sw.js keeps shared/bank-proficiency.js for offline
   use, and once its install has finished the worker answers the page's ask
   from that copy, which page.route never sees, so the wording is not held
   back. Whether the install finished first was a race (it fails on a fast
   computer every time, and on CI when the install is quick), as
   e2e/loading-on-demand.spec.js found for its files. */
test.describe('the bank wording held back', () => {
  test.use({ serviceWorkers: 'block' });

  test('the fit counts the class again when the bank wording arrives after it', async ({ page }) => {
    let release;
    const held = new Promise(r => (release = r));
    await page.route('**/' + builtFile('shared/bank-proficiency.js'), async route => {
      await held;
      await route.continue();
    });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => getStudents('sci8').length > 0 && getAssessments('sci8').length > 0);
    await page.evaluate(r => window.Router.navigate(r), '/reports');
    await page.getByRole('tab', { name: 'Print Reports' }).click();
    await expect(page.locator('#studio.studio-one')).toBeVisible();
    await page.evaluate(() => {
      window.__layouts = 0;
      window.__lastLayout = performance.now();
      const layoutWith = ReportOne.layoutWith;
      ReportOne.layoutWith = function (m) {
        const lay = layoutWith(m);
        return function () {
          window.__layouts++;
          window.__lastLayout = performance.now();
          return lay.apply(this, arguments);
        };
      };
    });
    const quiet = () =>
      page.waitForFunction(() => performance.now() - window.__lastLayout > 1000, null, { timeout: 60000 });
    await page.locator('#studio-palette [data-action="oneSwitch"][data-part="fb-rubrics"]').evaluate(b => b.click());
    await quiet();
    expect(await page.evaluate(() => typeof window.BANK_PROFICIENCY)).toBe('undefined');
    await page.evaluate(() => (window.__layouts = 0));
    release();
    await expect.poll(() => page.evaluate(() => typeof window.BANK_PROFICIENCY)).toBe('object');
    await page.evaluate(() => (window.__lastLayout = performance.now()));
    await quiet();
    // Every student, once: the canvas draws the fit line's own layout of its student (it was students + 1).
    const students = await page.evaluate(() => getStudents('sci8').length);
    expect(await page.evaluate(() => window.__layouts)).toBe(students);
  });
});
