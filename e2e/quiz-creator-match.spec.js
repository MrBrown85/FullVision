import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Matching (Quiz Answers Board, Stage 4, slice T3), behind the quizTypes build switch, in Demo
   Mode's sample quiz Cell Parts Match: the pairs, Add Pair, Extra Matches, Matches Can Repeat, Scoring and the points
   each pair earns, and Preview as a Student's drop-downs; the card's By Question row for a pair picked wrong; and that
   it fits at 1280 and 769 in the page's font and a wide one. The student's side: e2e/quiz-match.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-cell-parts';

async function teacherDemo(page, more = []) {
  // The switches before the first page, so Demo Mode's class is made with the sample quiz.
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

test.describe('the Quiz Creator’s Matching', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('pairs, Extra Matches, Matches Can Repeat, Scoring, and Preview as a Student', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await expect(page.locator('.qz')).toBeVisible();
    await page.locator('.quiz-row').first().click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Matching');
    const left = open.locator('[data-quiz-f="pairL"]');
    const right = open.locator('[data-quiz-f="pairR"]');
    await expect(left).toHaveCount(4);
    expect(await left.evaluateAll(els => els.map(e => e.value))).toEqual([
      'Nucleus',
      'Mitochondria',
      'Cell membrane',
      'Chloroplast',
    ]);
    await expect(open.locator('[data-quiz-f="decoy"]')).toHaveValue('Stores water for the whole plant');
    const per = open.locator('[id^="qz-per-"]');
    await expect(per).toHaveText('0.5 Points per Pair');
    // The board's sizes: each field 44 px or less, the remove buttons beside the match, the arrow between.
    const [field, trash] = await page.evaluate(() => [
      document.querySelector('.qz-pair .qz-field').getBoundingClientRect().height,
      document.querySelector('.qz-pair [data-qc="rmPair"]').getBoundingClientRect().height,
    ]);
    expect(field).toBeLessThanOrEqual(44);
    expect(trash).toBeGreaterThanOrEqual(32);
    // Add Pair: a fifth pair, its prompt focused, the points shared five ways. Students have answered, so Done keeps
    // the question as it was saved and says why on its row.
    await open.locator('[data-qc="addPair"]').click();
    await expect(left.nth(4)).toBeFocused();
    await left.nth(4).fill('Vacuole');
    await right.nth(4).fill('Holds water');
    await expect(per).toHaveText('0.4 Points per Pair');
    await open.locator('[data-qc="done"]').click();
    const row = page.locator('.quiz-row').first();
    await expect(row).toContainText('Students have answered this question, so a pair or a match');
    await row.click();
    await open.locator('[data-qc="rmPair"][data-v="4"]').click();
    await expect(per).toHaveText('0.5 Points per Pair');
    // An Extra Match that reads as a match is said beside it.
    await open.locator('[data-quiz-f="decoy"]').fill('Makes food from light');
    await open.locator('[data-qc="done"]').click();
    await expect(row).toContainText('An extra match can’t be the same as a match.');
    await row.click();
    await open.locator('[data-quiz-f="decoy"]').fill('Stores water for the whole plant');
    // Matches Can Repeat and All or Nothing: Noor, Sam and Mateo, each partly right, now earn nothing.
    await open.locator('[data-qc="reuse"]').click();
    await expect(open.locator('[data-qc="reuse"]')).toHaveAttribute('aria-checked', 'true');
    await open.locator('[data-qc="score"][data-v="all"]').click();
    await expect(per).toHaveCount(0);
    const p = await page.evaluate(() => QuizBuilder._payload().questions[0]);
    expect(p.body.items.map(x => x.text)).toEqual(['Nucleus', 'Mitochondria', 'Cell membrane', 'Chloroplast']);
    expect(p.choices).toHaveLength(5);
    expect(p.body.reuse).toBe(true);
    expect(p.key.rules).toEqual({ score: 'all' });
    await open.locator('[data-qc="done"]').click();
    await expect(page.locator('.qz-undo')).toContainText('Question 1 key changed. 3 scores change.');
    // Preview as a Student: each prompt with a closed drop-down.
    await page.locator('[data-qc="preview"]').click();
    const q1 = page.locator('.qz-pv-q').first();
    await expect(q1.locator('.qz-pv-sel')).toHaveCount(4);
    await expect(q1.locator('.qz-pv-sel').first()).toHaveText('Choose');
    if (process.env.QUIZ_SHOTS) await q1.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-match-preview.png` });
    expect(errors).toEqual([]);
  });

  test('the card’s By Question folds the same pairs into one row, read item by item', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await teacherDemo(page, ['quizCard']);
    const rows = await page.evaluate(aid => {
      const m = QuizResults.model('sci8', aid);
      return QuizCardGroups.layout(m, m.questions[0]).rows.map(r => r.text);
    }, AID);
    // Every pair right is one row; the wrong answers each given once fold into Other Answers.
    expect(rows).toEqual([
      'Nucleus → Holds the cell’s instructions; Mitochondria → Releases energy from food; ' +
        'Cell membrane → Controls what enters and leaves; Chloroplast → Makes food from light',
      '3 Other Answers',
    ]);
    expect(errors).toEqual([]);
  });

  for (const font of FONTS) {
    test(`fits at 1280 and 769 in the ${font} font`, async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize({ width: 1280, height: 900 });
      await teacherDemo(page);
      await useFont(page, font);
      await openQuiz(page);
      await page.locator('.quiz-row').first().click();
      for (const width of [1280, 769]) {
        await page.setViewportSize({ width, height: 900 });
        const out = await page.evaluate(() => {
          const card = document.querySelector('.qz-edit').getBoundingClientRect();
          const bad = [];
          document
            .querySelectorAll(
              '.qz-edit .qz-pair, .qz-edit .qz-pair > *, .qz-edit .qz-ans-row > *, .qz-edit .qz-rules, .qz-edit .qz-rules .qz-line > *, .qz-edit .qz-score > *, .qz-edit .qz-chip',
            )
            .forEach(el => {
              const r = el.getBoundingClientRect();
              if (r.width && (r.left < card.left - 1 || r.right > card.right + 1))
                bad.push(el.className + ' ' + r.right + '>' + card.right);
            });
          document
            .querySelectorAll(
              '.qz-edit .qz-label, .qz-edit .qz-line-name, .qz-edit .qz-chip, .qz-edit .qz-mb-text, .qz-edit .qz-seg-btn, .qz-edit .qz-ans-add',
            )
            .forEach(el => {
              if (el.scrollWidth > el.clientWidth + 1) bad.push('cut: ' + el.textContent);
            });
          return bad;
        });
        expect(out, font + ' at ' + width).toEqual([]);
        if (process.env.QUIZ_SHOTS)
          await page
            .locator('.qz-edit')
            .screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-match-${font}-${width}.png` });
      }
    });
  }
});
