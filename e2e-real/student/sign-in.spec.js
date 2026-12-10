import { test, expect } from '../helpers/student-page.js';
import { makeCard, setupStudentClass } from '../helpers/student.js';

/**
 * Sign-in, against the live server: a card made as Make and Print makes one, its code and password typed into the
 * real sign-in screens, and the student's own assignments on Assignments, read through the student-submit function
 * from the database.
 */

test('a printed card opens the student’s page with their real assignments', async ({ page, openStudent }) => {
  const ctx = await setupStudentClass(page, 'signin', { titles: ['Cell Diagram', 'Lab Safety Quiz'] });
  const card = await makeCard(page, ctx.courseId, ctx.enrollmentId);

  const student = await openStudent(card, ctx.first);
  const s = student.page;
  await expect(s.locator('.sp-head-class')).toContainText('FV-PERSIST-TEST-stu-signin');
  const titles = s.locator('.sp-deck > .sp-piece .sp-piece-title');
  await expect.poll(async () => (await titles.allTextContents()).sort()).toEqual(['Cell Diagram', 'Lab Safety Quiz']);
  // The session is kept on the device; the card's code is not.
  const kept = await s.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(kept).toContain('fv-s-session');
  expect(kept).not.toContain(card.code.replace('-', ''));
  expect(student.errors).toEqual([]);
});
