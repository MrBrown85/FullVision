import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* A quiz graded in its own card: By Competency, Confirm with Undo, Update and Return, "· N Changed", Use It, the Undo
   after a group points change, and Record an Observation for These N (Quiz Answers Board, slice G5), in Demo Mode with
   the quizCard switch on. Run in the page's font and in a wide one. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const PLANT = 'sci8-quiz-plant-growth';

async function openCard(page, view) {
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
  if (view) await card.locator('[data-qq="view"][data-view="' + view + '"]').click();
  return card;
}

for (const font of FONTS) {
  test('By Competency, ' + font + ' font: every student, dashed suggestions, everything fits', async ({ page }) => {
    const card = await openCard(page, 'competency');
    await useFont(page, font);
    await expect(card.locator('.quiz-grade-table')).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-comp-' + font + '.png' });
    await expect(card.locator('.quiz-grade-views [aria-pressed="true"]')).toContainText('By Competency');
    expect(await card.locator('tbody tr').count()).toBeGreaterThanOrEqual(18);
    await expect(card.locator('.quiz-lv.is-suggested').first()).toBeVisible();
    expect(await card.innerText()).not.toContain('undefined');
    const fit = await page.evaluate(aid => {
      const box = document.querySelector('#ac-' + aid + ' .quiz-grade-table').getBoundingClientRect();
      return [...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-table thead th')].every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      });
    }, PLANT);
    expect(fit).toBe(true);
    // A name opens that student By Student.
    await card.locator('.quiz-name .quiz-rowbtn').first().click();
    await expect(card.locator('.quiz-grade-views [aria-pressed="true"]')).toContainText('By Student');
  });
}

test('Confirm asks with the count and offers Undo', async ({ page }) => {
  const card = await openCard(page);
  await card.locator('[data-qg="confirm"]').click();
  await expect(page.locator('.confirm-title')).toContainText(/^Confirm \d+ Level/);
  await page.locator('.confirm-cancel').click();
  await expect(card.locator('.quiz-undo')).toHaveCount(0);
  await card.locator('[data-qg="confirm"]').click();
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.quiz-undo')).toContainText(/levels? confirmed/);
  await card.locator('[data-qg="undo"]').click();
  await expect(card.locator('[data-qg="confirm"]')).toBeVisible();
});

test('a confirmed grade that moves reads Changed; Use It, Update, and Update and Return say what moves first', async ({
  page,
}) => {
  const card = await openCard(page);
  await card.locator('[data-qg="confirm"]').click();
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.quiz-undo')).toContainText('confirmed');
  // Give everyone full points on the first question that moves someone's level.
  await card.locator('[data-qq="view"][data-view="question"]').click();
  const count = await card.locator('.quiz-grade-row[data-qq="question"]').count();
  let moved = false;
  for (let i = 0; i < count && !moved; i++) {
    await card.locator('.quiz-grade-row[data-qq="question"]').nth(i).click();
    if (!(await card.getByRole('button', { name: 'Give Everyone Full Points' }).count())) continue;
    await card.getByRole('button', { name: 'Give Everyone Full Points' }).click();
    await page.locator('.confirm-ok').click();
    await card.locator('[data-qq="view"][data-view="student"]').click();
    moved = (await card.locator('[data-qu="update"]').count()) > 0;
    if (!moved) {
      await card.locator('[data-qq="view"][data-view="question"]').click();
      await card.locator('.quiz-grade-row[data-qq="question"]').nth(i).click();
      await card.getByRole('button', { name: 'Put It Back' }).click();
    }
  }
  expect(moved).toBe(true);
  // In a wide font the bar's buttons still sit inside the card.
  await useFont(page, 'wide');
  const barFits = await page.evaluate(aid => {
    const card = document.querySelector('#ac-' + aid + ' .quiz-grade').getBoundingClientRect();
    return [...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-bar-end > *')].every(el => {
      const r = el.getBoundingClientRect();
      return r.left >= card.left - 1 && r.right <= card.right + 1;
    });
  }, PLANT);
  expect(barFits).toBe(true);
  await useFont(page, 'page');
  // The card line says how many changed.
  await expect(page.locator('#ac-' + PLANT + ' .quiz-card-line')).toContainText(/\d+ Changed/);
  // "· N Changed" on the line filters the list.
  await page.locator('#ac-' + PLANT + ' .quiz-card-line').click();
  await expect(card.locator('.quiz-grade-only')).toContainText(/Changed Students?/);
  await card.locator('[data-qu="all"]').click();
  await expect(card.locator('.quiz-grade-only')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-update.png', fullPage: false });
  // A level that moved: Now …, Use It writes it, Undo puts it back.
  await card.locator('.quiz-grade-row[data-qg="student"]').first().click();
  const use = card.locator('[data-qu="use"]').first();
  if (await use.count()) {
    await expect(card.locator('.quiz-grade-now').first()).toContainText('Now ');
    await use.click();
    await expect(card.locator('.quiz-undo')).toContainText('updated');
    await card.locator('[data-qg="undo"]').click();
    await expect(card.locator('[data-qu="use"]').first()).toBeVisible();
  }
  // Update (and Return), asking first with every move.
  const update = card.locator('.quiz-grade-bar [data-qu="update"]');
  await expect(update).toContainText(/^Update (and Return )?\d+/);
  expect(await update.innerText()).not.toContain('undefined');
  await update.click();
  await expect(page.locator('.confirm-message')).toContainText(' to ');
  await page.locator('.confirm-cancel').click();
  await update.click();
  await page.locator('.confirm-ok').click();
  await expect(card.locator('.quiz-grade-said')).toContainText(/updated for \d+ students?/);
  await expect(card.locator('[data-qu="update"]')).toHaveCount(0);
  await expect(page.locator('#ac-' + PLANT + ' .quiz-card-line')).not.toContainText('Changed');
});

test('a group points change shows an Undo bar that puts the points back', async ({ page }) => {
  const card = await openCard(page, 'question');
  const row = card.locator('.qq-group:not(.is-right):not(.is-other)').first();
  const box = row.locator('[data-qq="typed"]');
  await box.fill('0.5');
  await box.press('Tab');
  await expect(card.locator('.qq-gundo')).toContainText(/of \d+(\.\d)? for all \d+ who wrote/);
  await card.locator('[data-qu="gundo"]').click();
  await expect(card.locator('.qq-gundo')).toHaveCount(0);
  await expect(card.locator('.qq-group', { hasText: 'Changed for This Answer' })).toHaveCount(0);
});

test('Record an Observation for These N: a dialog with the words filled in, focus kept, and a bar after', async ({
  page,
}) => {
  const card = await openCard(page, 'question');
  const row = card.locator('.qq-group:not(.is-other)').first();
  await row.locator('.qq-gn').click();
  const link = card.getByRole('button', { name: /^Record an Observation for These \d+$/ }).first();
  await link.click();
  const dialog = page.locator('.confirm-overlay');
  await expect(dialog.locator('textarea')).toBeFocused();
  await expect(dialog.locator('textarea')).toHaveValue(/^Question \d+ of .*: answered /);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(link).toBeFocused();
  await link.click();
  await dialog.getByRole('button', { name: /^Record for \d+ Students?$/ }).click();
  await expect(card.locator('.quiz-grade-said')).toContainText(/Observation recorded for \d+ students?/);
});
