import { test, expect } from '@playwright/test';
import { quizzesWaiting } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The quiz card's fixes before it turns on (batches A and A2 of the Dec 5 QA), in Demo Mode with the quizCard switch
   on and grades held until Return: a dropped question lowers the quiz's total for everyone (12 of 13), on the card
   and in the Gradebook, and only a student's own Doesn't Count gives them a total of their own; the Undo goes once
   the grades are returned; Return names a student left out with an answer still to assess, on the Assignments page,
   the Gradebook and the phone; and a comment is kept a moment after the last key with the CPU slowed, while the
   teacher can keep typing. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const LEVELS = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';

async function demo(page) {
  // Grades the sample quizzes from the start: Demo Mode's one-time confirm and return of two of them is done.
  await quizzesWaiting(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true);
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
    font + ' font: a confirmed points score reads out of the quiz’s total for everyone, and Return ends the Undo',
    async ({ page }) => {
      await demo(page);
      await useFont(page, font);
      const card = await openCard(page, POINTS);
      await confirmAll(page, card);
      await expect(card).not.toContainText('NaN');
      // Question 3 is dropped for everyone (12 of 13, the piece's total, no total of Cece's own), and Question 5
      // doesn't count for Ines alone (11, her own).
      await expect(row(card, 'Cece Adeyemi').locator('.quiz-grade-fig')).toHaveText(/ \/ 12$/);
      expect(
        await page.evaluate(aid => {
          const a = getAssessments('sci8').find(x => x.id === aid);
          const cece = getStudents('sci8').find(st => st.firstName === 'Cece');
          return [a.maxPoints, pieceTotal(a), pointsOwnTotal('sci8', cece.id, a)];
        }, POINTS),
      ).toEqual([13, 12, null]);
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
      // The Gradebook reads the same total with no quiz open: Out of 12, and Ines's own 11.
      await page.goto('/gradebook');
      const head = page.locator('.gb-grid-colhead[data-aid="' + POINTS + '"]');
      await expect(head).toContainText('Out of 12');
      await expect(head).not.toContainText('Out of 13');
      const ines = await page.evaluate(() => getStudents('sci8').find(st => st.firstName === 'Ines').id);
      await expect(page.locator('td[data-sid="' + ines + '"][data-aid="' + POINTS + '"]')).toHaveAttribute(
        'aria-label',
        / out of 11\b/,
      );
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
