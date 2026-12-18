import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* A Return ends the Undo of the change it returned (the Assignments page's class list).

   Reported Dec 15 2026 in the review of the per-block Return. Set Unmarked to 10 / 10 shows a toast that offers Undo.
   With the toast still up, Return returned the 10; Undo then cleared the score and made the grade a draft again, while
   the student kept the 10 that was returned. Nothing was as it had been, and the Undo could not take the Return back.
   Now the Return closes the toast: what was returned stays as returned.

   Demo Mode's Science 8 (its Student Page is on and it returns grades When I Return Them), with a new 10-point
   piece. */

const AID = 'e2e-return-ends-undo';

test('scores filled in and then returned: the toast and its Undo go with the Return', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof getAssessments === 'function' &&
      getAssessments('sci8').length > 0 &&
      getReturnSettings('sci8').student_page === true,
    null,
    { timeout: 15000 },
  );
  await page.evaluate(aid => {
    const list = getAssessments('sci8');
    const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
    const piece = { id: aid, title: 'Regions Quiz', date: courseToday('sci8'), type: 'summative' };
    const points = {
      created: new Date().toISOString(),
      tagIds: lab.tagIds.slice(0, 1),
      scoreMode: 'points',
      maxPoints: 10,
    };
    saveAssessments('sci8', list.concat([{ ...piece, ...points }]));
  }, AID);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  const card = page.locator('#ac-' + AID);
  const input = card.locator('.ldg-row').first().locator('.gb-pts-input');
  await expect(input).toBeVisible();
  const sid = await input.getAttribute('data-sid');
  const now = () =>
    page.evaluate(
      ([aid, sid]) => {
        const row = getGradeReturn('sci8', sid, aid) || {};
        return {
          score: getPointsScore('sci8', sid, aid),
          state: GradeState.stateOf('sci8', sid, aid),
          draft: row.is_draft === true,
          studentHolds: row.returned_copy ? row.returned_copy.value : null,
        };
      },
      [AID, sid],
    );
  const toast = page.locator('#undo-toast');

  // Every unmarked student gets full marks, and the toast offers Undo.
  await card.locator('[data-action="confirmFillPoints"]').click();
  await page.locator('.confirm-overlay').getByRole('button', { name: 'Set to 10 / 10' }).click();
  await expect(toast).toContainText('Unmarked students set to 10 / 10');
  expect(await now()).toEqual({ score: 10, state: 'draft', draft: true, studentHolds: null });

  // Returned with the toast still up: the question is answered, and the toast goes with the Return.
  await card.locator('[data-action="returnDrafts"]').click();
  await page
    .locator('.confirm-overlay')
    .getByRole('button', { name: /^Return \d+ Graded$/ })
    .click();
  // Asked at once: left alone the toast closes by itself after five seconds.
  expect(await toast.count()).toBe(0);
  // What was returned is what the teacher has: no draft, and no older copy held for the student.
  expect(await now()).toEqual({ score: 10, state: 'returned', draft: false, studentHolds: null });
  await expect(card.locator('.ldg-row').first().locator('.gb-pts-input')).toHaveValue('10');
});
