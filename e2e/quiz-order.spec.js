import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Ordering (Quiz Answers Board, Stage 4, slice T4), behind the quizTypes build switch, in Demo Mode:
   the sample quiz's last question, its items in the try's order (never the right one) with Move Up and Move Down,
   every button 44 px and inside the card, at each Text Size in the page's font and a wide one, at 390 px and the 246
   px the largest Text Size lays out at; a move by the keyboard keeps the focus on the button pressed, says the new
   place and makes the answer; an untouched order is no answer; then sent, returned, and read back place by place. In
   WebKit too (e2e/webkit/student/quiz-order.txt). The Quiz Creator's side: e2e/quiz-creator-order.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/* No shadows, which nothing here looks at: Linux WebKit draws in software, and with them each frame of a move took a third
   of a second, each tap five, and a test 57 to 84 s of its 90 (issue 2671). On a Mac a frame takes 17 ms either way. */
const NO_SHADOWS = '*, *::before, *::after { box-shadow: none !important; }';

async function sampleOn(page, wide) {
  const css = (process.env.QUIZ_SHOTS ? '' : NO_SHADOWS) + (wide ? WIDE : '');
  await page.addInitScript(css => {
    try {
      localStorage.setItem('fv-build-quizzes', '1');
      localStorage.setItem('fv-build-quizTypes', '1');
    } catch (e) {
      /* about:blank has no storage */
    }
    const put = () => {
      const t = document.createElement('style');
      t.textContent = css;
      document.documentElement.appendChild(t);
    };
    if (document.documentElement) put();
    else document.addEventListener('DOMContentLoaded', put);
  }, css);
}

const STEPS = ['Ask a question', 'Make a prediction', 'Run the test', 'Record the results', 'Draw a conclusion'];
const PROMPT = 'Put the steps of a fair test in order.';
const words = card => card.locator('.sp-quiz-ord-t').allTextContents();

