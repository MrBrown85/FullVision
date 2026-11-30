import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';

/* Print Reports from One Student prints that student (page-reports.js,
   openIssueDialog and _whoIds). Colin, on One Student with one student
   chosen, pressed Print Reports and the box offered only All 30: the
   whole class printed. The box now opens on This Student, named, with the
   class one choice away; from Everyone it opens on the class as before.
   Demo Mode's Science 8, 27 students. */

test.setTimeout(120_000);

test.beforeEach(({ page }) => demoStudentPageOff(page));

const STUDENTS = 27;

async function openReports(page) {
  await page.clock.setFixedTime(new Date('2026-11-12T12:00:00'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getStudents('sci8').length > 0 && getAssessments('sci8').length > 0);
  await page.evaluate(r => window.Router.navigate(r), '/reports');
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  await expect(page.locator('#studio-fit')).not.toBeEmpty({ timeout: 30_000 });
  // window.print, recorded: the students on the page when it is called.
  await page.evaluate(() => {
    window.__printed = [];
    window.print = () => {
      window.__printed.push([
        ...new Set([...document.querySelectorAll('#rb-preview .sheet-student')].map(s => s.dataset.sid)),
      ]);
    };
  });
}

// The student One Student shows.
const shownSid = page => page.evaluate(() => document.querySelector('#rb-preview .sheet-student').dataset.sid);

async function openBox(page) {
  await page.getByRole('button', { name: 'Print Reports' }).click();
  const box = page.locator('#issue-overlay');
  await expect(box).toBeVisible({ timeout: 30_000 });
  return box;
}

async function printFromBox(page, box) {
  const before = await page.evaluate(() => window.__printed.length);
  await box.locator('[data-issue="go"]').click();
  await expect(box).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__printed.length), { timeout: 30_000 }).toBe(before + 1);
  return page.evaluate(() => window.__printed[window.__printed.length - 1]);
}

test('from One Student the box opens on This Student, named, and prints only them', async ({ page }) => {
  await openReports(page);
  const sid = await shownSid(page);
  const name = await page.evaluate(id => fullName(getStudents('sci8').find(s => s.id === id)), sid);
  const box = await openBox(page);

  const one = box.locator('input[name="issue-who"][value="one"]');
  await expect(one).toBeChecked();
  await expect(box.locator('label.issue-option:has(input[name="issue-who"][value="one"])')).toHaveText(
    'This Student (' + name + ')',
  );
  await expect(box.locator('#issue-title')).toHaveText('Print 1 Report');
  await expect(box.locator('#issue-sheets')).toHaveText(/^1 student · /);
  // The class is the next choice.
  await expect(box.locator('input[name="issue-who"][value="all"]')).not.toBeChecked();
  await expect(box).toContainText('All ' + STUDENTS);

  expect(await printFromBox(page, box)).toEqual([sid]);
  // Back on One Student, the same student, and the Students picker still holds the class.
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  expect(await shownSid(page)).toBe(sid);
  const box2 = await openBox(page);
  await expect(box2).toContainText('All ' + STUDENTS);
  await box2.locator('[data-issue="cancel"]').click();
});

test('choosing All 27 counts and prints the class', async ({ page }) => {
  await openReports(page);
  const box = await openBox(page);
  await box.locator('input[name="issue-who"][value="all"]').check();
  await expect(box.locator('#issue-title')).toHaveText('Print ' + STUDENTS + ' Reports');
  await expect(box.locator('#issue-sheets')).toHaveText(/^27 students · /);
  // Back to This Student, and the counts follow.
  await box.locator('input[name="issue-who"][value="one"]').check();
  await expect(box.locator('#issue-title')).toHaveText('Print 1 Report');
  await box.locator('input[name="issue-who"][value="all"]').check();
  expect((await printFromBox(page, box)).length).toBe(STUDENTS);
});

test('from Everyone the box opens on the class, with no This Student', async ({ page }) => {
  await openReports(page);
  await page.locator('[data-action="studioView"][data-view="all"]').click();
  await expect(page.locator('#rb-preview.studio-all')).toBeVisible();
  const box = await openBox(page);
  await expect(box.locator('input[name="issue-who"][value="one"]')).toHaveCount(0);
  await expect(box.locator('input[name="issue-who"][value="all"]')).toBeChecked();
  await expect(box.locator('#issue-title')).toHaveText('Print ' + STUDENTS + ' Reports');
});
