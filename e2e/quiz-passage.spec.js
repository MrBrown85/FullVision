import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Passage (Quiz Answers Board, Stage 4, slice T7), behind the quizTypes build switch, in Demo Mode: the
   sample quiz's passage drawn once above its two questions, which come together in every try's order; one group a
   screen reader names by the passage's title; Hide Passage and Show Passage; a long passage (paragraphs and a long
   unbroken word) inside its card with Hide Passage inside its row, at each Text Size in the page's font and a wide one, at 390
   px and the 246 px the largest Text Size lays out at; then sent, returned, and read back under the passage. In WebKit
   too (e2e/webkit/student/quiz-passage.txt). The Quiz Creator and the card: e2e/quiz-creator-passage.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const TITLE = 'The Bean Plant Trial';
const LONG =
  'A class grew bean plants in two trays for three weeks. '.repeat(30) +
  '\n\nPhotosynthesisinvestigationmeasurementsforeverytrayandeveryweek were kept in one table.\n\n' +
  'After three weeks, the plants in Tray A were about 12 cm tall and green. '.repeat(20);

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

const group = page => page.getByRole('group', { name: TITLE });

test.describe('the student’s Passage', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('one group named by the passage, its questions together under it, Hide and Show Passage', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await expect(page.locator('#sp-quiz-count')).toHaveText('0 of 13 answered');
    const g = group(page);
    await expect(g).toHaveCount(1);
    await expect(g.getByRole('heading', { name: TITLE })).toBeVisible();
    // Its two questions, one after the other, wherever the shuffle put them.
    const cards = g.locator('.sp-quiz-q');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText('Both trays got the same amount of water.');
    await expect(cards.nth(1)).toContainText('What was different between the two trays?');
    const [a, b] = await cards.evaluateAll(els => els.map(el => Number(el.getAttribute('data-pos'))));
    expect(b - a).toBe(1);
    // A question under the passage is answered as any other.
    await cards.nth(0).getByRole('radio', { name: 'True' }).click();
    await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 13 answered');
    // Hide Passage: the text goes and the button says Show Passage; the focus stays on it.
    const hide = g.getByRole('button', { name: 'Hide Passage' });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    // By keyboard: Safari does not focus a button it clicks, so the focus is checked on Enter.
    await hide.focus();
    await page.keyboard.press('Enter');
    const show = g.getByRole('button', { name: 'Show Passage' });
    await expect(show).toBeFocused();
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(g.locator('.sp-quiz-ps-text')).toBeHidden();
    await show.press('Enter');
    await expect(g.locator('.sp-quiz-ps-text')).toBeVisible();
    await expect(g.getByRole('button', { name: 'Hide Passage' })).toBeFocused();
    expect(errors).toEqual([]);
  });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`a long passage inside its card, Hide Passage inside it, in the ${font} font at ${size} Text Size`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, { size }, 'demo-card');
        await page.evaluate(text => (StudentQuizPassage.SAMPLE.questions[0].passage.text = text), LONG);
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        const g = group(page);
        const card = g.locator('.sp-quiz-ps');
        const btn = g.locator('[data-act="quiz-passage"]');
        await expect(g.locator('.sp-quiz-ps-text')).toContainText('Photosynthesisinvestigation');
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          const fit = await card.evaluate(el => {
            const r = el.getBoundingClientRect();
            const kids = Array.from(el.querySelectorAll('.sp-quiz-ps-title, .sp-quiz-ps-btn, .sp-quiz-ps-text'));
            return {
              over: el.scrollWidth - el.clientWidth,
              inside: kids.every(k => {
                const b = k.getBoundingClientRect();
                return b.left >= r.left - 1 && b.right <= r.right + 1;
              }),
            };
          });
          expect(fit.over, 'the card at ' + width).toBeLessThanOrEqual(0);
          expect(fit.inside, 'inside the card at ' + width).toBe(true);
          // Hide Passage is a 44 px target inside its row: on one line at 390, its words wrapping only where a line of
          // its own is too narrow for them (246 px in a wide font at Larger).
          const b = await btn.boundingBox();
          expect(b.height, 'Hide Passage’s height at ' + width).toBeGreaterThanOrEqual(44);
          expect(await btn.evaluate(el => el.scrollWidth - el.clientWidth), 'Hide Passage at ' + width).toBe(0);
          const row = await g.locator('.sp-quiz-ps-top').evaluate(t => t.getBoundingClientRect().right);
          expect(b.x + b.width, 'Hide Passage inside its row at ' + width).toBeLessThanOrEqual(row + 1);
          if (width === 390) {
            const lines = await btn.evaluate(el => {
              const r = document.createRange();
              r.selectNodeContents(/** the words, not the icon */ el.querySelector('.sp-quiz-ps-hide').lastChild);
              return new Set(Array.from(r.getClientRects()).map(x => Math.round(x.top))).size;
            });
            expect(lines, 'Hide Passage on one line at ' + width).toBe(1);
          }
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-passage-${font}-${size}.png` });
        }
        expect(errors).toEqual([]);
      });
    }

  test('returned: the passage above its two answers, read back as marked', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await group(page).locator('.sp-quiz-q').nth(0).getByRole('radio', { name: 'True' }).click();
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
    const g = group(page);
    await expect(g.locator('.sp-quiz-ra')).toHaveCount(2);
    await expect(g.locator('.sp-quiz-ra').nth(0)).toContainText('Right');
    await expect(g.locator('.sp-quiz-ra').nth(1)).toContainText('Not Right');
    await expect(g.locator('.sp-quiz-ra').nth(1).locator('.sp-quiz-ra-key')).toHaveText(
      'Right Answer: The light they got',
    );
    await g.getByRole('button', { name: 'Hide Passage' }).click();
    await expect(g.locator('.sp-quiz-ps-text')).toBeHidden();
    expect(errors).toEqual([]);
  });

  /* The returned view's passage is a tinted block inside Your Answers, narrower than the quiz's card: its title and
     Hide Passage stay inside it at 390 px and at the 246 px the largest Text Size lays out at, Hide Passage wrapping
     its words rather than running out of the block. */
  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`returned: the passage and Hide Passage inside their block, in the ${font} font at ${size} Text Size`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, {}, 'demo-card');
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.locator('[data-act="quiz-send-ask"]').click();
        await page.locator('[data-act="quiz-send"]').click();
        await expect(page.locator('#sp-quiz-sent')).toBeVisible();
        expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'answers' }))).toBe(true);
        await openDemo(page, { size }, 'demo-card');
        await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
        await page
          .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
          .locator('visible=true')
          .first()
          .click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await expect(page.locator('.sp-quiz[data-quiz-mode="returned"]')).toBeVisible();
        const g = group(page);
        const block = g.locator('.sp-quiz-ps');
        const btn = g.locator('[data-act="quiz-passage"]');
        await expect(btn).toBeVisible();
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          const fit = await block.evaluate(el => {
            const r = el.getBoundingClientRect();
            const kids = Array.from(el.querySelectorAll('.sp-quiz-ps-title, .sp-quiz-ps-btn, .sp-quiz-ps-btn *'));
            return {
              over: el.scrollWidth - el.clientWidth,
              out: kids
                .filter(k => {
                  const b = k.getBoundingClientRect();
                  return b.width && (b.left < r.left - 1 || b.right > r.right + 1);
                })
                .map(k => k.className || k.tagName),
            };
          });
          expect(fit.over, 'the block at ' + width).toBeLessThanOrEqual(0);
          expect(fit.out, 'inside the block at ' + width).toEqual([]);
          const b = await btn.boundingBox();
          expect(b.height, 'Hide Passage’s height at ' + width).toBeGreaterThanOrEqual(44);
          expect(await btn.evaluate(el => el.scrollWidth - el.clientWidth), 'Hide Passage at ' + width).toBe(0);
          const row = await g.locator('.sp-quiz-ps-top').evaluate(t => t.getBoundingClientRect().right);
          expect(b.x + b.width, 'Hide Passage inside its row at ' + width).toBeLessThanOrEqual(row + 1);
        }
        if (process.env.QUIZ_SHOTS) {
          await block.scrollIntoViewIfNeeded();
          await block.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-passage-returned-${font}-${size}.png` });
        }
        expect(errors).toEqual([]);
      });
    }
});
