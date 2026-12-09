/**
 * A quiz in the Dashboard's Inbox (Quiz Answers Board, slice G6): with the quizCard switch on, the sample
 * quiz (Plant Growth Quick Check, Demo Mode's seeded answers) is a stack that says how many answers are to
 * assess, counts in To Grade, and opens the quiz's results. With the switch off nothing of it is drawn.
 * Run in the page's font and in a wide one.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { quizCardOn } from './demo-quizzes.js';
import { quizCardOff } from './quiz-card-off.js';

// Wide enough for every stack: since G8 a quiz's stack never goes ahead of late work, so at 1280 Plant Growth is behind
// + N More, after the late Light Refraction Lab (e2e/quiz-g8-fixes.spec.js has the order).
test.use({ serviceWorkers: 'block', viewport: { width: 1920, height: 950 } });

const AID = 'sci8-quiz-plant-growth';

async function open(page, on) {
  await (on ? quizCardOn(page) : quizCardOff(page));
  // Plant Growth, the sample with answers to assess, is behind + N More even at 1920 once the seven newer quizTypes
  // samples (Dec 8 2026) are in the Inbox: this spec of its stack turns quizTypes off on the device, as a teacher can.
  await page.addInitScript(() => localStorage.setItem('fv-build-quizTypes', '0'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance').waitFor();
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true, 'on_return');
    PageDashboard.render();
  });
}

test('switch off: the quiz is not in the Inbox and adds nothing to To Grade', async ({ page }) => {
  await open(page, false);
  await expect(page.locator('[data-dash-inbox="stack-quiz"]')).toHaveCount(0);
  expect(await page.evaluate(aid => GraderWork.workCounts('sci8', aid).tograde, AID)).toBe(0);
});

for (const font of FONTS) {
  test(
    'switch on, ' + font + ' font: a quiz stack counts, says what to assess and opens it in its card',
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
      await expect(page).toHaveURL(/\/assignments/);
      await expect(page.locator('#ac-' + AID + ' .quiz-grade')).toBeVisible();
      await expect(page.locator('.quiz-results-overlay')).toHaveCount(0);
    },
  );
}
