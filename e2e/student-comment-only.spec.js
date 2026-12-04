import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK, TODAY, serve, fits, named, contrast } from './student-card-fake.js';
import { fakeStudentSubmit, sampleCard, samplePage, WORK } from '../tests/helpers/fake-student-submit.js';

/* A comment with no grade (docs/decisions/2026-12-03-comment-only-feedback.md), on a real card against the
   student-submit function's own handler: Science Fair Proposal came back with a comment and nothing else. The
   card stays on Coming Up with Hand In My Work and See Your Feedback; Your Feedback shows the comment under
   "No Grade Yet", with no Your Result. On a phone and a Chromebook; in WebKit too (e2e/webkit/student/). */

// Set COMMENT_ONLY_SHOTS to a folder to save a picture of the card and of Your Feedback.
const SHOTS = process.env.COMMENT_ONLY_SHOTS || '';
const COMMENT = 'Your question is testable. Say what you will measure, and how often.';

async function open(page) {
  const reply = samplePage(TODAY);
  const yesterday = new Date(Date.now() - 864e5).toISOString();
  reply.assessments = reply.assessments.map(a =>
    a.id === WORK.fair
      ? Object.assign({}, a, {
          returned_at: yesterday,
          grade: { v: 1, value: null, modifier: 0, comment: COMMENT, tags: {}, criteria: {}, checks: [] },
        })
      : a,
  );
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY, { page: reply })],
    sendWork: { [WORK.fair]: { students_send: 'photos_files', open: true } },
  });
  await serve(page, fn);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  return errors;
}

for (const [name, device] of [
  ['a phone', PHONE],
  ['a Chromebook', CHROMEBOOK],
]) {
  test.describe('on ' + name, () => {
    test.use(device);

    test('the card stays to do, and See Your Feedback opens the comment with No Grade Yet', async ({ page }) => {
      const errors = await open(page);
      const card = page.locator('.sp-piece', { hasText: 'Science Fair Proposal' }).locator('visible=true');
      await expect(card.getByRole('button', { name: 'Hand In My Work' })).toBeVisible();
      const see = card.getByRole('button', { name: 'See Your Feedback' });
      await expect(see).toBeVisible();
      await expect(see).toHaveClass(/sp-btn-tint/);
      await fits(page);
      await named(page);
      await contrast(page);
      if (SHOTS) await card.screenshot({ path: `${SHOTS}/card-${device === PHONE ? 'phone' : 'chromebook'}.png` });

      await see.click();
      await expect(page.getByRole('heading', { level: 1, name: 'Science Fair Proposal' })).toBeFocused();
      await expect(page.locator('.sp-fb-sub')).toHaveText('No Grade Yet');
      await expect(page.locator('.sp-fb-comment')).toHaveText(COMMENT);
      await expect(page.getByText('Your Result', { exact: true })).toHaveCount(0);
      await fits(page);
      await named(page);
      await contrast(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/feedback-${device === PHONE ? 'phone' : 'chromebook'}.png` });

      // Back to Assignments, where the card still is: the way back on a phone, Coming Up beside the list on a Chromebook.
      if (device === PHONE) await page.locator('.sp-fb-back').click();
      else await page.getByRole('button', { name: 'Coming Up 1' }).locator('visible=true').click();
      await expect(card.getByRole('button', { name: 'Hand In My Work' })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
