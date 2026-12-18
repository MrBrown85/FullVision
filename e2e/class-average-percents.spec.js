import { test, expect } from '@playwright/test';
import {
  mockAuth,
  seedCourse,
  seedStudents,
  seedAssessments,
  gotoApp,
  TEST_ASSESSMENT,
  TEST_COURSE,
} from './helpers.js';

// A Letter class's Class Average is the mean of the percents in its cells, in the gradebook, on its card and in
// Class Results. Here 100% (a 4), 45% (a 1) and Missing (0%): 48%. Averaging the levels first gave 1.7, 57%.
const LAB = { ...TEST_ASSESSMENT, id: 'a-lab', title: 'Lab Report', tagIds: ['QAP'], scoreMode: 'proficiency' };

test('a Letter class averages the percents its cells show', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page, [LAB]);
  await gotoApp(page, '/gradebook');
  await page.evaluate(cid => {
    COURSES[cid].gradingSystem = 'letter';
    const config = getCourseConfig(cid);
    config.gradingScale = { ...getGradingScale(cid), percents: { ...BC_LETTER_BAND_PERCENTS } };
    _cache.courseConfigs[cid] = config;
    upsertScore(cid, 'stu-001', 'a-lab', 'QAP', 4, '2026-03-20', 'summative', '');
    upsertScore(cid, 'stu-002', 'a-lab', 'QAP', 1, '2026-03-20', 'summative', '');
    setAssignmentStatus(cid, 'stu-003', 'a-lab', 'NS');
    clearProfCache();
    PageGradebook.render();
  }, TEST_COURSE.id);

  const average = page.locator('.gb-avg-val').first();
  await expect(average).toHaveText('48%');
  await average.click();
  const stat = label => page.locator('.cr-stats').getByText(label, { exact: true }).locator('..');
  await expect(stat('Class Average')).toContainText('48%');
  await expect(stat('Median')).toContainText('45%');
  await expect(stat('Range')).toContainText('0–100%');
});
