import { test, expect } from '@playwright/test';

/* Return on the phone names a student left out with a quiz answer still to assess (batches A and A2 of the Dec 5 QA), in
   Demo Mode with the quizCard switch on and grades held until Return. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

test.describe('on the phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('Return N leaves out and names a student the class bundle says has an answer still to assess', async ({
    page,
  }) => {
    const QUIZ = 'sci8q12'; // Data Reading Quiz: points
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    const names = await page.evaluate(aid => {
      localStorage.setItem('fv-build-quizCard', '1');
      const cid = getActiveCourse();
      setStudentPageSwitch(cid, true, 'on_return');
      const ids = sortStudents(getStudents(cid), 'alpha').map(s => s.id);
      // What get_class_bundle's quiz_assessing gives (2026120507): the phone reads no quiz itself.
      const list = getAssessments(cid);
      list.find(a => a.id === aid).quizAssessing = [ids[1]];
      saveAssessments(cid, list);
      ids.slice(0, 2).forEach(sid => Grader.setPoints(cid, sid, aid, (getPointsScore(cid, sid, aid) || 0) + 1));
      return GradeState.draftNames(cid, ids.slice(0, 2));
    }, QUIZ);
    await page.reload();
    await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await page.locator('.m-seg-btn[data-val="toreturn"]').click();
    const quiz = page.locator('.m-to-return-row[data-aid="' + QUIZ + '"]');
    await expect(quiz.locator('.m-to-return-names')).toHaveText(names[0]);
    await quiz.locator('[data-action="m-grade-return-all"]').click();
    const sheet = page.locator('#m-sheet-container .m-confirm-sheet');
    await expect(sheet.locator('#m-confirm-text')).toHaveText(
      '1 draft: ' + names[0] + ' can’t see it yet. Not returned: ' + names[1] + ', with an answer still to assess.',
    );
    await sheet.locator('.m-confirm-ok').click();
    await expect(sheet).toHaveCount(0);
    expect(
      await page.evaluate(aid => {
        const cid = getActiveCourse();
        return sortStudents(getStudents(cid), 'alpha')
          .slice(0, 2)
          .map(s => GradeState.stateOf(cid, s.id, aid));
      }, QUIZ),
    ).toEqual(['returned', 'draft']);
  });
});
