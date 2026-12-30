import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';

/* Work scored on its competencies (Step 4 group 3 #24, Colin 2026-11-03): each tagged competency Emerging to Extending,
   with + and −, and no rubric, on the phone's grading card. Demo Mode, Science 8. */
test.beforeEach(({ page }) => demoStudentPageOff(page));

test.use({ viewport: { width: 1440, height: 900 } });

// The student's levels as calc.js has them.
function levels(page, sid) {
  return page.evaluate(
    s => ({
      qp1: getSectionProficiency('sci8', s, 'QP1'),
      overall: getOverallProficiency('sci8', s),
    }),
    sid,
  );
}

function tagScore(page, aid, sid, tid) {
  return page.evaluate(
    ([a, s, t]) => {
      const e = (getScores('sci8')[s] || []).find(x => x.assessmentId === a && x.tagId === t);
      return e ? { score: e.score, mod: e.mod || 0 } : null;
    },
    [aid, sid, tid],
  );
}

test('scored on the phone, a competency row per tag', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const aid = await page.evaluate(() => {
    const list = getAssessments('sci8');
    const a = {
      id: 'e2e-competencies',
      title: 'Phone Competency Check',
      date: courseToday('sci8'),
      dateAssigned: courseToday('sci8'),
      type: 'summative',
      tagIds: ['QP1', 'QP2'],
      categoryId: 'sci8-cat-labs',
      created: new Date().toISOString(),
    };
    saveAssessments('sci8', list.concat([a]));
    return a.id;
  });
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('text=Phone Competency Check').first().click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  const card = page.locator('.m-swiper-card').first();
  const sid = await card.getAttribute('data-sid');
  const before = await levels(page, sid);
  await card.locator('.m-score-btn[data-tid="QP1"][data-score="1"]').click();
  await expect.poll(() => tagScore(page, aid, sid, 'QP1')).toEqual({ score: 1, mod: 0 });
  const after = await levels(page, sid);
  expect(after.qp1).toBeLessThan(before.qp1);
  expect(after.overall).toBeLessThan(before.overall);
});