test.describe('the student’s Ordering', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`Move Up and Move Down, 44 px and inside the card, in the ${font} font at ${size} Text Size`, async ({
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
        await expect(card.locator('.sp-quiz-ord')).toHaveCount(5);
        // The try's order: every step, mixed, never the right order; not an answer until a move.
        const start = await words(card);
        expect(start.slice().sort()).toEqual(STEPS.slice().sort());
        expect(start).not.toEqual(STEPS);
        await expect(card.locator('.sp-quiz-st')).toHaveText('Not Answered');
        await expect(page.locator('#sp-quiz-count')).toHaveText('0 of 13 answered');
        // By the keyboard: the second item down, the focus kept on its Move Down, the new place said.
        const down = card.getByRole('button', { name: 'Move ' + start[1] + ' down' });
        await down.focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => words(card)).toEqual([start[0], start[2], start[1], start[3], start[4]]);
        await expect(down).toBeFocused();
        await expect(card.locator('.sp-quiz-said')).toHaveText(start[1] + ' moved to 3 of 5.');
        await expect(card.locator('.sp-quiz-st')).toHaveText('Answered');
        await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 13 answered');
        // The first item's Move Up does nothing: it is first, and says so.
        const top = card.getByRole('button', { name: 'Move ' + start[0] + ' up' });
        await expect(top).toHaveAttribute('aria-disabled', 'true');
        await top.focus();
        await page.keyboard.press('Enter');
        await expect(top).toBeFocused();
        await expect(card.locator('.sp-quiz-said')).toHaveText(start[0] + ' is 1 of 5.');
        // Into the right order, a tap at a time.
        for (let i = 0; i < STEPS.length; i++) {
          let at = (await words(card)).indexOf(STEPS[i]);
          while (at > i) {
            await card.getByRole('button', { name: 'Move ' + STEPS[i] + ' up' }).click();
            at -= 1;
          }
        }
        await expect.poll(() => words(card)).toEqual(STEPS);
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        // Measured at rest, once the last move's glide has landed.
        await card.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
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
          for (const b of await card.locator('[data-act="quiz-move"]').all()) {
            const r = await b.boundingBox();
            expect(r.height, 'a button’s height at ' + width).toBeGreaterThanOrEqual(44);
            expect(r.width, 'a button’s width at ' + width).toBeGreaterThanOrEqual(44);
            expect(r.x >= inner.left && r.x + r.width <= inner.right + 1, 'a button at ' + width).toBe(true);
          }
          for (const t of await card.locator('.sp-quiz-ord-t').all()) {
            const r = await t.boundingBox();
            expect(r.x + r.width, 'an item at ' + width).toBeLessThanOrEqual(inner.right + 1);
          }
          expect(
            await card.evaluate(el => el.scrollWidth - el.clientWidth),
            'the card at ' + width,
          ).toBeLessThanOrEqual(0);
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-order-${font}-${size}.png` });
        }
        // Back and in again: the order is as left.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-act="quiz-back"]').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.getByRole('button', { name: /^Continue at Question \d+$/ }).click();
        await expect.poll(() => words(page.locator('.sp-quiz-q', { hasText: PROMPT }))).toEqual(STEPS);
        expect(errors).toEqual([]);
      });
    }

  test('a move glides each of the two items from where it was; with Reduce Motion they fade in place', async ({
    page,
    browserName,
  }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    const card = page.locator('.sp-quiz-q', { hasText: PROMPT });
    // In Chromium with the CPU slowed six times, as a school Chromebook can be; the press and the read in one task.
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const press = () =>
      card.evaluate(el => {
        const rows = Array.from(el.querySelectorAll('.sp-quiz-ord'));
        const gap = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
        rows[0].querySelector('[data-d="1"]').click();
        const moves = el.getAnimations({ subtree: true }).map(a => a.effect.getKeyframes()[0]);
        return { gap, moves: moves.map(k => k.transform || 'opacity ' + k.opacity) };
      });
    const glide = await press();
    // The first item starts a row up from where it lands, the second a row down: each from where it was.
    expect(glide.moves.map(t => Math.round(Number((/translateY\((-?[\d.]+)px\)/.exec(t) || [])[1])))).toEqual([
      -Math.round(glide.gap),
      Math.round(glide.gap),
    ]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The first glide must be over before the second press: on a slow machine (WebKit on a GitHub runner) 300 ms
    // is not enough, and the first glide's translateY was read as the calm press's.
    await page.waitForFunction(
      () =>
        !document
          .getAnimations()
          .some(a => a.playState === 'running' && isFinite(a.effect.getComputedTiming().endTime)),
    );
    await page.waitForTimeout(300);
    const calm = await press();
    expect(calm.moves.some(t => /translateY/.test(t))).toBe(false);
    expect(calm.moves).toEqual(['opacity 0.45', 'opacity 0.45']);
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  test('a jump to an unanswered ordering takes the focus to its first Move button that moves', async ({ page }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    const card = page.locator('.sp-quiz-q', { hasText: PROMPT });
    const pos = await card.getAttribute('data-pos');
    const first = (await words(card))[0];
    // Send Answers lists the questions not answered; its link to this one jumps back to it.
    await page.locator('[data-act="quiz-send-ask"]').click();
    await page.locator('[data-act="quiz-jump"][data-pos="' + pos + '"]').click();
    await expect(card.getByRole('button', { name: 'Move ' + first + ' down' })).toBeFocused();
  });

  test('returned: your order and the right one, place by place', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    const card = page.locator('.sp-quiz-q', { hasText: PROMPT });
    await card.locator('[data-act="quiz-move"][data-d="1"]').first().click();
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
    await expect(row.locator('.sp-quiz-ra-n')).toContainText('Partly Right');
    await expect(row.locator('.sp-quiz-ra-yours')).toHaveText(
      'Your answer: 1. Ask a question; 2. Make a prediction; 3. Run the test; 4. Draw a conclusion; ' +
        '5. Record the results',
    );
    await expect(row.locator('.sp-quiz-ra-key')).toHaveText(
      'Right Answer: 1. Ask a question; 2. Make a prediction; 3. Run the test; 4. Record the results; ' +
        '5. Draw a conclusion',
    );
    expect(errors).toEqual([]);
  });
});
