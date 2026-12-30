/**
 * The stand-in server's own test: a signed-in class whose student page is on loads the first time it is asked for.
 * Until Dec 23 2026 helpers.js answered null for the class's returned grades, which the server never sends. The app
 * took that for a failed load and tried again after 15 seconds, and a test could pass on the second try alone.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { mockAuth } from './helpers.js';

const CID = 'e2e00000-0000-4000-8000-000000000001';

test('a signed-in class with a student page loads without a second try', async ({ page }) => {
  await mockAuth(page);
  await page.addInitScript(cid => {
    localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { id: cid, name: 'History 12' } }));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
    localStorage.setItem('gb-lastActiveCourse', cid);
    const client = window._supabase;
    const answer = client.rpc;
    client.rpc = (name, params) =>
      answer(name, params).then(res => {
        if (name === 'get_class_bundle' && res.data?.gradebook) {
          Object.assign(res.data.gradebook.course, { student_page_enabled: true, return_grades: 'on_return' });
        }
        return res;
      });
  }, CID);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/teacher-mobile/');
  await appBooted(page);
  const answered = () =>
    page.evaluate(() => window.__e2eRpcLog.filter(c => c.name === 'list_course_grade_returns' && c.ok).length);
  await expect.poll(answered).toBe(1);
  expect(await page.evaluate(cid => window.courseLoadFailed(cid), CID)).toBe(false);
  expect(await page.evaluate(() => window._loadRetryTimer)).toBe(null);
});
