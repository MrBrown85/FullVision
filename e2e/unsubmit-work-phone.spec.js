/**
 * Unsubmit (was Delete Work; Nov 17 2026) on the phone's grading card: the teacher puts a student's piece back to not
 * handed in. Demo Mode, Science 8, Cell Microscope Lab, with the student page and Send Work on. The grade stays; the card
 * shows Add Work again, so a teacher who added a poor photo can add it again without a reload.
 */
import { test, expect } from '@playwright/test';
import { jumpTo } from './phone-jump.js';

const LAB = 'sci8a1';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

// Turn the student page and Send Work on for Science 8.
async function turnOn(page) {
  await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
  });
}

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('Unsubmit on the grading card: the sheet, then Add Work on the card', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    await turnOn(page);
    await page.reload();
    await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
    await page.locator('.m-seg-btn[data-val="all"]').click();
    await page.locator('#m-grade-list .m-tg-row[data-aid="' + LAB + '"]').click();
    await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
    await jumpTo(page, 'st2');
    const card = page.locator('.m-swiper-card[data-sid="st2"]');
    // Unsubmit is under ⋯.
    await page.locator('#m-nav-bar-grade-swiper .m-grade-more').click();
    const unsubmit = page.locator('#m-sheet-container .m-more-sheet [data-action="m-work-unsubmit"]');
    await expect(unsubmit).toHaveText('Unsubmit');
    await unsubmit.click();
    const sheet = page.locator('#m-sheet-container .m-confirm-sheet');
    await expect(sheet.locator('#m-confirm-title')).toHaveText('Unsubmit Noor’s Work?');
    await expect(sheet.locator('#m-confirm-text')).toContainText('Deleted photos can’t come back.');
    await expect(sheet.locator('.m-group-sheet-cancel')).toHaveText('Keep It');
    await shot(page, 'unsubmit-phone-375');
    await sheet.locator('.m-confirm-ok').click();
    await expect(card.locator('[data-action="m-add-work"]')).toBeVisible();
    await expect(card.locator('[data-action="m-work-unsubmit"]')).toHaveCount(0);
    expect(await page.evaluate(LAB => getStudentSubmission('sci8', 'st2', LAB), LAB)).toBeNull();
    expect(errors).toEqual([]);
  });
});
