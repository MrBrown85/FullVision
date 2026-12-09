import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { quizCardOff } from './quiz-card-off.js';

/* Demo Mode with the quizCard switch on (Quiz Answers Board, batch D): most sample quizzes are already confirmed
   and returned, so To Grade is the class's 7 plus Plant Growth's 18 and the Growth Journal's 5, and, with quizTypes
   on (Dec 8 2026), the three Short Answers on Plant Words Check left To Assess: 33 (the other type samples arrive
   returned, U9). The Dashboard, the gradebook and Assignments say the same number. With the switch off it stays 7. */

test.use({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });

const dock = (page, name) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();

async function demo(page, on) {
  await (on ? quizCardOn(page) : quizCardOff(page));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('.dash-glance-tograde .dash-glance-value').waitFor();
}

for (const [on, total] of [
  [false, 7],
  [true, 33],
]) {
  test(
    'switch ' + (on ? 'on' : 'off') + ': To Grade is ' + total + ' on the Dashboard, gradebook and Assignments',
    async ({ page }) => {
      await demo(page, on);
      await expect(page.locator('.dash-glance-tograde .dash-glance-value')).toHaveText(String(total));
      await dock(page, 'Gradebook');
      await expect(page.locator('.atb-show [data-show="tograde"]').locator('.atb-badge')).toHaveText(String(total));
      await dock(page, 'Assignments');
      await expect(page.locator('.assess-tograde-n')).toHaveText(String(total));
    },
  );
}
