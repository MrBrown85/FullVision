import { test, expect } from '@playwright/test';
import {
  mockAuth,
  seedCourse,
  seedStudents,
  seedAssessments,
  seedScores,
  gotoApp,
  TEST_COURSE,
  TEST_ASSESSMENT,
} from './helpers.js';

// Missing, Excused and Late go on any work (Colin, 2026-12-16): a teacher excuses
// scored work and keeps the score there to see. The grader keeps the level and
// names it after the status.
test('Missing and Excused stay open with a score or feedback in the grader dialog, and keep the score', async ({
  page,
}) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page, [{ ...TEST_ASSESSMENT, rubricId: 'rubric-sl' }]);
  await seedScores(page, { 'stu-001': { 'assess-001': { QAP: 3 } } });
  await page.addInitScript(cid => {
    localStorage.setItem(
      'gb-rubrics-' + cid,
      JSON.stringify([
        {
          id: 'rubric-sl',
          name: 'Lab Report Rubric',
          criteria: [
            {
              id: 'crit-hyp',
              name: 'Hypothesis',
              tagIds: ['QAP'],
              levels: { 4: 'Bold, testable', 3: 'Clear and testable', 2: 'Partly testable', 1: 'Not testable' },
            },
          ],
        },
      ]),
    );
  }, TEST_COURSE.id);
  await gotoApp(page, '/gradebook');
  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-001"]').click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  const btn = key => dialog.locator('.grader-status [data-status="' + key + '"]');

  await expect(dialog.locator('.grdl-level.is-on')).toContainText('Proficient');
  await expect(btn('NS')).toBeEnabled();
  await expect(btn('EXC')).toBeEnabled();
  await expect(btn('LATE')).toBeEnabled();

  await btn('EXC').click();
  await expect(btn('EXC')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.grdl-level.is-on')).toContainText('Proficient');
  await expect(dialog.locator('.grader-grade')).toContainText('Excused \u00b7 Proficient');
  // The gradebook cell shows only the status, so cells keep their size (Colin).
  await dialog.locator('.grader-done').click();
  await expect(page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-001"]')).toHaveText('EXC');
});

// Nov 3 sweep (step 4 group 3 #19): Clear Score was offered on a cell with
// nothing to clear. Missing on a scored cell is open (Colin, 2026-12-16).
test('Missing is open on a scored cell; Clear Score is off on an empty cell', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page, [{ ...TEST_ASSESSMENT, rubricId: '' }]);
  await seedScores(page, { 'stu-001': { 'assess-001': { QAP: 3 } } });
  await gotoApp(page, '/gradebook');
  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-001"]').click();
  const ns = page.locator('#grader-overlay .grader-status [data-status="NS"]');
  const late = page.locator('#grader-overlay .grader-status [data-status="LATE"]');
  await expect(ns).toBeEnabled();
  const opacity = el => el.evaluate(b => Number(getComputedStyle(b).opacity));
  expect(await opacity(ns)).toBe(1);
  expect(await opacity(late)).toBe(1);
  await page.keyboard.press('Escape');

  await page.locator('.gb-scores-cell[data-sid="stu-002"][data-aid="assess-001"]').click({ button: 'right' });
  await expect(page.locator('.gb-ctx-item[data-ctx="clearCell"]')).toHaveClass(/is-disabled/);
  await page.keyboard.press('Escape');
  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-001"]').click({ button: 'right' });
  await expect(page.locator('.gb-ctx-item[data-ctx="clearCell"]')).not.toHaveClass(/is-disabled/);
  await expect(page.locator('.gb-ctx-item[data-ctx="markMissing"]')).not.toHaveClass(/is-disabled/);
});

// Nov 3 sweep (step 4 group 3 #20): the grader greyed the Overall Comment
// for a Missing student while the Assignments row kept it open.
test('the grader keeps the Overall Comment open for a Missing student, as the rows do', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page, [{ ...TEST_ASSESSMENT, rubricId: '' }]);
  await page.addInitScript(cid => {
    localStorage.setItem('gb-statuses-' + cid, JSON.stringify({ 'stu-001:assess-001': 'NS' }));
  }, TEST_COURSE.id);
  await gotoApp(page, '/gradebook');
  await page.evaluate(cid => PageAssignments.openGrader(cid, 'assess-001', 'stu-001'), TEST_COURSE.id);
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-body')).toHaveClass(/is-locked/);
  const box = dialog.locator('.grdt-overall .grdt-note');
  expect(await box.evaluate(el => Number(getComputedStyle(el.closest('.grdt-overall')).opacity))).toBe(1);
  expect(await dialog.locator('.grdl-cards').evaluate(el => Number(getComputedStyle(el).opacity))).toBeLessThan(1);
  await box.click();
  await box.fill('Please hand this in by Friday.');
  await dialog.locator('.grader-student').click();
  expect(await page.evaluate(cid => getScoreComment(cid, 'stu-001', 'assess-001'), TEST_COURSE.id)).toBe(
    'Please hand this in by Friday.',
  );
});
