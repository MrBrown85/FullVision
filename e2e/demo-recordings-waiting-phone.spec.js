/**
 * Demo Mode with recordings waiting (docs/plans/audio-submissions-plan.md, slice D1), on the phone's Grade tab. Science 8
 * has two pieces that are not graded and take work: Plate Boundaries Explainer (Amara and Tyler each sent a recording) and
 * The Conscription Crisis (a group of eight with an eleven-part recording; Fatima recorded no part). Their numbers are
 * stated here.
 */
import { test, expect } from '@playwright/test';
import { dropSampleQuizzes } from './demo-quizzes.js';

const SOLO = 'sci8a22';
const GROUP = 'sci8a23';
const LIGHT = 'sci8a21';

async function open(page, flag, url = '/login.html?demo=1&student=1') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  await page.goto(url);
}

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the Grade tab says what waits', async ({ page }) => {
    await open(page, true, '/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => getCourseSubmissions('sci8').submissions.length === 23, null, { timeout: 15000 });
    // The phone counts the sample quizzes too since G8 (teacher-mobile/grade-quiz.ts): the work pieces alone, as here.
    await dropSampleQuizzes(page);
    await page.reload();
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
    await expect(page.locator('.m-seg-btn[data-val="tograde"] .m-seg-count')).toHaveText('7');
    await expect(page.locator('.m-tg-row[data-aid="' + SOLO + '"] .m-tg-pill')).toHaveText('2 to Grade');
    await expect(page.locator('.m-tg-row[data-aid="' + GROUP + '"] .m-tg-pill')).toHaveText('1 to Grade');
    await expect(page.locator('.m-tg-row[data-aid="' + LIGHT + '"] .m-tg-pill')).toHaveText('4 to Grade');
  });
});
