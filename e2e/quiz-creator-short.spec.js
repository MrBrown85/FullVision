import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Short Answer (Quiz Answers Board, Stage 4, slice T1), behind the quizTypes build switch, in
   Demo Mode's sample quiz: accepted answers, Spelling, Other Answers and Test an Answer, and that it fits at 1280
   and 769 in the page's font and a wide one. The student's side: e2e/quiz-short-answer.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

async function teacherDemo(page) {
  // The switches before the first page, so Demo Mode's class is made with the sample quiz.
  await page.addInitScript(() =>
    ['quizzes', 'quizCreator2', 'quizTypes'].forEach(f => localStorage.setItem('fv-build-' + f, '1')),
  );
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => setStudentPageSwitch('sci8', true));
  await page.goto('/assignments?course=sci8');
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}

test.describe('the Quiz Creator’s Short Answer', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('accepted answers, Spelling, Other Answers and Test an Answer, fitting at 1280 and 769 in both fonts', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await page.evaluate(() =>
      document.querySelector('[data-action="editAssess"][data-aid="sci8-quiz-plant-words"]').click(),
    );
    await expect(page.locator('.qz')).toBeVisible();
    await page.locator('.quiz-row').first().click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Short Answer');
    await expect(open.locator('[data-quiz-f="accepted"]')).toHaveValue('chlorophyll');
    await open.locator('[data-qc="addAnswer"]').click();
    await expect(open.locator('[data-quiz-f="accepted"]').nth(1)).toBeFocused();
    await page.keyboard.type('chlorophyl');
    await expect(open.locator('.qz-rule-val')).toHaveText('Ignores Capitals and Extra Spaces');
    await open.locator('[data-qc="spelling"]').click();
    await expect(open.locator('[data-qc="spell"]')).toHaveCount(3);
    // The Types2 board's sizes: Spelling's switch rows are 36px with a 4px gap (40px apart) and 4px under the last;
    // Add Accepted Answer is 32px.
    const [heights, gap, under] = await page.evaluate(() => {
      const body = document.querySelector('.qz-rule-body');
      const css = getComputedStyle(body);
      return [
        [
          ...Array.from(body.querySelectorAll('.qz-line'), el => el.getBoundingClientRect().height),
          document.querySelector('.qz-ans-add').getBoundingClientRect().height,
        ],
        css.rowGap,
        css.marginBottom,
      ];
    });
    expect(heights).toEqual([36, 36, 36, 32]);
    expect([gap, under]).toEqual(['4px', '4px']);
    await open.locator('.qz-test').fill('Chlorophyl');
    await expect(open.locator('.qz-try-result')).toHaveText('Right');
    await open.locator('.qz-test').fill('chloroplast');
    await expect(open.locator('.qz-try-result')).toHaveText('To Assess');
    await expect(open.locator('.qz-test')).toBeFocused();
    // The Spelling words are the page's text colour, never a grey hint.
    const [said, body] = await page.evaluate(() => [
      getComputedStyle(document.querySelector('.qz-rule-val')).color,
      getComputedStyle(document.querySelector('.qz-rule-row .qz-line-name')).color,
    ]);
    expect(said).toBe(body);
    const MEASURED = '#quiz-mount .qz-edit, #quiz-mount .qz-edit *';
    for (const width of [1280, 769]) {
      await page.setViewportSize({ width, height: 900 });
      for (const font of FONTS) {
        await useFont(page, font);
        const over = await page.evaluate(
          sel =>
            Array.from(document.querySelectorAll(sel))
              .filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
              .map(el => el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth),
          MEASURED,
        );
        expect(over, width + ' in the ' + font + ' font').toEqual([]);
        const spill = await page.evaluate(() => {
          const edit = document.querySelector('.qz-edit').getBoundingClientRect();
          return Array.from(document.querySelectorAll('.qz-edit .qz-ans-row, .qz-edit .qz-rules *, .qz-edit .qz-try *'))
            .filter(el => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.right > edit.right + 1 || r.left < edit.left - 1);
            })
            .map(el => el.className);
        });
        expect(spill, width + ' in the ' + font + ' font').toEqual([]);
        if (process.env.QUIZ_SHOTS) {
          await open.evaluate(el => el.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-${width}-${font}.png` });
        }
      }
    }
    expect(errors).toEqual([]);
  });
});
