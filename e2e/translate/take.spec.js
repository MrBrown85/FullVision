// Before a run of the new app's tests on the new layer: what today's Demo Mode keeps, taken from the app as it is built today and
// put in the file FV_TODAYS_DEMO names. On any other run there is nothing to do.
import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { NEW_APP } from '../new-app.js';
import { openDemo } from '../new-app-demo.js';

test.skip(!process.env.FV_TODAYS_DEMO || process.env.FV_LAYER === 'new', 'Only before a run on the new layer');

test('today’s Demo Mode, as it is kept', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await page.getByRole('grid').first().waitFor();
  // Whole once it has the curriculum's competencies in place of the built-in six.
  await page.waitForFunction(() => /"QP1"/.test(localStorage.getItem('gb-learningmap-sci8') ?? ''));
  await page.goto(NEW_APP + '/bulletins');
  await page.waitForFunction(() => localStorage.getItem('gb-bulletins-sci8') !== null);
  writeFileSync(process.env.FV_TODAYS_DEMO, JSON.stringify(await page.evaluate(() => ({ ...localStorage }))));
});
