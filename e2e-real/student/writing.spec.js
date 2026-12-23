import { test, expect, pieceCard } from '../helpers/student-page.js';
import { handedIn, makeCard, setupStudentClass } from '../helpers/student.js';

/**
 * Write Your Work, against the live server: the student types in Write in FullVision, the draft is saved on the server
 * (writing-save; the page keeps none on the device, s/writing-drafts.ts), so it is still there after a reload; then
 * Hand In (writing-send), and the teacher's own reads (list_course_submissions, get_submission_writing) have the
 * writing.
 */

const TITLE = 'Plant Growth Proposal';
const LINE = 'I will grow beans in three kinds of light.';

async function checkAndHandIn(s) {
  const card = await pieceCard(s, TITLE);
  await card.getByRole('button', { name: 'Hand In Work' }).click();
  await expect(s.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}

test('typed work: the draft saves, survives a reload, and is handed in', async ({ page, openStudent }) => {
  const ctx = await setupStudentClass(page, 'writing', { titles: [TITLE] });
  const aid = ctx.pieces[TITLE];
  const { page: s, errors } = await openStudent(await makeCard(page, ctx.courseId, ctx.enrollmentId), ctx.first);

  await checkAndHandIn(s);
  await s.getByRole('button', { name: 'Write in FullVision' }).click();
  const sheet = s.getByRole('textbox', { name: 'Your writing' });
  await expect(sheet).toBeFocused();
  // The editor says Saved before anything is typed: wait for the server to answer the save of the whole line.
  const saved = s.waitForResponse(r => {
    const sent = r.request().postData() || '';
    return /\/functions\/v1\/student-submit/.test(r.url()) && sent.includes('"writing-save"') && sent.includes(LINE);
  });
  await s.keyboard.type(LINE);
  expect(await (await saved).json()).toMatchObject({ ok: true });
  await expect(s.locator('.sp-wr-status')).toHaveText('Saved');

  // A reload starts the page with nothing of the draft in memory: what comes back is the server's.
  await s.reload();
  await expect(s.locator('.sp-segment').first()).toBeVisible();
  await checkAndHandIn(s);
  const writing = s.getByRole('region', { name: 'Writing', exact: true });
  // One line of writing: the card shows it as its first line (cut short on the screen, whole in the page).
  await expect(writing.locator('.sp-wr-card-title')).toHaveText(LINE);

  await s.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(s.getByRole('heading', { name: 'Handed In' })).toBeVisible();

  const subs = await handedIn(page, ctx, aid);
  expect(subs).toHaveLength(1);
  expect(subs[0]).toMatchObject({ state: 'sent', sent_by: 'student', files: [] });
  expect(subs[0].writing).toMatchObject({ chars: LINE.length, start: LINE });
  const body = await page.evaluate(async id => {
    const r = await window._supabase.rpc('get_submission_writing', { p_submission_id: id });
    if (r.error) throw new Error('get_submission_writing: ' + r.error.message);
    return r.data;
  }, subs[0].id);
  expect(JSON.stringify(body.body), 'the writing the teacher opens').toContain(LINE);
  expect(errors).toEqual([]);
});
