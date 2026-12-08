import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Short Answer (Quiz Answers Board, Stage 4, slice T1), behind the quizTypes build switch, in Demo
   Mode: the sample quiz's last question, a one-line box, at each Text Size in the page's font and a wide one, at
   390 px and the 246 px the largest Text Size lays out at; in WebKit too (e2e/webkit/student/quiz-short-answer.txt).
   The Quiz Creator's side: e2e/quiz-creator-short.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

test.describe('the student’s Short Answer', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`one line the phone does not correct, kept as typed, in the ${font} font at ${size} Text Size`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(
          ([css, wide]) => {
            try {
              localStorage.setItem('fv-build-quizzes', '1');
              localStorage.setItem('fv-build-quizTypes', '1');
            } catch (e) {
              /* about:blank has no storage */
            }
            if (!wide) return;
            const put = () => {
              const t = document.createElement('style');
              t.textContent = css;
              document.documentElement.appendChild(t);
            };
            if (document.documentElement) put();
            else document.addEventListener('DOMContentLoaded', put);
          },
          [WIDE, font === 'wide'],
        );
        await openDemo(page, {}, 'demo-card');
        await page.locator('.sp-gear').locator('visible=true').first().click();
        await page.locator('.sp-set-size[data-size="' + size + '"]').click();
        await page.locator('.sp-set-done').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        const box = page.locator('input[data-kind="short"]');
        await expect(box).toHaveCount(1);
        await expect(box).toHaveAttribute('autocorrect', 'off');
        await expect(box).toHaveAttribute('autocapitalize', 'off');
        await expect(box).toHaveAttribute('spellcheck', 'false');
        await expect(box).toHaveAttribute('maxlength', '200');
        await box.fill('  Centimetres ');
        await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 12 answered');
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        expect((await box.boundingBox()).height).toBeGreaterThanOrEqual(44);
        // Its card and the box in it stay on the screen, and so does the page: the bar's Next Unanswered once pushed
        // it 10 px wider at 246 px in a wide font at Larger, in WebKit.
        const card = page.locator('.sp-quiz-q', { has: box });
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          const next = await page.locator('#sp-quiz-next').boundingBox();
          expect(next.x + next.width, 'Next Unanswered at ' + width).toBeLessThanOrEqual(width + 1);
          // The bar keeps the count off its top edge, and is no taller than the count and the 44 px button need,
          // wrapped or not (z: the Text Size's zoom, read from the button's 44 px).
          const bar = await page.locator('.sp-quiz-progress').boundingBox();
          const count = await page.locator('.sp-quiz-progress-text').boundingBox();
          const z = next.height / 44;
          expect(count.y - bar.y, "the count off the bar's top at " + width).toBeGreaterThanOrEqual(3 * z);
          const wrapped = next.y >= count.y + count.height - 8 * z;
          expect(bar.height, "the bar's height at " + width).toBeLessThanOrEqual(
            (wrapped ? count.height + 44 * z - 4 * z : Math.max(count.height, 44 * z)) + 9 * z,
          );
          for (const el of [card, box]) {
            const r = await el.boundingBox();
            expect(r.x >= 0 && r.x + r.width <= width + 1, el + ' at ' + width + ' px').toBe(true);
          }
          expect(
            await card.evaluate(el => el.scrollWidth - el.clientWidth),
            'the card at ' + width,
          ).toBeLessThanOrEqual(0);
        }
        if (process.env.QUIZ_SHOTS) {
          await box.scrollIntoViewIfNeeded();
          await page.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-${font}-${size}.png` });
        }
        // Back and in again: the answer is as typed, its ends trimmed.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-act="quiz-back"]').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.getByRole('button', { name: /^Carry On at Question \d+$/ }).click();
        await expect(page.locator('input[data-kind="short"]')).toHaveValue('Centimetres');
        expect(errors).toEqual([]);
      });
    }
});
