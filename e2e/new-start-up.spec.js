// The new web app draws the class saved on this device while the server checks the sign-in: locked, and gone if the check
// fails (docs/DECISIONS.md, "Start-up draws the saved class list first"; today's app: start-up-saved-list.spec.js).
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_LEARNING_MAP, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';

// A class with a server id: only those open from a saved copy.
const CID = 'e2e00000-0000-4000-8000-000000000001';
const students = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');

/** A first visit, which saves the class on the device, then a reload on which the check waits for window.__answer. */
test.beforeEach(async ({ page }) => {
  await mockAuth(page);
  await page.addInitScript(
    ({ cid, course, roster, learningMap }) => {
      if (!sessionStorage.getItem('e2e-visited')) {
        sessionStorage.setItem('e2e-visited', '1');
        localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { ...course, id: cid } }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
        localStorage.setItem('gb-students-' + cid, JSON.stringify(roster));
        localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
        return;
      }
      const waiting = [];
      window._supabase.auth.getUser = () => new Promise(resolve => waiting.push(resolve));
      window.__answer = result => waiting.splice(0).forEach(resolve => resolve(result));
      // The check gives each answer four seconds, then stands aside: here it has as long as the test needs.
      const setTimer = window.setTimeout;
      window.setTimeout = (fn, ms, ...rest) => setTimer(fn, ms === 4000 ? 600_000 : ms, ...rest);
      window.addEventListener('pagehide', () => {
        const kept = Object.keys(localStorage).filter(key => /^gb-(courses|students|scores)/.test(key));
        sessionStorage.setItem('e2e-left', JSON.stringify({ kept, look: document.documentElement.style.visibility }));
      });
    },
    { cid: CID, course: TEST_COURSE, roster: TEST_STUDENTS, learningMap: TEST_LEARNING_MAP },
  );
  await page.goto(NEW_APP + '/dashboard');
  await expect(students(page)).toHaveCount(TEST_STUDENTS.length);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('gb-owner'))).toBeTruthy();
  await page.reload();
  await expect(students(page)).toHaveCount(TEST_STUDENTS.length);
});

test('is locked until the check passes', async ({ page }) => {
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await page.evaluate(async () => {
    const { data } = await window._supabase.auth.getSession();
    window.__answer({ data: { user: data.session.user }, error: null });
  });
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await expect(page).toHaveTitle('FullVision — Dashboard');
});

test('is wiped, and goes to Sign In, when the sign-in has ended', async ({ page }) => {
  await page.route('**/login.html', route => route.fulfill({ contentType: 'text/html', body: '<h1>Sign In</h1>' }));
  await page.evaluate(() => window.__answer({ data: { user: null }, error: { status: 401, message: 'gone' } }));
  await expect(page).toHaveURL(NEW_APP + '/login.html');
  const left = JSON.parse(await page.evaluate(() => sessionStorage.getItem('e2e-left')));
  expect(left).toEqual({ kept: [], look: 'hidden' });
});
