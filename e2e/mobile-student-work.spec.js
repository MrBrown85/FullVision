/**
 * The phone's Grade tab with student work (S7-F1, S7-F2): To Grade first,
 * the row menu, All Caught Up, the filter that applies as you tap, and the
 * speed grader with the work's pages, the pinned strip and only the work
 * waiting. Demo Mode, Science 8, on the sample work of Cell Microscope Lab
 * (shared/seed-data.js), at 375 x 812.
 *
 * The sample grades every piece, so nothing waits to grade until a test
 * clears a student's grade; with the build switch off the phone is as it
 * was and none of this is drawn.
 */
import { test, expect } from '@playwright/test';
import { dropSampleQuizzes } from './demo-quizzes.js';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { jumpTo } from './phone-jump.js';

test.beforeEach(({ page }) => demoStudentPageOff(page));

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const LAB = 'sci8a1'; // Cell Microscope Lab: Students Send Photos
const SHOTS = process.env.FV_SHOTS || '';

async function openPhone(page, { on = true, clear = [] } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(
    async ({ on, clear, LAB }) => {
      const cid = getActiveCourse();
      // Clear the grades first, with the switch off: no draft is made.
      const a = getAssessments(cid).find(x => x.id === LAB);
      // Clear the grades of the students named, so their work waits.
      // The sample Lab has every grade returned; the students who sent nothing
      // get theirs taken off too, so they are Not In (GraderWork's count).
      const sentNothing = getStudents(cid)
        .map(s => s.id)
        .filter(sid => !getStudentSubmission(cid, sid, LAB) && clear.indexOf(sid) < 0);
      clear.concat(sentNothing).forEach(sid => {
        const keys = [...new Set((getScores(cid)[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
        Grader.setOverallComment(cid, sid, LAB, '');
        getRubricCheckIds(cid, sid, LAB).forEach(id => Grader.setTick(cid, sid, LAB, id, false));
        if (keys.length) Grader.clearScore(cid, getScores(cid), sid, a, keys);
      });
      // The sample's Light Refraction Lab has work waiting too (ruling 115):
      // it gets an Overall Comment here, with the switch off (no draft), so
      // only this test's own work waits.
      // The groups asking and the two pieces with recordings waiting, which Demo Mode holds since recordings and Work
      // Together went on by default (Dec 1 2026), are set aside the same way: No to the groups, a comment on the work.
      for (const piece of await TeamRequests.asking(cid))
        for (const g of piece.groups) await TeamRequests.answer(cid, piece.assessmentId, g.id, 'no', g.askedAt);
      getStudents(cid).forEach(s => {
        ['sci8a21', 'sci8a22', 'sci8a23'].forEach(aid => {
          if (groupWorkIn(cid, s.id, aid)) Grader.setOverallComment(cid, s.id, aid, 'Seen.');
        });
      });
      if (on) {
        setStudentPageSwitch(cid, true, 'on_return');
        // Send Work, as Class Settings › Student Page turns it on.
        const work = getCourseSubmissions(cid);
        work.course.send_work = true;
        saveDemoStudentWork(cid, work);
      }
    },
    { on, clear, LAB },
  );
  // The phone counts the sample quizzes in To Grade since G8 (teacher-mobile/grade-quiz.js); they have their own specs.
  await dropSampleQuizzes(page);
  await page.reload();
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
}

async function openGradeTab(page) {
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
}

const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

test('with the build switch off, the Grade tab opens on Recent and shows no work', async ({ page }) => {
  await openPhone(page, { on: false, clear: ['st2'] });
  await openGradeTab(page);
  await expect(page.locator('.m-seg-btn[data-val="recent"]')).toHaveClass(/m-seg-active/);
  await expect(page.locator('.m-seg-btn[data-val="tograde"]')).toHaveCount(0);
  // The rows carry no counts, no ⋯ and no All Caught Up.
  await expect(page.locator('.m-tg-pill, .m-tg-notin, .m-tg-more, #m-grade-caught')).toHaveCount(0);
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + LAB + '"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  await expect(page.locator('.m-work')).toHaveCount(0);
});

test('nothing waiting: All Caught Up, and See All Assessments', async ({ page }) => {
  await openPhone(page);
  await openGradeTab(page);
  await expect(page.locator('.m-seg-btn[data-val="tograde"]')).toHaveClass(/m-seg-active/);
  await expect(page.locator('#m-grade-caught')).toBeVisible();
  await expect(page.locator('#m-grade-caught')).toContainText('All Caught Up');
  await expect(page.locator('#m-grade-caught')).toContainText('Nothing is waiting to grade in Science 8.');
  await shot(page, 'S7-F1-all-caught-up');
  await page.locator('#m-grade-caught [data-val="all"]').click();
  await expect(page.locator('#m-grade-caught')).toBeHidden();
  await expect(page.locator('.m-tg-row[data-aid="' + LAB + '"]')).toBeVisible();
});

test('To Grade first, the row menu, and grading only the work waiting', async ({ page }) => {
  await openPhone(page, { clear: ['st2', 'st3'] });
  await openGradeTab(page);
  const seg = page.locator('.m-seg-btn[data-val="tograde"]');
  await expect(seg).toContainText('To Grade');
  await expect(seg.locator('.m-seg-count')).toHaveText('2');
  const row = page.locator('.m-tg-row[data-aid="' + LAB + '"]');
  await expect(row).toBeVisible();
  await expect(row.locator('.m-tg-pill')).toHaveText('2 to Grade');
  await expect(row.locator('.m-tg-notin')).toContainText('Not In');
  await shot(page, 'S7-F1-to-grade-first');

  await row.locator('[data-action="m-grade-row-menu"]').click();
  const menu = page.locator('#m-sheet-container .m-tg-menu');
  await expect(menu).toContainText('Grade the 2 Waiting');
  await expect(menu).toContainText('Starts with Noor Al-Rashid');
  await expect(menu).toContainText('Grade Everyone');
  await shot(page, 'S7-F1-row-menu');
  await menu.locator('[data-only="tograde"]').click();

  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  await expect(page.locator('#m-grade-progress .m-prog-seg')).toHaveCount(2);
  const card = page.locator('.m-swiper-card').first();
  await expect(card.locator('.m-work-note')).toHaveText('Page 2 has my answers.');
  await expect(card.locator('.m-work-page img').first()).toHaveAttribute('src', /sample-work\/cell-lab-noor-1\.jpg$/);
  await expect(card.locator('.m-work-count')).toHaveText('1 of 2');
  await page.waitForTimeout(400);
  await shot(page, 'S7-F2-speed-grader-photos');

  // Scrolled: the pages pin as a strip at the top of the card.
  await card.evaluate(c => (c.scrollTop = c.scrollHeight));
  await expect(card.locator('.m-work-pin')).toHaveClass(/is-on/);
  await expect(card.locator('.m-work-pin-btn')).toBeVisible();
  await expect(card.locator('.m-work-pin-btn')).toHaveAttribute('aria-label', 'Show Noor’s photos');
  await shot(page, 'S7-F2-photo-pinned');
  await card.locator('.m-work-pin-btn').click();
  await expect(card.locator('.m-work-pin')).not.toHaveClass(/is-on/);

  // Full Screen: every page, on a black page, with one bar of marks under it.
  await card.locator('.m-work-full').click();
  await expect(page.locator('#m-reader .m-reader-page')).toHaveCount(2);
  await expect(page.locator('#m-reader .m-reader-page').first()).toHaveAttribute(
    'src',
    /sample-work\/cell-lab-noor-1\.jpg$/,
  );
  await expect(page.locator('#m-reader .m-reader-bar')).toBeVisible();
  await page.locator('#m-reader [data-action="m-reader-close"]').click();
  await expect(page.locator('#m-reader')).toHaveCount(0);
});

test('the grader fills the card on screen and its neighbours, the rest when reached', async ({ page }) => {
  await openPhone(page);
  await openGradeTab(page);
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + LAB + '"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  const cards = page.locator('.m-swiper-card');
  const withWork = await cards.evaluateAll(els =>
    els.map((c, i) => (c.querySelector('.m-work-page img') ? i : -1)).filter(i => i >= 0),
  );
  const far = withWork.find(i => i > 2);
  expect(far).toBeGreaterThan(2);
  const strip = i => cards.nth(i).locator('.m-work-page img').first();
  const fullPage = /sample-work\/[a-z-]+-\d\.jpg$/;
  await expect(strip(withWork[0])).toHaveAttribute('src', fullPage);
  await expect(strip(far)).not.toHaveAttribute('src', /./);
  await jumpTo(page, far);
  await expect(strip(far)).toHaveAttribute('src', fullPage);
});

test('the card on screen shows full pages in its strip once loaded, as sharp as before', async ({ page }) => {
  await openPhone(page, { clear: ['st2', 'st3'] });
  await openGradeTab(page);
  await page.locator('.m-tg-row[data-aid="' + LAB + '"] [data-action="m-grade-row-menu"]').click();
  await page.locator('#m-sheet-container .m-tg-menu [data-only="tograde"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  const imgs = page.locator('.m-swiper-card').first().locator('.m-work-page img');
  await expect(imgs).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(imgs.nth(i)).toHaveAttribute('src', /sample-work\/cell-lab-noor-\d\.jpg$/);
    // The page itself (900 px wide), not the 150 px thumbnail, drawn about 340 px wide.
    await expect.poll(() => imgs.nth(i).evaluate(img => img.complete && img.naturalWidth)).toBe(900);
  }
  // The pinned strip keeps its thumbnails.
  await expect(page.locator('.m-swiper-card').first().locator('.m-work-pin img').first()).toHaveAttribute(
    'src',
    /-thumb\.jpg$/,
  );
});

test('the filter applies as you tap', async ({ page }) => {
  await openPhone(page, { clear: ['st2'] });
  await openGradeTab(page);
  await page.locator('.m-seg-btn[data-val="all"]').click();
  const total = await page.evaluate(() => getAssessments(getActiveCourse()).length);
  await page.locator('[data-action="m-grade-filter-open"]').click();
  const sheet = page.locator('#m-sheet-container .m-live-filter');
  await sheet.locator('[data-kind="gradedStatus"][data-val="has-ungraded"]').click();
  // The list under the sheet changes at once.
  const shown = await page.locator('#m-grade-list .m-tg-row:visible').count();
  expect(shown).toBeLessThanOrEqual(total);
  await expect(sheet.locator('[data-val="has-ungraded"]')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300); // the chip's colour fades in
  await shot(page, 'S7-F1-filter-live');
  // Tapped again, it lets go.
  await sheet.locator('[data-val="has-ungraded"]').click();
  await sheet.locator('[data-action="m-grade-filter-done"]').click();
  await expect(sheet).toHaveCount(0);
});
