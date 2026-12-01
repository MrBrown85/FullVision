import { test, expect } from '@playwright/test';

/* Grading › Course Percentage › Missing Counts as 0 (DECISIONS "Missing Counts as 0", 2026-11-30): on by default;
   Edit opens it with Show the % As; Save asks first when a course % would change, saying how many; Undo puts it
   back. The math is pinned in tests/missing-counts-zero.test.js; this checks the switch on a real page. */

async function openGrading(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  // A Letter class, so the course % shows, and one piece marked Missing that has a score's worth of points.
  await page.evaluate(() => {
    COURSES.sci8.gradingSystem = 'letter';
    var a = getAssessments('sci8').find(x => isPointsScored(x));
    var s = getStudents('sci8')[0];
    _cache.statuses.sci8[s.id + ':' + a.id] = 'NS';
    clearProfCache();
  });
  await page.locator('[data-action="openClassManager"]').first().click();
  await page.getByRole('tab', { name: /^Grading/ }).click();
  await expect(page.locator('#cm-weight-bar')).toBeVisible();
}

test('Missing Counts as 0 turns off with Save, asks first, and Undo puts it back', async ({ page }) => {
  await openGrading(page);
  const field = page.locator('.cm-missing-zero');
  await expect(field.locator('#cm-missing-zero')).toHaveText('On');
  await expect(field).toContainText('counts as 0 in the % until it’s handed in');

  await page.locator('#cm-pct-edit-btn').click();
  const sw = page.locator('input#cm-missing-zero');
  await expect(sw).toBeChecked();
  await sw.click();
  await expect(page.locator('input#cm-missing-zero')).not.toBeChecked();
  await expect(field).toContainText('still shows as Missing, but leaves the % alone');
  // Nothing is written before Save.
  expect(await page.evaluate(() => getMissingCountsZero('sci8'))).toBe(true);

  await page.locator('#cm-pct-save').click();
  await expect(page.locator('#confirm-title')).toHaveText('Change the Course %?');
  await expect(page.locator('.confirm-message')).toContainText('Work marked Missing will no longer count');
  await expect(page.locator('.confirm-message')).toContainText(
    /This changes the course % for \d+ of your \d+ students\./,
  );
  // Cancel saves nothing and keeps the edit open.
  await page.locator('#confirm-cancel-btn').click();
  expect(await page.evaluate(() => getMissingCountsZero('sci8'))).toBe(true);
  await expect(page.locator('input#cm-missing-zero')).not.toBeChecked();

  await page.locator('#cm-pct-save').click();
  await page.locator('#confirm-ok-btn').click();
  await expect.poll(() => page.evaluate(() => getMissingCountsZero('sci8'))).toBe(false);
  await expect(page.locator('span#cm-missing-zero')).toHaveText('Off');
  // The piece still reads Missing.
  expect(
    await page.evaluate(() => Object.values(getAssignmentStatuses('sci8')).filter(s => s === 'NS').length),
  ).toBeGreaterThan(0);

  await expect(page.locator('#undo-toast')).toContainText('Missing no longer counts');
  await page.locator('#undo-toast [data-action="executeUndo"]').click();
  await expect.poll(() => page.evaluate(() => getMissingCountsZero('sci8'))).toBe(true);
  await expect(page.locator('span#cm-missing-zero')).toHaveText('On');
});

test('a Proficiency class saves it without asking: it shows no course %', async ({ page }) => {
  await openGrading(page);
  await page.evaluate(() => {
    COURSES.sci8.gradingSystem = 'proficiency';
    clearProfCache();
  });
  await page.getByRole('tab', { name: /^Students/ }).click();
  await page.getByRole('tab', { name: /^Grading/ }).click();
  await page.locator('#cm-pct-edit-btn').click();
  await page.locator('input#cm-missing-zero').click();
  await page.locator('#cm-pct-save').click();
  await expect(page.locator('#confirm-title')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => getMissingCountsZero('sci8'))).toBe(false);
});
