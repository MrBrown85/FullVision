import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Fill in the Blanks (Quiz Answers Board, Stage 4, slice T2), behind the quizTypes build switch, in
   Demo Mode: the sample quiz's last question, its Word Bank and a box in each blank, every box the same width and
   44 px tall, at each Text Size in the page's font and a wide one, at 390 px and the 246 px the largest Text Size
   lays out at; then sent, returned, and read back blank by blank. In WebKit too (e2e/webkit/student/quiz-blanks.txt).
   The Quiz Creator's side: e2e/quiz-creator-blanks.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function sampleOn(page, wide) {
  // FV_CPU=4 runs the page on a CPU slowed four times (docs/testing.md, Timing): typing saves after a pause.
  if (process.env.FV_CPU && page.context().browser().browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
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

test.describe('the student’s Fill in the Blanks', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`a box in each blank, all one width, kept as typed, in the ${font} font at ${size} Text Size`, async ({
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
        const boxes = page.locator('input[data-kind="blanks"]');
        await expect(boxes).toHaveCount(2);
        await expect(boxes.first()).toHaveAttribute('aria-label', 'Blank 1 of 2, after “own food through”');
        await expect(boxes.nth(1)).toHaveAttribute('aria-label', 'Blank 2 of 2, after “happens in the”');
        await expect(page.locator('.sp-quiz-bank li')).toHaveText(['chloroplasts', 'photosynthesis']);
        for (const b of await boxes.all()) {
          await expect(b).toHaveAttribute('autocorrect', 'off');
          await expect(b).toHaveAttribute('spellcheck', 'false');
        }
        await boxes.nth(1).fill(' Chloroplasts ');
        await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 13 answered');
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        const card = page.locator('.sp-quiz-q', { has: boxes.first() });
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          const rects = await boxes.evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON()));
          expect(new Set(rects.map(r => r.width)).size, 'one width at ' + width).toBe(1);
          // The answer typed shows whole in its box at 390; at 246 a box is never narrower than its 10em, or the line.
          const [whole, w, line] = await boxes
            .nth(1)
            .evaluate(el => [
              el.scrollWidth <= el.clientWidth,
              el.offsetWidth,
              Math.min(el.parentElement.clientWidth - 8, 10 * parseFloat(getComputedStyle(el).fontSize)),
            ]);
          if (width === 390) expect(whole, 'typed at ' + width).toBe(true);
          expect(w, 'the box at ' + width).toBeGreaterThanOrEqual(line - 1);
          for (const r of rects) {
            expect(r.height, 'a box’s height at ' + width).toBeGreaterThanOrEqual(44);
            expect(r.x >= 0 && r.x + r.width <= width + 1, 'a box at ' + width).toBe(true);
          }
          // Two lines of boxes never touch.
          if (rects[1].y > rects[0].y + 1) expect(rects[1].y).toBeGreaterThanOrEqual(rects[0].y + rects[0].height);
          expect(
            await card.evaluate(el => el.scrollWidth - el.clientWidth),
            'the card at ' + width,
          ).toBeLessThanOrEqual(0);
          for (const w of await page.locator('.sp-quiz-bank li').all()) {
            const r = await w.boundingBox();
            expect(r.x + r.width, 'a word at ' + width).toBeLessThanOrEqual(width + 1);
          }
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-blanks-${font}-${size}.png` });
        }
        // Back and in again: the answer is as typed, its ends trimmed; the empty box stays empty.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-act="quiz-back"]').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.getByRole('button', { name: /^Carry On at Question \d+$/ }).click();
        await expect(page.locator('input[data-kind="blanks"]').first()).toHaveValue('');
        await expect(page.locator('input[data-kind="blanks"]').nth(1)).toHaveValue('Chloroplasts');
        expect(errors).toEqual([]);
      });
    }

  test('returned: your answer and the right answer, blank by blank', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await page.locator('input[data-kind="blanks"]').first().fill('photosynthesis');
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
    const view = page.locator('.sp-quiz[data-quiz-mode="returned"]');
    await expect(view).toBeVisible();
    await expect(page.locator('.sp-quiz-totalcard')).toContainText(/Your Total\s*11.5 of 19/);
    const row = page.locator('.sp-quiz-ra', { hasText: 'Fill in the blanks.' });
    await expect(row.locator('.sp-quiz-ra-n')).toContainText('Partly Right');
    await expect(row.locator('.sp-quiz-ra-yours')).toHaveText('Your answer: photosynthesis / nucleus');
    await expect(row.locator('.sp-quiz-ra-key')).toHaveText('Right Answer: photosynthesis / chloroplasts');
    expect(errors).toEqual([]);
  });
});
