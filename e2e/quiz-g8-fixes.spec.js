/**
 * What turning the quiz card on exposed (G8 fixes), in Demo Mode with the quizCard switch on, and the switch off:
 * - the Growth Journal (the Complete/Incomplete sample quiz) saves from its edit form;
 * - the phone's To Grade is the desktop's, quizzes included, and a quiz's sheet says where it is graded;
 * - under To Grade on Assignments a quiz's card lists only the students waiting;
 * - Assignments' To Grade badge follows Confirm and its Undo in the card;
 * - quiz stacks in the Inbox have the new-work dot and do not push the late Light Refraction Lab behind + N More.
 * The Inbox's fit runs in the page's font and in a wide one.
 */
import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { quizCardOff } from './quiz-card-off.js';
import { FONTS, useFont } from './wide-font.js';

test.use({ serviceWorkers: 'block' });

const JOURNAL = 'sci8-quiz-journal-check';
const PLANT = 'sci8-quiz-plant-growth';

async function demo(page, on) {
  await (on ? quizCardOn(page) : quizCardOff(page));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance-tograde .dash-glance-value').waitFor();
}

async function assignments(page) {
  await page.goto('/assignments?course=sci8');
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}

test('the Growth Journal, a Complete/Incomplete quiz, saves from its edit form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await demo(page, true);
  await assignments(page);
  await page.evaluate(
    aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(),
    JOURNAL,
  );
  await expect(page.locator('#af-scoremode')).toHaveValue('complete');
  await expect(page.locator('#quiz-why')).toHaveCount(0);
  await page.locator('#af-title').fill('Growth Journal Check-In 2');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#new-assess-form')).toBeHidden();
  expect(await page.evaluate(aid => getAssessments('sci8').find(a => a.id === aid).title, JOURNAL)).toBe(
    'Growth Journal Check-In 2',
  );
  // Still a quiz, with its questions.
  expect(await page.evaluate(aid => QuizData.get('sci8', aid).questions.length, JOURNAL)).toBe(3);
});

for (const on of [true, false]) {
  test('switch ' + (on ? 'on' : 'off') + ': the phone’s To Grade is the desktop’s', async ({ page }) => {
    await demo(page, on);
    const desk = await page.locator('.dash-glance-tograde .dash-glance-value').textContent();
    // 7, Plant Growth's 18, the Growth Journal's 5 and Plant Words' three To Assess (quizTypes; the rest returned).
    expect(desk).toBe(on ? '33' : '7');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/teacher-mobile/');
    await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('[data-val="tograde"] .m-seg-count')).toHaveText(desk);
    await expect(page.locator('.m-tab-item[data-tab="grade"] .m-tab-badge')).toHaveText(desk);
    const row = page.locator('#m-grade-list .m-tg-row[data-aid="' + PLANT + '"]');
    if (!on) return void (await expect(row).toBeHidden());
    await expect(row.locator('.m-tg-pill')).toHaveText('18 to Grade');
    await row.click();
    await expect(page.locator('#m-sheet-container .m-tg-menu-quiz')).toHaveText(
      '18 to grade. A quiz is graded in its card on Assignments, on a computer.',
    );
    await expect(page.locator('#m-sheet-container .m-tg-menu-item')).toHaveText(/Grade Everyone/);
  });
}

test('under To Grade, a quiz’s card lists only the students waiting', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await demo(page, true);
  await assignments(page);
  await page.locator('.atb-show [data-show="tograde"]').click();
  for (const [aid, n] of [
    [PLANT, 18],
    [JOURNAL, 5],
  ]) {
    const card = page.locator('#ac-' + aid);
    await card.locator('.assess-header').click();
    await expect(card.locator('.quiz-grade-list .quiz-grade-row')).toHaveCount(n);
  }
  // All again: the whole class.
  await page.locator('.atb-show [data-show="all"]').click();
  await expect(page.locator('#ac-' + PLANT + ' .quiz-grade-list .quiz-grade-row')).toHaveCount(
    await page.evaluate(() => getStudents('sci8').length),
  );
});

test('the To Grade badge follows Confirm in the card, and its Undo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await demo(page, true);
  await assignments(page);
  const badge = page.locator('.assess-tograde-n');
  await expect(badge).toHaveText('33');
  const card = page.locator('#ac-' + JOURNAL);
  await card.locator('.assess-header').click();
  await card.locator('[data-qg="confirm"]').click();
  await page.locator('#confirm-ok-btn').click();
  await expect(badge).toHaveText('28');
  await card.locator('[data-qg="undo"]').click();
  await expect(badge).toHaveText('33');
});

for (const font of FONTS) {
  test('Inbox, ' + font + ' font: quiz stacks have the dot and leave the late stack in view', async ({ page }) => {
    await demo(page, true);
    await page.evaluate(() => localStorage.setItem('fv-dash-inbox-seen:sci8', '2000-01-01T00:00:00.000Z'));
    for (const [w, h] of [
      [1366, 900],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await useFont(page, font);
      await page.evaluate(() => PageDashboard.render());
      const late = page.locator('.dash-inbox-stack-group:has(.dash-inbox-stack-late)');
      await expect(late).toHaveCount(1);
      await expect(late).toBeVisible();
      expect(await late.evaluate(g => g.style.visibility)).not.toBe('hidden');
      // Plant Growth and the Growth Journal, and Plant Words with its three To Assess (quizTypes, Dec 8 2026).
      const quiz = page.locator('.dash-inbox-stack-group:has([data-dash-inbox="stack-quiz"])');
      await expect(quiz).toHaveCount(3);
      await expect(quiz.locator('.dash-inbox-stack-dot')).toHaveCount(3);
    }
  });
}
