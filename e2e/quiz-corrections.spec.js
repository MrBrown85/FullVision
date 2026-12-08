import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { quizCardOn } from './demo-quizzes.js';

/* Corrections in a quiz's card and in Quiz Settings (Quiz Answers Board, slice H3; the board's Corrections and the
   Corrections rows of Creator2), in Demo Mode with the quizCard switch on (quizBlocks is on by default since H3).

   Light and Growth Review comes back confirmed and returned with Corrections on at Half, and two students sent fixes:
   Cece fixed Question 7 right and Question 9 to another wrong choice; Marcus fixed Questions 1 and 7 right. The card's
   line says "· 2 Sent Fixes" and opens the list on the two, "2 Students Sent Fixes"; Cece's answers show Half Back and
   Fix Not Right with Fixed To and What Went Wrong, the right answer only where the fix was not right. Update and
   Return 2 writes the points back, and the line no longer says Sent Fixes. In the Quiz Creator, Corrections is Off,
   Allow Corrections turns it on at Half with its Points Back, and the choice is kept. Each fits in the page's font
   and a wide one. */

test.use({ serviceWorkers: 'block' });

const LIGHT = 'sci8-quiz-light-review';

async function demo(page) {
  await quizCardOn(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(
    aid => typeof QuizData === 'object' && !!QuizData.get('sci8', aid) && QuizData.get('sci8', aid).quiz.corrections,
    LIGHT,
  );
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
}

const line = page => page.locator('.quiz-card-line[data-aid="' + LIGHT + '"]');

/* Everything in the card's answers sits inside the card, and each chip holds its words. */
const fits = page =>
  page.evaluate(aid => {
    const card = document.querySelector('#ac-' + aid + ' .quiz-grade').getBoundingClientRect();
    const out = [];
    document.querySelectorAll('#ac-' + aid + ' .quiz-grade-answers .quiz-ans *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && (r.left < card.left - 1 || r.right > card.right + 1)) out.push(el.className + ' outside');
    });
    document.querySelectorAll('#ac-' + aid + ' .quiz-grade-fixchip').forEach(el => {
      if (el.scrollWidth > el.clientWidth + 1) out.push('chip ' + el.textContent + ' cut');
    });
    return out;
  }, LIGHT);

for (const [width, height] of [
  [1440, 1000],
  [1280, 800],
]) {
  for (const font of FONTS) {
    test(`${width}, ${font} font: 2 Sent Fixes; Cece's Half Back and Fix Not Right, Fixed To and What Went Wrong`, async ({
      page,
    }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.setViewportSize({ width, height });
      await demo(page);
      await useFont(page, font);
      await expect(line(page)).toContainText('· 2 Sent Fixes');
      await line(page).click();
      const card = page.locator('#ac-' + LIGHT + ' .quiz-grade');
      await expect(card).toBeVisible();
      await expect(card.locator('.quiz-grade-only')).toContainText('2 Students Sent Fixes');
      await expect(card.locator('.quiz-grade-row')).toHaveCount(2);
      await card.locator('.quiz-grade-row', { hasText: 'Cece' }).click();
      const answer = n =>
        card
          .locator('.quiz-grade-answers > .quiz-ans')
          .filter({ has: page.locator('b', { hasText: 'Question ' + n }) });
      const q7 = answer(7);
      await expect(q7.locator('.quiz-grade-fixchip')).toHaveText('Half Back');
      await expect(q7.locator('.quiz-grade-qfig')).toHaveText('0.5 / 1');
      await expect(q7.locator('.quiz-grade-fix')).toContainText('Fixed To');
      await expect(q7.locator('.quiz-right')).toHaveCount(0);
      const q9 = answer(9);
      await expect(q9.locator('.quiz-grade-fixchip')).toHaveText('Fix Not Right');
      await expect(q9.locator('.quiz-grade-fix')).toContainText('What Went Wrong I mixed up the two trays.');
      await expect(q9.locator('.quiz-right')).toHaveCount(1);
      expect(await fits(page)).toEqual([]);
      // FIX_SHOTS=<folder>: a picture to set beside the board's Corrections artboard.
      if (process.env.FIX_SHOTS && font === 'page') {
        await card.evaluate(el => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: process.env.FIX_SHOTS + '/card-' + width + '.png' });
      }
      expect(errors).toEqual([]);
    });
  }
}

