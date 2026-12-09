import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* Text Assessed by Level, the student's side (Quiz Answers Board, Stage 4, slice T8), behind the quizTypes build
   switch, in Demo Mode's sample quiz: the written answer's box with Levels under it, which opens the four descriptors
   and stays open as the page draws again, at 390 px and 320 px, at each Text Size (a 320 px phone at Larger lays out
   at 246 px), in the page's font and a wide one; then sent, returned,
   and read back with the level it was given, its name and its descriptor. In WebKit too
   (e2e/webkit/student/quiz-level-student.txt). The teacher's side: e2e/quiz-level.spec.js. QUIZ_SHOTS=<folder> keeps a
   picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const PROMPT = 'Use the plant data to explain what light does to how fast a plant grows.';
const PROFICIENT = 'Consistently uses evidence from the data to explain a pattern.';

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
const levelCard = page => page.locator('.sp-quiz-q', { hasText: PROMPT });

test.describe('the student’s Text question assessed by level', () => {
  test.use({ isMobile: true, hasTouch: true });

  for (const width of [390, 320])
    for (const wide of [false, true])
      for (const size of ['normal', 'large', 'larger'])
        test(`the box and Levels, ${width} px, ${wide ? 'wide' : 'page'} font, ${size} Text Size`, async ({ page }) => {
          const errors = [];
          page.on('pageerror', e => errors.push(String(e)));
          await page.setViewportSize({ width: width, height: 844 });
          await sampleOn(page, wide);
          await openDemo(page, { size }, 'demo-card');
          await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
          const card = levelCard(page);
          await expect(card.locator('textarea')).toBeVisible();
          const btn = card.getByRole('button', { name: 'Levels' });
          await expect(btn).toHaveAttribute('aria-expanded', 'false');
          await expect(card.locator('.sp-quiz-lv-list')).toBeHidden();
          await btn.click();
          await expect(btn).toHaveAttribute('aria-expanded', 'true');
          const items = card.locator('.sp-quiz-lv-list li');
          await expect(items).toHaveCount(4);
          await expect(items.nth(2)).toContainText('Proficient');
          await expect(items.nth(2)).toContainText(PROFICIENT);
          // Inside the card, nothing wider than the page; a target of 44 px.
          const r = await card.evaluate(el => {
            const b = el.getBoundingClientRect();
            return {
              over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              out: [...el.querySelectorAll('.sp-quiz-lvs *')].filter(x => {
                const c = x.getBoundingClientRect();
                return c.width && (c.left < b.left - 1 || c.right > b.right + 1);
              }).length,
              tall: el.querySelector('.sp-quiz-lv-btn').getBoundingClientRect().height,
            };
          });
          expect(r).toEqual({ over: 0, out: 0, tall: expect.any(Number) });
          expect(r.tall).toBeGreaterThanOrEqual(44);
          // Typing draws the page again; Levels stays open.
          await card.locator('textarea').fill('More light, faster growth.');
          await expect(card.getByRole('button', { name: 'Levels' })).toHaveAttribute('aria-expanded', 'true');
          if (process.env.QUIZ_SHOTS)
            await card.screenshot({
              path: `${process.env.QUIZ_SHOTS}/student-level-${width}-${wide ? 'wide' : 'page'}-${size}.png`,
            });
          expect(errors).toEqual([]);
        });

  test('returned: the level the answer was given, named and described', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: 390, height: 844 });
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await levelCard(page).locator('textarea').fill('More light, faster growth.');
    await page.locator('[data-act="quiz-send-ask"]').click();
    await page.locator('[data-act="quiz-send"]').click();
    await expect(page.locator('#sp-quiz-sent')).toBeVisible();
    expect(await page.evaluate(() => StudentPage._test.quizDemoReturn({ shows: 'right' }))).toBe(true);
    await openDemo(page, {}, 'demo-card');
    await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
    await page
      .locator('.sp-ml-row[data-act="feedback"][data-piece="demo-quiz-check"]')
      .locator('visible=true')
      .first()
      .click();
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await expect(page.locator('.sp-quiz[data-quiz-mode="returned"]')).toBeVisible();
    const row = page.locator('.sp-quiz-ra', { hasText: PROMPT });
    await expect(row.locator('.sp-quiz-ra-n')).toContainText('· Proficient');
    await expect(row.locator('.sp-quiz-mk')).toHaveClass(/sp-quiz-mk-l3/);
    await expect(row.locator('.sp-quiz-ra-lv .sp-quiz-lv')).toHaveText('Proficient');
    await expect(row.locator('.sp-quiz-ra-lvd')).toHaveText(PROFICIENT);
    await expect(row.locator('.sp-quiz-ra-key')).toHaveCount(0);
    if (process.env.QUIZ_SHOTS) await row.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-level-returned.png` });
    expect(errors).toEqual([]);
  });
});
