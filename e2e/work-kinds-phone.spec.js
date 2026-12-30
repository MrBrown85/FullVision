/**
 * The five kinds of work a piece takes, on the phone in Demo Mode (shared/data-work-kinds.ts; docs/status/
 * student-work-card.md; migrations/2026120205_work_kinds.sql): the page loads the rule and reads a piece by it.
 */
import { test, expect } from '@playwright/test';

const CID = 'sci8';
const LAB = 'sci8a1'; // Cell Microscope Lab: Students Send Photos

test.describe('the phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('loads the rule too, and reads a piece the same way', async ({ page }) => {
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
    const got = await page.evaluate(
      ({ CID, LAB }) => ({
        kinds: WorkKinds.of(getAssessmentStudentWork(CID, LAB)),
        any: WorkKinds.anyOn(WorkKinds.of(getAssessmentStudentWork(CID, LAB))),
      }),
      { CID, LAB },
    );
    expect(got.kinds).toEqual({ photos: true, files: false, writing: true, recording: false, link: false });
    expect(got.any).toBe(true);
  });
});
