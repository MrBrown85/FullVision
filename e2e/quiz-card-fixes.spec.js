import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';

/* The quiz card's fixes before it turns on (batch A of the Dec 5 QA), in Demo Mode with the quizCard switch on and
   grades held until Return: a confirmed points score reads out of each student's own total, the Undo goes once
   the grades are returned, Return names a student left out with an answer still to assess, and a comment is kept
   a moment after the last key with the CPU slowed, while the teacher can keep typing. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const LEVELS = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    localStorage.setItem('fv-build-quizCard', '1');
    setStudentPageSwitch('sci8', true);
    // Grades the sample quizzes from the start: Demo Mode's one-time confirm and return of two of them is done.
    localStorage.setItem('gb-demo-quiz-returned', '1');
    saveReturnSettings('sci8', { return_grades: 'on_return' });
  });
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
}

async function openCard(page, aid) {
  await page.locator('[data-action="openQuizResults"][data-aid="' + aid + '"]').click();
  await expect(page.locator('#ac-' + aid + ' .quiz-grade')).toBeVisible();
  return page.locator('#ac-' + aid + ' .quiz-grade');
}

const row = (card, name) => card.locator('.quiz-grade-row', { hasText: name });

async function confirmAll(page, card) {
  await card.locator('[data-qg="confirm"]').click();
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.quiz-undo')).toBeVisible();
}

for (const font of FONTS) {
  test(
    font + ' font: a confirmed points score reads out of the student’s own total, and Return ends the Undo',
    async ({ page }) => {
      await demo(page);
      await useFont(page, font);
      const card = await openCard(page, POINTS);
      await confirmAll(page, card);
      await expect(card).not.toContainText('NaN');
      // Question 3 is dropped for everyone (12 of 13), and Question 5 doesn't count for Ines (11).
      await expect(row(card, 'Cece Adeyemi').locator('.quiz-grade-fig')).toHaveText(/ \/ 12$/);
      await expect(row(card, 'Ines Larsen').locator('.quiz-grade-fig')).toHaveText(/ \/ 11$/);
      await row(card, 'Ines Larsen').click();
      await expect(card.locator('.quiz-grade-of')).toHaveText('/ 11');
      await expect(card.locator('.quiz-grade-scorebox')).not.toHaveClass(/is-suggested/);
      const fit = await page.evaluate(aid => {
        const panel = document.querySelector('#ac-' + aid + ' .quiz-grade-panel').getBoundingClientRect();
        return [...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-head > *, #ac-' + aid + ' .quiz-undo > *')]
          .filter(el => el.offsetParent)
          .every(el => {
            const r = el.getBoundingClientRect();
            return r.left >= panel.left - 1 && r.right <= panel.right + 1;
          });
      }, POINTS);
      expect(fit).toBe(true);
      await page.locator('[data-action="returnDrafts"][data-aid="' + POINTS + '"]').click();
      await page.locator('.confirm-ok').click();
      await expect(page.locator('[data-action="returnDrafts"][data-aid="' + POINTS + '"]')).toHaveCount(0);
      const again = await openCard(page, POINTS);
      await expect(again.locator('.quiz-grade-row').first()).toBeVisible();
      await expect(again.locator('.quiz-undo')).toHaveCount(0);
    },
  );
}

test('Return leaves out and names a student with an answer still to assess', async ({ page }) => {
  await demo(page);
  const card = await openCard(page, LEVELS);
  await confirmAll(page, card);
  // Mateo's Question 8 waits to be assessed: Confirm left him out, so a level is picked for him by hand.
  await row(card, 'Mateo Cruz').click();
  await card.locator('.quiz-grade-crit').first().locator('.rsg-level.l3').click();
  // The Gradebook's Return under the Competencies header names him the same way; Cancel returns nothing.
  await page.goto('/gradebook');
  await page.locator('[data-action="setView"][data-mode="detailed"]').click();
  await page.locator('.gb-return-drafts[data-aid="' + LEVELS + '"]').click();
  await expect(page.locator('.confirm-message')).toContainText('Not returned: Mateo, with an answer still to assess.');
  await page.locator('#confirm-cancel-btn').click();
  await page.goto('/assignments?course=sci8');
  await openCard(page, LEVELS);
  const back = page.locator('[data-action="returnDrafts"][data-aid="' + LEVELS + '"]');
  const n = Number((await back.textContent()).match(/\d+/)[0]);
  await back.click();
  await expect(page.locator('.confirm-message')).toContainText('Not returned: Mateo, with an answer still to assess.');
  await expect(page.locator('.confirm-ok')).toHaveText('Return ' + n + ' Graded');
  await page.locator('.confirm-ok').click();
  const left = await page.evaluate(aid => {
    const st = getStudents('sci8').find(s => s.firstName === 'Mateo');
    return GradeState.stateOf('sci8', st.id, aid) === GradeState.DRAFT;
  }, LEVELS);
  expect(left).toBe(true);
});

test('a comment is kept a moment after the last key, with the CPU slowed, and typing carries on', async ({ page }) => {
  await demo(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const card = await openCard(page, LEVELS);
  await row(card, 'Cece Adeyemi').click();
  await card.locator('[data-qg="comment"]').first().click();
  const note = card.locator('.quiz-grade-note textarea');
  await expect(note).toBeFocused();
  await note.pressSequentially('Look at');
  await page.waitForTimeout(1200);
  await note.pressSequentially(' the axis.');
  await expect(note).toBeFocused();
  await expect(note).toHaveValue('Look at the axis.');
  await page.waitForTimeout(1200);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // Never left: the page is loaded again with the box still focused.
  await page.reload();
  await page.waitForSelector('[data-action="showNewForm"]');
  const again = await openCard(page, LEVELS);
  await row(again, 'Cece Adeyemi').click();
  await expect(again.locator('.quiz-grade-note textarea')).toHaveValue('Look at the axis.');
});
