import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Number With a Unit (Quiz Answers Board, Stage 4, slice T5), behind the quizTypes build switch, in Demo
   Mode: the sample quiz's last question, the box with its unit beside it and, under it, what the box reads as ("= 2.25"
   for a fraction, "Not a Number" in amber); the box 44 px tall and inside the card with its unit, at each Text Size in
   the page's font and a wide one, at 390 px and the 246 px the largest Text Size lays out at; a decimal comma kept; with
   Fractions the full keyboard, since a decimal pad has no "/"; then sent, returned, and read back. In WebKit too
   (e2e/webkit/student/quiz-number.txt). The Quiz Creator's side: e2e/quiz-creator-number.spec.js. QUIZ_SHOTS=<folder>
   keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function sampleOn(page, wide) {
  await page.addInitScript(
    ([css, on]) => {
      try {
        localStorage.setItem('fv-build-quizzes', '1');
        localStorage.setItem('fv-build-quizTypes', '1');
      } catch (e) {
        /* about:blank has no storage */
      }
      if (!on) return;
      const put = () => {
        const t = document.createElement('style');
        t.textContent = css;
        document.documentElement.appendChild(t);
      };
      if (document.documentElement) put();
      else document.addEventListener('DOMContentLoaded', put);
    },
    [WIDE, wide],
  );
}

const PROMPT = 'A plant grows 3/4 cm each week. How much does it grow in 3 weeks?';

test.describe('the student’s Number With a Unit', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`the box, its unit and the read-back, inside the card, in the ${font} font at ${size} Text Size`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, {}, 'demo-card');
        await page.locator('.sp-gear').locator('visible=true').first().click();
        await page.locator('.sp-set-size[data-size="' + size + '"]').click();
        await page.locator('.sp-set-done').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        const card = page.locator('.sp-quiz-q', { hasText: PROMPT });
        const box = card.getByRole('textbox', { name: PROMPT });
        const read = card.locator('.sp-quiz-read');
        await expect(box).toBeVisible();
        await expect(card.locator('.sp-quiz-unit')).toHaveText('cm');
        await expect(box).toHaveAttribute('aria-describedby', /-u$/);
        // Fractions: the full keyboard, as a decimal pad has no "/" or space.
        await expect(box).toHaveAttribute('inputmode', 'text');
        await expect(read).toBeHidden();
        await box.fill('2 1/4');
        await expect(read).toHaveText('= 2.25');
        await expect(read).not.toHaveClass(/is-warn/);
        await expect(card.locator('.sp-quiz-st')).toHaveText('Answered');
        await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 13 answered');
        await box.fill('two cm');
        await expect(read).toHaveText('Not a Number');
        await expect(read).toHaveClass(/is-warn/);
        await expect(card.locator('.sp-quiz-st')).toHaveText('Not Answered');
        // A decimal comma is a number; no read-back for one.
        await box.fill('2,25 cm');
        await expect(read).toBeHidden();
        await expect(card.locator('.sp-quiz-st')).toHaveText('Answered');
        await box.fill('9/4 cm');
        await expect(read).toHaveText('= 2.25');
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          const inner = await card.evaluate(el => {
            const r = el.getBoundingClientRect();
            return { left: r.left, right: r.right };
          });
          const b = await box.boundingBox();
          expect(b.height, 'the box’s height at ' + width).toBeGreaterThanOrEqual(44);
          for (const el of [box, card.locator('.sp-quiz-unit'), read]) {
            const r = await el.boundingBox();
            expect(r.x >= inner.left - 1 && r.x + r.width <= inner.right + 1, 'inside the card at ' + width).toBe(true);
          }
          // The chip holds its words on one line.
          expect(await read.evaluate(el => el.scrollWidth - el.clientWidth), 'the read-back at ' + width).toBe(0);
          expect(
            await card.evaluate(el => el.scrollWidth - el.clientWidth),
            'the card at ' + width,
          ).toBeLessThanOrEqual(0);
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-number-${font}-${size}.png` });
        }
        // Back and in again: the text as typed, and its read-back.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-act="quiz-back"]').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.getByRole('button', { name: /^Carry On at Question \d+$/ }).click();
        const again = page.locator('.sp-quiz-q', { hasText: PROMPT });
        await expect(again.locator('input')).toHaveValue('9/4 cm');
        await expect(again.locator('.sp-quiz-read')).toHaveText('= 2.25');
        expect(errors).toEqual([]);
      });
    }

  test('returned: your answer as typed, marked right', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await page.locator('.sp-quiz-q', { hasText: PROMPT }).locator('input').fill('2 1/4 cm');
    await page.locator('[data-act="quiz-send-ask"]').click();
    await page.locator('[data-act="quiz-send"]').click();
    await expect(page.locator('#sp-quiz-sent')).toBeVisible();
    expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers', addTotal: true }))).toBe(
      true,
    );
    await openDemo(page, {}, 'demo-card');
    await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
    await page
      .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
      .locator('visible=true')
      .first()
      .click();
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await expect(page.locator('.sp-quiz[data-quiz-mode="returned"]')).toBeVisible();
    await expect(page.locator('.sp-quiz-totalcard')).toContainText(/Your Total\s*11.5 of 19/);
    const row = page.locator('.sp-quiz-ra', { hasText: PROMPT });
    await expect(row.locator('.sp-quiz-ra-n')).toContainText('Right');
    await expect(row.locator('.sp-quiz-ra-yours')).toHaveText('Your answer: 2 1/4 cm');
    expect(errors).toEqual([]);
  });
});
