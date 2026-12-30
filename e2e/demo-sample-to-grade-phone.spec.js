/**
 * Demo Mode's sample as it is, with work waiting (ruling 115, "Add one piece"): Light Refraction Lab in Science 8
 * (shared/seed-data.js). With Send Work on, and Demo Mode opened again, Maya's and Liv's work is a draft. The phone's
 * Grade tab reads its numbers from GraderWork, the one count, so it cannot disagree with it. Nothing in the sample is
 * changed by the test before it reads.
 */
import { test, expect } from '@playwright/test';
import { jumpTo } from './phone-jump.js';

const LIGHT = 'sci8a21'; // Light Refraction Lab
// Recordings and Keep Pages and .doc are on by default since Dec 1 2026, so Demo Mode also holds three recordings
// waiting on two more pieces (Plate Boundaries Explainer: two; The Conscription Crisis: one group's,
// shared/seed-recordings.ts) and an older Word file one student handed in as it is (shared/seed-kept-file.ts). The
// three are in the class's To Grade; the sample's 19 sent pieces of work are 23.
const WAITING = 3;
const SENT = 19 + WAITING + 1;
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

// The build switch and Send Work on, as Class Settings › Student Page turns them on.
const turnOn = () => {
  const cid = getActiveCourse();
  setStudentPageSwitch(cid, true, 'on_return');
  const work = getCourseSubmissions(cid);
  work.course.send_work = true;
  saveDemoStudentWork(cid, work);
};

// The one count, for the piece and the class.
const counts = LIGHT => {
  const cid = getActiveCourse();
  const c = GraderWork.workCounts(cid, LIGHT);
  return {
    cid,
    piece: { tograde: c.tograde, toreturn: c.toreturn, returned: c.returned, notin: c.notin, groups: c.groups },
    ids: c.ids,
    classToGrade: GraderWork.classWorkCounts(cid).tograde,
  };
};

test.describe('phone, 375 wide', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the Grade tab opens on To Grade, from the one count', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(n => getCourseSubmissions('sci8').submissions.length === n, SENT, {
      timeout: 15000,
    });
    await page.evaluate(turnOn);
    await page.reload();
    await page.waitForFunction(() => GradeState.draftsWaiting('sci8') === 2, null, { timeout: 15000 });
    const at = await page.evaluate(counts, LIGHT);
    // The phone has not read the groups asking yet, so its first count is the sample's own.
    expect(at.piece).toEqual({ tograde: 4, toreturn: 2, returned: 0, notin: 20, groups: 1 });
    expect(await page.evaluate(() => MGradePhotos.classToGrade('sci8'))).toBe(at.classToGrade);

    await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
    const seg = page.locator('.m-seg-btn[data-val="tograde"]');
    await expect(seg).toHaveClass(/m-seg-active/);
    await expect(seg.locator('.m-seg-count')).toHaveText(String(at.classToGrade));
    const row = page.locator('.m-tg-row[data-aid="' + LIGHT + '"]');
    await expect(row.locator('.m-tg-pill')).toHaveText(at.piece.tograde + ' to Grade');
    await expect(row.locator('.m-tg-notin')).toHaveText('16 Not In'); // once the phone has read the groups asking (20 before)
    await expect(page.locator('#m-grade-caught')).toBeHidden();
    await shot(page, 'Demo-sample-phone-to-grade-375');

    // The speed grader on the work waiting.
    await row.locator('[data-action="m-grade-row-menu"]').click();
    await page.locator('#m-sheet-container .m-tg-menu [data-only="tograde"]').click();
    await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
    // The bar names the card on screen; the progress line has a segment for each piece waiting.
    await expect(page.locator('#m-nav-bar-grade-swiper .m-nav-title-text')).not.toHaveText('');
    await expect(page.locator('#m-grade-progress .m-prog-seg')).toHaveCount(at.piece.tograde);
    // The pair comes first; the next is Ines, with her page.
    await jumpTo(page, 1);
    const card = page.locator('.m-swiper-card[data-sid="st11"]');
    await expect(card.locator('.m-work-page img').first()).toHaveAttribute(
      'src',
      /sample-work\/light-lab-ines-1\.jpg$/,
    );
    await page.waitForTimeout(400);
    await shot(page, 'Demo-sample-phone-speed-grader-375');
  });
});