test('Update and Return 2 writes the points back; the line no longer says Sent Fixes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await demo(page);
  await line(page).click();
  const card = page.locator('#ac-' + LIGHT + ' .quiz-grade');
  await card.getByRole('button', { name: /^Update and Return 2/ }).click();
  const ask = page.locator('.confirm-overlay');
  await expect(ask).toContainText('Update and Return 2 Students');
  await ask.getByRole('button', { name: /Update and Return/ }).click();
  await expect(line(page)).not.toContainText('Sent Fixes');
  const marked = await page.evaluate(aid => {
    const m = QuizResults.model('sci8', aid);
    const cece = m.students.find(s => s.first === 'Cece');
    const q7 = QuizCardKit.keyOrder(m)[6].id;
    return { q7: cece.confirmed.marked.questions[q7], changed: QuizCardUpdate.quizPlan(m).changed.length };
  }, LIGHT);
  expect(marked).toEqual({ q7: { earned: 0.5, result: 'partly' }, changed: 0 });
});

test.describe('Quiz Settings', () => {
  test.use({ bypassCSP: true });
  test('Corrections: Off, Allow Corrections at Half, Points Back All, kept; it fits at 1280 and 769 in both fonts', async ({
    page,
  }) => {
    await demo(page);
    await page.evaluate(() =>
      document.querySelector('[data-action="editAssess"][data-aid="sci8-quiz-data-patterns"]').click(),
    );
    await expect(page.locator('.qz')).toBeVisible();
    const row = page.locator('.qz-set-row[data-v="fix"]');
    await expect(row).toContainText('CorrectionsOff');
    await row.click();
    const sw = page.getByRole('switch', { name: 'Allow Corrections' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(page.getByRole('switch', { name: 'Allow Corrections' })).toHaveAttribute('aria-checked', 'true');
    await expect(row).toContainText('On, Half Points Back');
    const back = page.getByRole('radiogroup', { name: 'Points Back' });
    await expect(back.getByRole('radio', { name: 'Half' })).toHaveAttribute('aria-checked', 'true');
    await back.getByRole('radio', { name: 'All' }).click();
    await expect(row).toContainText('On, All Points Back');
    // Right and Wrong is on with it; turning Right and Wrong off turns Corrections off, and on again leaves it off.
    await page.locator('.qz-set-row[data-v="returned"]').click();
    const rw = page.getByRole('switch', { name: 'Right and Wrong' });
    await expect(rw).toHaveAttribute('aria-checked', 'true');
    await rw.click();
    await expect(row).toContainText('CorrectionsOff');
    await page.getByRole('switch', { name: 'Right and Wrong' }).click();
    await row.click();
    await page.getByRole('switch', { name: 'Allow Corrections' }).click();
    await page.getByRole('radiogroup', { name: 'Points Back' }).getByRole('radio', { name: 'All' }).click();
    const overflow = () =>
      page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '#quiz-mount .qz-set-row, #quiz-mount .qz-line, #quiz-mount .qz-sub, #quiz-mount .qz-seg',
          ),
        )
          .filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth),
      );
    for (const width of [1280, 769]) {
      await page.setViewportSize({ width, height: 900 });
      for (const font of FONTS) {
        await useFont(page, font);
        expect(await overflow(), width + ', ' + font).toEqual([]);
        if (process.env.FIX_SHOTS && font === 'page') {
          await page.locator('.qz-set-row[data-v="fix"]').evaluate(el => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: process.env.FIX_SHOTS + '/settings-' + width + '.png' });
        }
      }
    }
    await page.locator('.af-actions [data-action="saveEditAssess"]').first().click();
    await expect(page.locator('.qz')).toHaveCount(0);
    expect(await page.evaluate(() => QuizData.get('sci8', 'sci8-quiz-data-patterns').quiz.corrections)).toBe('all');
  });
});
