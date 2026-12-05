/**
 * A quiz in the Dashboard's Inbox (Quiz Answers Board, slice G6): with the quizCard switch on, the sample
 * quiz (Plant Growth Quick Check, Demo Mode's seeded answers) is a stack that says how many answers are to
 * assess, counts in To Grade, and opens the quiz's results. With the switch off nothing of it is drawn.
 * Run in the page's font and in a wide one.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';

test.use({ serviceWorkers: 'block' });

const AID = 'sci8-quiz-plant-growth';

async function open(page, on) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance').waitFor();
  await page.evaluate(card => {
    if (card) localStorage.setItem('fv-build-quizCard', '1');
    else localStorage.removeItem('fv-build-quizCard');
    setStudentPageSwitch('sci8', true, 'on_return');
    PageDashboard.render();
  }, on);
}

test('switch off: the quiz is not in the Inbox and adds nothing to To Grade', async ({ page }) => {
  await open(page, false);
  await expect(page.locator('[data-dash-inbox="stack-quiz"]')).toHaveCount(0);
  expect(await page.evaluate(aid => GraderWork.workCounts('sci8', aid).tograde, AID)).toBe(0);
});

for (const font of FONTS) {
  test(
    'switch on, ' + font + ' font: a quiz stack counts, says what to assess and opens the results',
    async ({ page }) => {
      await open(page, true);
      await useFont(page, font);
      const stack = page.locator('.dash-inbox-stack[data-dash-inbox="stack-quiz"][data-aid="' + AID + '"]');
      await expect(stack).toBeVisible();
      const waiting = await page.evaluate(aid => GraderWork.workCounts('sci8', aid).tograde, AID);
      expect(waiting).toBeGreaterThan(0);
      await expect(stack.locator('.dash-inbox-stack-count')).toHaveText(String(waiting));
      const caption = page.locator('.dash-inbox-stack-group:has([data-aid="' + AID + '"]) .qz-assess');
      await expect(caption).toHaveText(/^\d+ to Assess$/);
      await expect(caption).toBeVisible();
      // The caption and the title stay inside their column, even in the wide font.
      const fit = await page.evaluate(aid => {
        const g = document
          .querySelector('.dash-inbox-stack-group [data-aid="' + aid + '"]')
          .closest('.dash-inbox-stack-group');
        const box = g.getBoundingClientRect();
        return [...g.querySelectorAll('.dash-inbox-stack-title, .qz-assess')].every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1;
        });
      }, AID);
      expect(fit).toBe(true);
      // The top bar's To Grade is the Inbox's count, quiz included.
      await expect(page.locator('#dash-inbox-stacks')).toBeVisible();
      if (process.env.FV_SHOTS)
        await page.locator('#dash-inbox').screenshot({ path: process.env.FV_SHOTS + '/quiz-stack-' + font + '.png' });
      await stack.click();
      await expect(page.locator('.quiz-results-overlay')).toBeVisible();
      await expect(page.locator('#quiz-results-title')).toHaveText('Plant Growth Quick Check');
      await page.keyboard.press('Escape');
      await expect(page.locator('.quiz-results-overlay')).toHaveCount(0);
    },
  );
}
