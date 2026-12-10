import { test, expect, openTab } from '../helpers/student-page.js';
import { makeCard, setupStudentClass } from '../helpers/student.js';

/**
 * Feedback, against the live server: the teacher grades a piece with a comment and returns it (Grader.setLevel,
 * setOverallComment, returnGrades → return_work); the student finds it on My Learning on the real page (work,
 * feedback) and reads the result and the comment.
 */

const TITLE = 'Microscope Lab';
const COMMENT = 'Clear drawings — next time, write the magnification beside each one.';

test('a grade returned with a comment: the student reads the comment', async ({ page, openStudent }) => {
  const ctx = await setupStudentClass(page, 'feedback', { titles: [TITLE] });
  const aid = ctx.pieces[TITLE];
  const returned = await page.evaluate(
    async ({ cid, sid, aid, comment }) => {
      window.Grader.setLevel(cid, sid, aid, 'overall', 3, 0);
      window.Grader.setOverallComment(cid, sid, aid, comment);
      await window.waitForPendingSyncs(15_000);
      return window.Grader.returnGrades(cid, aid, [sid]);
    },
    { cid: ctx.courseId, sid: ctx.enrollmentId, aid, comment: COMMENT },
  );
  expect(returned.returned, 'one student returned').toBe(1);

  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);
  await openTab(s, 'learning');
  await s.locator('.sp-ml-row', { hasText: TITLE }).click();
  await expect(s.locator('.sp-fb-comment').locator('visible=true')).toHaveText(COMMENT);
  await expect(s.locator('.sp-fb-big').first()).toContainText('Proficient');
  expect(errors).toEqual([]);
});
