import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* A picture on a question on the student's page (Quiz Answers Board, Stage 4, slice T6; board Types2), behind the
   quizTypes build switch, in Demo Mode: the sample quiz's bean-trial question shows its picture under its words, with
   its Description as the picture's alt text; View Full Size opens it alone over the page with Close focused, and
   Escape, Close or a press outside it close it, the focus back on View Full Size; the picture, its card and View Full
   Size fit at each Text Size in the page's font and a wide one, at 390 px and the 246 px the largest Text Size lays
   out at; then sent, returned, and the picture under its question read back. In WebKit too
   (e2e/webkit/student/quiz-picture.txt). The Quiz Creator's side: e2e/quiz-creator-picture.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const WORDS = /^Bar graph of the bean plants after three weeks/;
const PROMPT = 'What was different between the two trays?';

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
const card = page => page.locator('.sp-quiz-q').filter({ hasText: PROMPT });
/** The picture has its bytes: drawn at more than nothing. */
const drawn = loc => loc.evaluate(img => img.complete && img.naturalWidth > 0);

test.describe('a picture on a question, on the student’s page', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('under the words, named by its Description; View Full Size, and the ways to close it', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    const c = card(page);
    const pic = c.locator('.sp-quiz-pic');
    const img = pic.getByRole('img', { name: WORDS });
    await expect(img).toBeVisible();
    await expect.poll(() => drawn(img)).toBe(true);
    // Under the question's words, above its choices.
    const order = await c.evaluate(el => {
      const at = s => Array.from(el.querySelectorAll('*')).indexOf(el.querySelector(s));
      return [at('.sp-q'), at('.sp-quiz-pic'), at('[role="radio"]')];
    });
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    // No other question has a picture.
    await expect(page.locator('.sp-quiz-pic')).toHaveCount(1);
    const zoom = pic.getByRole('button', { name: 'View Full Size' });
    await zoom.click();
    const big = page.getByRole('dialog', { name: 'Picture, Full Size' });
    await expect(big).toBeVisible();
    await expect(big.getByRole('button', { name: 'Close' })).toBeFocused();
    await expect(big.getByRole('img', { name: WORDS })).toBeVisible();
    // Tab stays on Close while it is open.
    await page.keyboard.press('Tab');
    await expect(big.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(big).toHaveCount(0);
    await expect(zoom).toBeFocused();
    await zoom.click();
    await big.getByRole('button', { name: 'Close' }).click();
    await expect(big).toHaveCount(0);
    await expect(zoom).toBeFocused();
    await zoom.click();
    await page.mouse.click(10, 820); // outside the picture
    await expect(big).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`the picture and View Full Size inside the card, in the ${font} font at ${size} Text Size`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await sampleOn(page, font === 'wide');
        await openDemo(page, { size }, 'demo-card');
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        const c = card(page);
        const img = c.locator('.sp-quiz-pic-img');
        await expect.poll(() => drawn(img)).toBe(true);
        for (const width of [390, 246]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            'the page at ' + width,
          ).toBeLessThanOrEqual(width);
          const fit = await c.evaluate(el => {
            const r = el.getBoundingClientRect();
            const f = el.querySelector('.sp-quiz-pic').getBoundingClientRect();
            const kids = Array.from(el.querySelectorAll('.sp-quiz-pic, .sp-quiz-pic-img, .sp-quiz-pic-zoom'));
            return {
              over: el.scrollWidth - el.clientWidth,
              inside: kids.every(k => {
                const b = k.getBoundingClientRect();
                return b.left >= r.left - 1 && b.right <= r.right + 1;
              }),
              zoomInPic: (z => z.left >= f.left && z.right <= f.right && z.top >= f.top)(
                el.querySelector('.sp-quiz-pic-zoom').getBoundingClientRect(),
              ),
            };
          });
          expect(fit.over, 'the card at ' + width).toBeLessThanOrEqual(0);
          expect(fit.inside, 'inside the card at ' + width).toBe(true);
          expect(fit.zoomInPic, 'View Full Size on the picture at ' + width).toBe(true);
          const z = await c.locator('.sp-quiz-pic-zoom').boundingBox();
          expect(Math.min(z.width, z.height), 'View Full Size is a 44 px target at ' + width).toBeGreaterThanOrEqual(
            44,
          );
          // Full size: the picture inside the window, Close a 44 px target.
          await c.locator('.sp-quiz-pic-zoom').click();
          const big = page.locator('.sp-quiz-big');
          const b = await big.locator('.sp-quiz-big-img').boundingBox();
          expect(b.x, 'full size inside at ' + width).toBeGreaterThanOrEqual(0);
          expect(b.x + b.width, 'full size inside at ' + width).toBeLessThanOrEqual(width + 1);
          expect((await big.locator('.sp-quiz-big-close').boundingBox()).height).toBeGreaterThanOrEqual(44);
          if (process.env.QUIZ_SHOTS)
            await page.screenshot({
              path: `${process.env.QUIZ_SHOTS}/student-picture-big-${font}-${size}-${width}.png`,
            });
          await page.keyboard.press('Escape');
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await c.scrollIntoViewIfNeeded();
          await c.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-picture-${font}-${size}.png` });
        }
        expect(errors).toEqual([]);
      });
    }

  test('returned: the picture under its question, read back', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await card(page).getByRole('radio', { name: 'The light they got' }).click();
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
    const row = page.locator('.sp-quiz-ra').filter({ hasText: PROMPT });
    const img = row.getByRole('img', { name: WORDS });
    await expect(img).toBeVisible();
    await expect.poll(() => drawn(img)).toBe(true);
    await row.getByRole('button', { name: 'View Full Size' }).click();
    await expect(page.getByRole('dialog', { name: 'Picture, Full Size' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
