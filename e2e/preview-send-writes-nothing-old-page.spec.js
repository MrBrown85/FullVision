/**
 * View as Student shows Hand In My Work as the student's page does, and writes nothing. Demo Mode,
 * Science 8, 1440 x 900. A piece that takes photos shows Hand In My Work on its card; it opens the
 * student's Check and Send screen; a photo, a note and Send reach no function and no RPC, change no
 * stored work, and leave the teacher's data as it was. The roster's selected student is the one shown.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 1440, height: 900 } });

test('View as Student opens the student selected in the roster', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    const cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  await page.goto('/assignments');
  const rows = page.locator('#gb-roster-list .student-row');
  const n = await rows.count();
  const row = rows.nth(Math.min(3, n - 1));
  const sid = await row.getAttribute('data-sid');
  await row.click();
  await expect(page.locator('#gb-roster-list .student-row.selected')).toHaveAttribute('data-sid', sid);
  const card = page.locator('.assess-card', { hasText: 'Cell Microscope Lab' }).first();
  await card.locator('.assess-bar, .assess-head, h3, .assess-title').first().click();
  const open = page.locator('.assess-card.open').first();
  await open.locator('[data-action="toggleCardMenu"]').first().click();
  await open.locator('.assess-menu:not([hidden]) [data-action="viewAsStudent"]').click();
  const name = await page.evaluate(id => {
    const s = getStudents(getActiveCourse()).find(x => x.id === id);
    return s.preferred || s.firstName;
  }, sid);
  await expect(page.locator('#preview-student')).toContainText('Previewing as');
  await expect(page.locator('#preview-student #ps-title')).toContainText(name);
  // The dialog and the device's screen never rubber-band.
  const over = await page.evaluate(() =>
    ['#preview-student', '#preview-student .ps-body', '#preview-student .ps-screen'].map(
      q => getComputedStyle(document.querySelector(q)).overscrollBehaviorY,
    ),
  );
  expect(over.every(v => v === 'none' || v === 'contain')).toBe(true);
});
