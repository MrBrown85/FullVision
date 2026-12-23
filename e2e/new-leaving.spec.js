// Leaving the new web app never loses what a teacher typed (app/useLeaving.ts, shared/supabase.ts, signOut).
import { expect, test } from '@playwright/test';
import { mockAuth, seedAssessments, seedCourse, seedStudents } from './helpers.js';
import { NEW_APP } from './new-app.js';

const SIGN_IN = NEW_APP + '/login.html';
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function signOut(page) {
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
}

test.beforeEach(async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('rowheader').getByRole('link').first()).toBeVisible();
});

for (const [name, path] of [
  ['the Gradebook', null],
  ['Settings', 'Settings'],
])
  test(`${name} takes no typing from the press of Sign Out until it has gone`, async ({ page }) => {
    if (path) {
      await button(page, 'Account menu').click();
      await page.getByRole('menuitem', { name: path }).click();
    }
    await expect(page.locator('main')).toBeVisible();
    await page.evaluate(() => {
      window._supabase.auth.signOut = () => new Promise(resolve => (window.__answer = () => resolve({ error: null })));
    });
    await signOut(page);
    await expect.poll(() => page.evaluate(() => !!document.querySelector('main').closest('[inert]'))).toBe(true);
    await page.waitForFunction(() => window.__answer);
    await page.evaluate(() => window.__answer());
    await expect(page).toHaveURL(SIGN_IN);
  });
