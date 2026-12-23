import { test, expect, handInPhoto, pieceCard, teacherReload } from '../helpers/student-page.js';
import { handedIn, makeCard, setupStudentClass, teacherRead } from '../helpers/student.js';

/**
 * Hand In and revisions, against the live server: the student hands in a photo on the real page (send-start, the
 * photo and its thumbnail uploaded to the bucket, send-finish), and the teacher's own read
 * (list_course_submissions) has it. Withdraw takes it back. Then Return for Revision, the student's Needs Revision
 * card, and Hand In Revision (revise-start, revise-finish): the flow that broke on Dec 10 2026, when the live
 * database refused the function's sign-in while every fake-server test passed.
 */

const TITLE = 'Cell Diagram';

test('Hand In a photo: the teacher has it; Withdraw: it is gone', async ({ page, openStudent }) => {
  const ctx = await setupStudentClass(page, 'handin', { titles: [TITLE] });
  const aid = ctx.pieces[TITLE];
  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);

  // Once the work is in, the page fetches its own thumbnail in the background (file-links, then the bucket).
  const thumb = s.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/storage/v1/object/sign/'));
  await handInPhoto(s, TITLE);
  const card = await pieceCard(s, TITLE);
  await expect(card.locator('.sp-band-sent .sp-flag')).toHaveText('Handed In');
  const subs = await handedIn(page, ctx, aid);
  expect(subs, 'the teacher has one piece of work').toHaveLength(1);
  expect(subs[0]).toMatchObject({ state: 'sent', sent_by: 'student', version: 1, on_paper: false });
  expect(subs[0].files, 'one page, with its thumbnail').toHaveLength(1);
  expect(subs[0].files[0].thumb_path).toBeTruthy();
  // Withdraw deletes the file, so pressing Withdraw before that fetch lands gets a 400 from the bucket in the
  // console, and `errors` below is not empty (Dec 15 2026).
  expect((await thumb).ok(), 'the thumbnail came back').toBe(true);

  await card.getByRole('button', { name: 'View or Change Work' }).click();
  await s.getByRole('button', { name: 'Withdraw' }).click();
  await s.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect((await pieceCard(s, TITLE)).getByRole('button', { name: 'Hand In Work' })).toBeVisible();
  expect(await handedIn(page, ctx, aid), 'withdrawn: the teacher has nothing').toEqual([]);
  expect(errors).toEqual([]);
});

test('Return for Revision: Needs Revision, Hand In Revision, the teacher has the new version', async ({
  page,
  openStudent,
}) => {
  const ctx = await setupStudentClass(page, 'revise', { titles: [TITLE] });
  const aid = ctx.pieces[TITLE];
  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);
  await handInPhoto(s, TITLE);

  // The teacher opens the class again, grades the work and returns it for revision.
  await teacherReload(page, ctx.courseId);
  const made = await page.evaluate(
    async ({ cid, sid, aid }) => {
      window.Grader.setLevel(cid, sid, aid, 'overall', 2, 0);
      return window.Grader.returnForRevision(
        cid,
        sid,
        aid,
        { what_to_fix: 'Label the nucleus and the cell wall.', revise_by: null, criterion_ids: [] },
        crypto.randomUUID(),
      );
    },
    { cid: ctx.courseId, sid: ctx.enrollmentId, aid },
  );
  expect(made.result, 'returned for revision: ' + JSON.stringify(made)).toBe('made');

  await s.reload();
  const card = await pieceCard(s, TITLE);
  await expect(card.locator('.sp-flag-revise')).toHaveText('Needs Revision');
  await expect(card).toContainText('Label the nucleus and the cell wall.');
  await handInPhoto(s, TITLE, 'Hand In Revision');

  const subs = await handedIn(page, ctx, aid);
  expect(
    subs.map(x => [x.version, x.state, x.sent_by]),
    'the first version and the revision',
  ).toEqual([
    [1, 'sent', 'student'],
    [2, 'sent', 'student'],
  ]);
  expect(subs[1].files).toHaveLength(1);
  const asked = (await teacherRead(page, 'list_course_feedback', ctx.courseId)).revisions.find(
    r => r.enrollment_id === ctx.enrollmentId && r.assessment_id === aid,
  );
  expect(asked, 'the teacher’s request').toBeTruthy();
  expect(asked.what_to_fix).toBe('Label the nucleus and the cell wall.');
  expect(errors).toEqual([]);
});
