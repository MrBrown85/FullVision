import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* Every question type on the student's page fits (the quiz design polish pass): Demo Mode's sample quiz holds one of
   each (Choice, True or False, Number, Number With a Unit, Text, Text by Level, Short Answer, Fill in the Blanks,
   Matching, Ordering, a Passage and a Picture). At 320, 390 and 430 px wide, at each Text Size, in the page's font and
   a wide one: the page is no wider than the phone, nothing in a question's card or the passage runs past the card's
   edge, no button's words spill out of it, and every button and field in a card is at least 44 px tall. In WebKit too
   (e2e/webkit/student/quiz-student-fit.txt). */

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

/** What does not fit in each card: parts past its edges, buttons whose words spill, controls under 44 px. */
function misfits(page) {
  return page.locator('.sp-quiz-q, .sp-quiz-ps').evaluateAll(cards =>
    cards.flatMap(card => {
      const c = card.getBoundingClientRect();
      const id = card.getAttribute('data-qbox') || 'passage';
      const name = el => id + ' ' + el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0];
      const shown = [...card.querySelectorAll('*')].filter(el => el.getClientRects().length);
      return [
        ...shown
          .filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.left < c.left - 1 || r.right > c.right + 1);
          })
          .map(el => 'outside: ' + name(el)),
        ...shown
          .filter(el => el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1)
          .map(el => 'spills: ' + name(el)),
        ...shown
          .filter(el => el.matches('button, input:not([type="radio"]):not([type="checkbox"]), select, textarea'))
          .filter(el => el.getBoundingClientRect().height < 43.5)
          .map(el => 'under 44: ' + name(el) + ' ' + Math.round(el.getBoundingClientRect().height)),
      ];
    }),
  );
}

test.describe('every question type fits on the student’s page', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger'])
      test(`at 320, 390 and 430 px, ${size} Text Size, ${font} font`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, { size }, 'demo-card');
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await expect(page.locator('.sp-quiz-q')).toHaveCount(13);
        // Its picture drawn, so the card it is in is measured with it.
        await expect(page.locator('.sp-quiz-q .sp-quiz-pic-img[src]')).toHaveCount(1);
        for (const width of [320, 390, 430]) {
          await page.setViewportSize({ width, height: 844 });
          await page.waitForTimeout(100);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          expect(await misfits(page), 'at ' + width).toEqual([]);
        }
        expect(errors).toEqual([]);
      });
});
