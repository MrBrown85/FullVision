import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Passage (Quiz Answers Board, Stage 4, slice T7), behind the quizTypes build switch, in Demo
   Mode's sample quiz Reading a Plant Trial: the passage's row with its questions set in under it, the open passage as
   the board draws it, a question opened from Questions Under This Passage, Add a Question Under This Passage, Preview
   as a Student with Hide Passage; the card's By Question showing the passage the open question sits under; and that
   each fits at 1280 and 769 in the page's font and a wide one. The student's side: e2e/quiz-passage.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-bean-trial';
const TITLE = 'The Bean Plant Trial';

async function teacherDemo(page, more = []) {
  await page.addInitScript(
    flags => flags.forEach(f => localStorage.setItem('fv-build-' + f, '1')),
    ['quizzes', 'quizCreator2', 'quizTypes', ...more],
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
const openQuiz = page =>
  page.evaluate(aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(), AID);

/** Nothing in `sel` wider than its box, and each of `kids` inside it. */
async function fits(loc, kids, what) {
  const r = await loc.evaluate((el, k) => {
    const b = el.getBoundingClientRect();
    return {
      over: el.scrollWidth - el.clientWidth,
      out: Array.from(el.querySelectorAll(k))
        .filter(x => x.getClientRects().length)
        .filter(x => {
          const c = x.getBoundingClientRect();
          return c.left < b.left - 1 || c.right > b.right + 1;
        })
        .map(x => x.className),
    };
  }, kids);
  expect(r.over, what).toBeLessThanOrEqual(0);
  expect(r.out, what).toEqual([]);
}

test.describe('the Quiz Creator’s Passage', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('the row, the open passage, a question opened from it, one added under it, and Preview', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await expect(page.locator('.qz')).toBeVisible();
    const row = page.locator('.qz-ps-row');
    await expect(row).toHaveAccessibleName('Passage: ' + TITLE + '. Open to edit');
    await expect(row).toContainText('Questions 1 to 3');
    const under = page.getByRole('list', { name: 'Questions Under ' + TITLE });
    await expect(under.locator('.quiz-row')).toHaveCount(3);
    await row.click();
    const ed = page.getByRole('group', { name: 'Passage' });
    await expect(ed.getByRole('textbox', { name: 'Passage Title' })).toBeFocused();
    await expect(ed.getByRole('textbox', { name: 'Passage Title' })).toHaveValue(TITLE);
    await expect(ed.getByRole('textbox', { name: 'Passage Text' })).toHaveValue(/^A class grew bean plants/);
    await expect(ed.locator('.qz-ps-kid')).toHaveCount(3);
    // A question opens from the list; the passage closes.
    await ed.locator('.qz-ps-kid').nth(2).click();
    await expect(page.locator('.qz-ps-edit')).toHaveCount(0);
    await expect(page.locator('.quiz-edit .quiz-prompt')).toBeFocused();
    await expect(page.locator('.quiz-edit .quiz-prompt')).toHaveValue(/Which tray grew better/);
    await page.keyboard.press('Escape');
    // Add a Question Under This Passage: a fourth under it, open, numbered 4; the question after it is 5.
    await row.click();
    await page.locator('[data-qc="psAdd"]').click();
    await expect(page.locator('.quiz-edit .quiz-prompt')).toBeFocused();
    await expect(page.locator('.quiz-edit .qz-edit-label')).toHaveText('Question 4');
    await page.locator('.quiz-edit .quiz-prompt').fill('Which tray got more light?');
    await page.keyboard.press('Escape');
    await expect(row).toContainText('Questions 1 to 4');
    await expect(page.locator('#quiz-head')).toHaveText('5 Questions, 6 Points');
    // Preview as a Student: the passage above its first question, Hide Passage.
    await page.locator('[data-qc="preview"]').click();
    const pv = page.locator('.qz-pv-ps');
    await expect(pv).toContainText(TITLE);
    await expect(pv.locator('.qz-pv-ps-t')).toContainText('Tray A sat by the window');
    await pv.getByRole('button', { name: 'Hide Passage' }).click();
    await expect(page.getByRole('button', { name: 'Show Passage' })).toBeFocused();
    await expect(page.locator('.qz-pv-ps-t')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  for (const font of FONTS)
    for (const width of [1280, 769]) {
      test(`the row and the open passage fit at ${width} in the ${font} font`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await teacherDemo(page);
        await useFont(page, font);
        await openQuiz(page);
        await expect(page.locator('.qz')).toBeVisible();
        await fits(page.locator('.qz-ps-item'), '.qz-row-main > *, .qz-more', 'the row at ' + width);
        await page.locator('.qz-ps-row').click();
        // The open passage glides into place (teacher/quiz-glide.js): it is measured where it lands, not mid-glide.
        await page.waitForFunction(() =>
          document
            .getAnimations()
            .every(a => a.playState !== 'running' || !isFinite(a.effect.getComputedTiming().endTime)),
        );
        const ed = page.locator('.qz-ps-edit');
        await fits(ed, '.qz-field, .qz-ps-kid, .qz-ps-add, .qz-done', 'the open passage at ' + width);
        for (const b of await ed.locator('.qz-ps-kid, .qz-ps-add, .qz-done').all()) {
          expect((await b.boundingBox()).height, 'a 44 px target at ' + width).toBeGreaterThanOrEqual(44);
        }
        if (process.env.QUIZ_SHOTS)
          await ed.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-passage-${font}-${width}.png` });
      });
    }

  test('By Question: the passage the open question sits under, its text on Show Passage', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page, ['quizCard']);
    await page.goto('/assignments?course=sci8&open=' + AID);
    await expect(page.locator('#app-loading')).toHaveCount(0);
    await page.locator('[data-qq="view"][data-view="question"]').click();
    const ps = page.locator('.qq-ps');
    await expect(ps.locator('.qq-ps-h')).toHaveText(TITLE);
    await expect(ps.locator('.qq-ps-t')).toBeHidden();
    await ps.getByRole('button', { name: 'Show Passage' }).click();
    await expect(page.getByRole('button', { name: 'Hide Passage' })).toBeFocused();
    await expect(page.locator('.qq-ps-t')).toContainText('Tray A sat by the window');
    for (const font of FONTS) {
      await useFont(page, font);
      await fits(page.locator('.qq-ps'), '.qq-ps-h, .qq-ps-t, button', 'the passage in the ' + font + ' font');
    }
    // The question under no passage shows none.
    await page.locator('[data-qq="question"][data-n="3"]').click();
    await expect(page.locator('.qq-ps')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
