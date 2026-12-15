import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { quizCardOn, quizzesWaiting } from './demo-quizzes.js';
import { quizCardOff } from './quiz-card-off.js';
import { appBooted } from './app-booted.js';

/* A quiz graded in its own card on Assignments, By Student (Quiz Answers Board, slice G3), in Demo Mode with
   the quizCard switch on and the sample quizzes: Plant Growth Quick Check (by competencies), Measuring Growth
   Points Check (one Score, as a Letter class scores a quiz) and Growth Journal Check-In (Complete/Incomplete).
   The card line opens the grading in the card, not the results screen; a level picked saves at once; a Text
   answer's points and a comment (For the Student unless switched) are kept; Complete and Incomplete take the
   C and I keys. Run in the page's font and in a wide one. With the switch off the line opens the results. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const PLANT = 'sci8-quiz-plant-growth';
const POINTS = 'sci8-quiz-points-check';
const COMPLETE = 'sci8-quiz-journal-check';

async function demo(page, card) {
  // Grades the sample quizzes from the start: Demo Mode's one-time confirm and return of two of them is done.
  await (card ? quizzesWaiting(page) : quizCardOff(page));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => setStudentPageSwitch('sci8', true));
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
}

async function openCard(page, aid) {
  await page.locator('[data-action="openQuizResults"][data-aid="' + aid + '"]').click();
  await expect(page.locator('#ac-' + aid + ' .quiz-grade')).toBeVisible();
  return page.locator('#ac-' + aid + ' .quiz-grade');
}

const row = (card, name) => card.locator('.quiz-grade-row', { hasText: name });

test('switch off: the line opens the results screen, nothing is drawn in the card', async ({ page }) => {
  await demo(page, false);
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  await expect(page.locator('.quiz-results-overlay')).toBeVisible();
  await expect(page.locator('.quiz-grade')).toHaveCount(0);
});

for (const font of FONTS) {
  test(
    'switch on, ' + font + ' font: the line opens the grading in the card, and the results screen stays',
    async ({ page }) => {
      await demo(page, true);
      await useFont(page, font);
      const card = await openCard(page, PLANT);
      await expect(page.locator('.quiz-results-overlay')).toHaveCount(0);
      await expect(card.locator('.quiz-grade-row')).toHaveCount(27);
      await expect(card.locator('.quiz-grade-title')).toHaveText('Cece Adeyemi');
      // A suggestion is dashed and nothing is saved until it is picked or confirmed.
      await expect(card.locator('.rsg-level.is-suggested')).toHaveCount(3);
      await expect(card.locator('.rsg-level.active')).toHaveCount(0);
      // All three views are on (By Competency, slice G5).
      await expect(card.locator('.quiz-grade-views .seg-btn:disabled')).toHaveCount(0);
      // Everything fits the card, in either font.
      const fit = await page.evaluate(aid => {
        const panel = document.querySelector('#ac-' + aid + ' .quiz-grade-panel').getBoundingClientRect();
        return [
          ...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-head > *, #ac-' + aid + ' .quiz-grade-crit > *'),
        ]
          .filter(el => el.offsetParent)
          .every(el => {
            const r = el.getBoundingClientRect();
            return r.left >= panel.left - 1 && r.right <= panel.right + 1;
          });
      }, PLANT);
      expect(fit).toBe(true);
      if (process.env.FV_SHOTS)
        await page.locator('#ac-' + PLANT).screenshot({ path: process.env.FV_SHOTS + '/quiz-card-' + font + '.png' });
      // The results screen is still there, and closing it leaves the card as it was.
      await card.getByRole('button', { name: 'Results Screen' }).click();
      await expect(page.locator('.quiz-results-overlay')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.quiz-results-overlay')).toHaveCount(0);
      await expect(card).toBeVisible();
    },
  );
}

test('a level picked saves at once, and picked again it is taken away', async ({ page }) => {
  await demo(page, true);
  const card = await openCard(page, PLANT);
  const proficient = card.locator('.quiz-grade-crit').first().locator('.rsg-level.l3');
  await proficient.click();
  const cell = () =>
    page.evaluate(aid => {
      const st = getStudents('sci8').find(s => s.lastName === 'Adeyemi');
      return (getScores('sci8')[st.id] || [])
        .filter(e => e.assessmentId === aid)
        .map(e => Number(e.score))
        .filter(n => n > 0);
    }, PLANT);
  expect(await cell()).toEqual([3]);
  await expect(card.locator('.quiz-grade-crit').first().locator('.rsg-level.l3')).toHaveClass(/active/);
  await expect(card.locator('.quiz-grade-crit').first().locator('.rsg-level.l3')).toBeFocused();
  await card.locator('.quiz-grade-crit').first().locator('.rsg-level.l3').click();
  expect(await cell()).toEqual([]);
  await expect(card.locator('.rsg-level.is-suggested')).toHaveCount(3);
});

test('a Text answer’s points, and a comment that is For the Student until switched', async ({ page }) => {
  await demo(page, true);
  const card = await openCard(page, PLANT);
  await row(card, 'Noor Al-Rashid').click();
  // Numbered by the key, as By Question numbers it, whatever order Noor saw.
  await expect(card.locator('.quiz-grade-waitbar .quiz-grade-jump')).toHaveText('Assess Question 8');
  await card.locator('.quiz-grade-jump').click();
  const box = card.locator('.quiz-grade-ask .quiz-grade-pts-box');
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('');
  await box.fill('1.5');
  await box.press('Enter');
  await expect(card.locator('.quiz-grade-ask')).toHaveCount(0);
  await card.locator('.quiz-grade-title').click();
  // The competency now has a suggestion: no waiting bar.
  await expect(card.locator('.quiz-grade-waitbar')).toHaveCount(0);
  // A comment: default For the Student, kept after the page is drawn again; Escape leaves the box.
  const link = card.locator('[data-qg="comment"]').first();
  await link.click();
  const note = card.locator('.quiz-grade-note textarea');
  await expect(note).toBeFocused();
  await expect(card.locator('.quiz-grade-note .seg-btn[aria-pressed="true"]')).toHaveText('For the Student');
  await note.fill('Check the second table.');
  await note.press('Escape');
  await expect(link).toBeFocused();
  await card.getByRole('button', { name: 'Only Me' }).click();
  await expect(card.locator('.quiz-grade-note .seg-btn[aria-pressed="true"]')).toHaveText('Only Me');
  await page.reload();
  await page.waitForSelector('[data-action="showNewForm"]');
  const again = await openCard(page, PLANT);
  await row(again, 'Noor Al-Rashid').click();
  await expect(again.locator('.quiz-grade-note textarea')).toHaveValue('Check the second table.');
  await expect(again.locator('.quiz-grade-note .seg-btn[aria-pressed="true"]')).toHaveText('Only Me');
});

test('Next Student moves down the students who sent it', async ({ page }) => {
  await demo(page, true);
  const card = await openCard(page, PLANT);
  await expect(card.getByRole('button', { name: 'Previous Student' })).toBeDisabled();
  await card.getByRole('button', { name: 'Next Student' }).click();
  await expect(card.locator('.quiz-grade-title')).toHaveText('Noor Al-Rashid');
  await expect(card.getByRole('button', { name: 'Previous Student' })).toBeEnabled();
});

test('a points quiz has one Score, dashed, and Excused and Late', async ({ page }) => {
  await demo(page, true);
  const card = await openCard(page, POINTS);
  await expect(card.locator('.quiz-grade-scorebox.is-suggested')).toBeVisible();
  await expect(card.locator('.rsg-levels')).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'By Competency' })).toHaveCount(0);
  await card.locator('[data-qg="status"][data-status="EXC"]').click();
  await expect(card.locator('.quiz-grade-row').first()).toContainText('Excused');
  await card.locator('[data-qg="status"][data-status="EXC"]').click();
  await expect(card.locator('.quiz-grade-row').first()).not.toContainText('Excused');
});

test('Complete/Incomplete: the real buttons, a dashed suggestion, and the C and I keys', async ({ page }) => {
  await demo(page, true);
  const card = await openCard(page, COMPLETE);
  await expect(card.locator('.cmp-btn.is-suggested')).toHaveText('Complete');
  await card.locator('.quiz-grade-title').focus();
  await page.keyboard.press('i');
  const first = await page.evaluate(aid => {
    const st = getStudents('sci8').find(s => s.lastName === 'Adeyemi');
    return getCompletionMark('sci8', st.id, aid);
  }, COMPLETE);
  expect(first).toBe('incomplete');
  // It moved on to the next student who sent it.
  await expect(card.locator('.quiz-grade-title')).not.toHaveText('Cece Adeyemi');
});

test('the Inbox stack opens the quiz in its card', async ({ page }) => {
  // Wide enough for every stack: since G8 a quiz's stack never goes ahead of late work, so at 1440 Plant Growth is
  // behind + N More, after the late Light Refraction Lab (e2e/quiz-g8-fixes.spec.js has the order).
  await page.setViewportSize({ width: 1920, height: 950 });
  await quizCardOn(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance').waitFor();
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true, 'on_return');
    PageDashboard.render();
  });
  // The newest quiz waiting: since the quizTypes switch went on (Dec 8 2026) the seven samples of the other kinds
  // are newer than Plant Growth, which is behind + N More even at 1920.
  const stack = page.locator('.dash-inbox-stack[data-dash-inbox="stack-quiz"]').first();
  await expect(stack).toBeVisible();
  const aid = await stack.getAttribute('data-aid');
  await stack.click();
  await expect(page).toHaveURL(/\/assignments/);
  await expect(page.locator('#ac-' + aid + ' .quiz-grade')).toBeVisible();
});
