/**
 * The phone's To Grade is the computer's, quizzes included, and a quiz's sheet says where it is graded (G8 fixes), in Demo
 * Mode with the quizCard switch on, and off.
 */
import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { sameClassOnAComputer } from './in-the-new-app.js';
import { quizCardOff } from './quiz-card-off.js';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const PLANT = 'sci8-quiz-plant-growth';

for (const on of [true, false]) {
  test('switch ' + (on ? 'on' : 'off') + ': the phone’s To Grade is the desktop’s', async ({ page }) => {
    await (on ? quizCardOn(page) : quizCardOff(page));
    // 7, Plant Growth's 18, the Growth Journal's 5 and Plant Words' three To Assess (quizTypes; the rest returned). With
    // the switch off, the 7: what the old computer app said (Dec 2026). The new one has no switch.
    const desk = on ? '33' : '7';
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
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
    const computer = await sameClassOnAComputer(page, '/dashboard');
    const toGrade = computer
      .getByRole('region', { name: 'Class at a Glance' })
      .getByRole('link', { name: / to grade, / });
    await expect(toGrade).toHaveAccessibleName(new RegExp(`^${desk} to grade, `));
    await computer.context().close();
  });
}
