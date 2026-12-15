import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* A quiz graded in its own card, By Question (Quiz Answers Board, slice G4), in Demo Mode with the quizCard switch
   on: the same answer folded into one row, a row's points, Give Everyone Full Points and Drop This Question (each
   asks first), Change Points and Doesn't Count on one answer in By Student, the name card, the arrow keys, and the
   students lit in the class list. Run in the page's font and in a wide one. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const PLANT = 'sci8-quiz-plant-growth';

async function openQuestions(page) {
  await quizCardOn(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true);
  });
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  const card = page.locator('#ac-' + PLANT + ' .quiz-grade');
  await expect(card).toBeVisible();
  await card.locator('[data-qq="view"][data-view="question"]').click();
  await expect(card.locator('.qq-groups')).toBeVisible();
  return card;
}

for (const font of FONTS) {
  test('By Question, ' + font + ' font: folded rows, the name card, and everything fits the card', async ({ page }) => {
    const card = await openQuestions(page);
    await useFont(page, font);
    await expect(card.locator('.quiz-grade-row[data-qq="question"]')).toHaveCount(10);
    await expect(card.locator('.quiz-grade-title')).toContainText('Question 1');
    expect(await card.innerText()).not.toContain('undefined');
    // The right answers are one row, and the students who gave each answer add up to the class.
    await expect(card.locator('.qq-group.is-right')).toHaveCount(1);
    const counts = await card.locator('.qq-gn').allTextContents();
    expect(counts.map(t => parseInt(t, 10)).reduce((a, b) => a + b, 0)).toBe(18);
    // Pointing at a count shows who gave it.
    await card.locator('.qq-gn').last().hover();
    await expect(card.locator('.qq-peek').last()).toBeVisible();
    const fit = await page.evaluate(aid => {
      const panel = document.querySelector('#ac-' + aid + ' .quiz-grade-panel').getBoundingClientRect();
      return [...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-head > *, #ac-' + aid + ' .qq-group > *')]
        .filter(el => el.offsetParent && !el.classList.contains('qq-peek') && !el.closest('.qq-peek'))
        .every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= panel.left - 1 && r.right <= panel.right + 1;
        });
    }, PLANT);
    expect(fit).toBe(true);
  });
}

test('pointing at a row lights its students in the class list', async ({ page }) => {
  const card = await openQuestions(page);
  await card.locator('.qq-group').first().hover();
  await expect(page.locator('#gb-roster-list .student-row.is-lit').first()).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(page.locator('#gb-roster-list .student-row.is-lit')).toHaveCount(0);
});

test('arrow keys move down the questions, and Next Question steps', async ({ page }) => {
  const card = await openQuestions(page);
  await card.locator('.quiz-grade-row[data-qq="question"]').first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(card.locator('.quiz-grade-title')).toContainText('Question 2');
  await card.getByRole('button', { name: 'Next Question' }).click();
  await expect(card.locator('.quiz-grade-title')).toContainText('Question 3');
});

test('Give Everyone Full Points asks first, shows Put It Back, and Drop This Question warns', async ({ page }) => {
  const card = await openQuestions(page);
  await card.getByRole('button', { name: 'Give Everyone Full Points' }).click();
  await expect(page.locator('.confirm-overlay')).toBeVisible();
  await page.locator('.confirm-cancel').click();
  await expect(card.locator('.qq-state')).toHaveCount(0);
  await card.getByRole('button', { name: 'Give Everyone Full Points' }).click();
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.qq-state')).toContainText('Full Points for Everyone');
  // Which answer was right still shows: the key's answer reads Right, every other Not Right.
  await expect(card.locator('.qq-group').first().locator('.quiz-mk')).toHaveAttribute('aria-label', 'Right');
  await expect(card.locator('.qq-group').nth(1).locator('.quiz-mk')).toHaveAttribute('aria-label', 'Not Right');
  await card.getByRole('button', { name: 'Put It Back' }).click();
  await expect(card.locator('.qq-state')).toHaveCount(0);
  await card.getByRole('button', { name: 'Drop This Question' }).click();
  await expect(page.locator('.confirm-message')).toContainText('It counts for no one');
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.qq-state')).toContainText('Dropped for Everyone');
  await card.getByRole('button', { name: 'Put It Back' }).click();
  await expect(card.locator('.qq-state')).toHaveCount(0);
});

test('a row’s points are saved for everyone who gave the answer, and Back to the Key takes them back', async ({
  page,
}) => {
  const card = await openQuestions(page);
  const row = card.locator('.qq-group:not(.is-right):not(.is-other)').first();
  const box = row.locator('[data-qq="typed"]');
  await box.fill('0.5');
  await box.press('Tab');
  await expect(card.locator('.qq-group', { hasText: 'Changed for This Answer' }).first()).toBeVisible();
  await card.getByRole('button', { name: 'Back to the Key' }).first().click();
  await expect(card.locator('.qq-group', { hasText: 'Changed for This Answer' })).toHaveCount(0);
});

test('By Student: Change Points and Doesn’t Count on one answer', async ({ page }) => {
  const card = await openQuestions(page);
  await card.locator('[data-qq="view"][data-view="student"]').click();
  const ans = card.locator('.quiz-ans').first();
  await ans.hover();
  await ans.getByRole('button', { name: 'Change Points' }).click();
  // The first answer is Question 1, right and worth 1 point: Change Points takes half a point off.
  await ans.locator('[data-qq="cpts"][data-by="-0.5"]').click();
  await expect(ans.getByRole('button', { name: 'Back to the Key' })).toBeVisible();
  await ans.getByRole('button', { name: 'Back to the Key' }).click();
  await ans.hover();
  await ans.getByRole('button', { name: /Doesn’t Count for/ }).click();
  await expect(card.locator('.quiz-ans').first().locator('.quiz-tag')).toContainText('Doesn’t Count');
  await card
    .locator('.quiz-ans')
    .first()
    .getByRole('button', { name: /Count It for/ })
    .click();
  await expect(card.locator('.quiz-ans .quiz-tag', { hasText: 'Doesn’t Count' })).toHaveCount(0);
});
