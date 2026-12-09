import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* A question the teacher changes while the student writes (Stage 3, artboard PhoneChanged), on the student page in
   Demo Mode with the live site's CSP, at 320 and 390 px, at each Text Size, in the page's font and a wide one. The
   student answers question "Which of these do plants need to grow?" (Pick all that apply), the demo teacher changes
   it (StudentPage._test.quizDemoChange), and the student's next save finds it: the card shows the new words,
   Changed where Answered stood and "Your teacher changed this question. Check your answer." under the words, the
   two picks still on, and Keep My Answer beside the note. Opened again, Pick Up Where You Left Off says "1 Question
   Changed" and Carry On goes to it. Answered again, or Keep My Answer pressed, the notice goes and the answer stays. A box being typed in is not drawn again under the student;
   the new words come once it loses focus. Nothing is sent to a server. Runs in WebKit too (e2e/webkit/student/). */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const NOTE = 'Your teacher changed this question. Check your answer.';
const NEW_WORDS = 'Which of these do all plants need to grow?';

async function wide(page) {
  await page.addInitScript(css => {
    const put = () => {
      const t = document.createElement('style');
      t.textContent = css;
      document.documentElement.appendChild(t);
    };
    if (document.documentElement) put();
    else document.addEventListener('DOMContentLoaded', put);
  }, WIDE);
}

const start = page => page.locator('[data-act="quiz-open"]').locator('visible=true').first();
const card = (page, id) => page.locator('[data-qbox="' + id + '"]');

/* The card's head row and note on the screen, the chip whole, and the page never scrolls sideways. */
const fit = (page, id) =>
  page.evaluate(qid => {
    const W = document.documentElement.clientWidth;
    const out = [];
    const c = document.querySelector('[data-qbox="' + qid + '"]');
    if (!c) return ['no card'];
    const box = c.getBoundingClientRect();
    c.querySelectorAll('.sp-quiz-qn, .sp-quiz-qn > *, .sp-quiz-chg, .sp-quiz-chg-note, .sp-quiz-keep').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > box.right + 1 || r.left < box.left - 1)) out.push(el.className + ' outside its card');
    });
    const chip = c.querySelector('.sp-quiz-chg');
    if (chip && chip.scrollWidth > chip.clientWidth + 1) out.push('the chip is cut');
    const keep = c.querySelector('.sp-quiz-keep');
    if (keep && keep.getBoundingClientRect().height < 44) out.push('Keep My Answer is under 44 px');
    if (keep && keep.scrollWidth > keep.clientWidth + 1) out.push('Keep My Answer is cut');
    if (document.documentElement.scrollWidth > W + 1) out.push('the page scrolls sideways');
    return out;
  }, id);

for (const width of [320, 390]) {
  for (const size of ['normal', 'large', 'larger']) {
    for (const font of ['own', 'wide']) {
      test(`${width} px at ${size}, ${font} font: a question changed after it was answered says so, and the answer stays`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 });
        const posts = [];
        page.on('request', req => {
          if (/functions\/v1\//.test(req.url())) posts.push(req.url());
        });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        if (font === 'wide') await wide(page);
        await openDemo(page, { size }, 'demo-card');
        await start(page).click();
        const two = card(page, 'dq2');
        await two.locator('[data-act="quiz-pick"]').nth(0).click();
        await two.locator('[data-act="quiz-pick"]').nth(1).click();
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        expect(await page.evaluate(w => StudentPage._test.quizDemoChange('dq2', w), NEW_WORDS)).toBe(true);
        // The next save finds it.
        await card(page, 'dq1').locator('[data-act="quiz-pick"]').first().click();
        await expect(two.locator('.sp-q')).toHaveText(NEW_WORDS);
        await expect(two.locator('.sp-quiz-chg')).toHaveText('Changed');
        await expect(two.locator('.sp-quiz-st')).toHaveCount(0);
        await expect(two.locator('.sp-quiz-chg-note')).toHaveText(NOTE);
        await expect(two.locator('[data-act="quiz-pick"][aria-checked="true"]')).toHaveCount(2);
        // The button pressed keeps its focus through the page drawn again.
        expect(
          await page.evaluate(
            () => document.activeElement && document.activeElement.closest('[data-qbox]').getAttribute('data-qbox'),
          ),
        ).toBe('dq1');
        await two.scrollIntoViewIfNeeded();
        expect(await fit(page, 'dq2')).toEqual([]);
        await expect(two.locator('[data-act="quiz-keep"]')).toHaveText('Keep My Answer');
        // Still so when the quiz is opened again: Pick Up Where You Left Off says so, and Carry On goes there.
        await page.locator('[data-act="quiz-back"]').click();
        await start(page).click();
        await expect(page.locator('.sp-quiz-body .sp-quiz-chg')).toHaveText('1 Question Changed');
        await page.locator('[data-act="quiz-carry-on"]').click();
        await expect(card(page, 'dq2').locator('.sp-quiz-chg')).toHaveText('Changed');
        await expect(card(page, 'dq2')).toBeInViewport();
        // Answered again: the notice goes.
        await card(page, 'dq2').locator('[data-act="quiz-pick"]').nth(3).click();
        await expect(card(page, 'dq2').locator('.sp-quiz-chg')).toHaveCount(0);
        await expect(card(page, 'dq2').locator('.sp-quiz-chg-note')).toHaveCount(0);
        await expect(card(page, 'dq2').locator('.sp-quiz-st')).toHaveText('Answered');
        expect(posts).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  }
}

for (const rate of [1, 5]) {
  test(`CPU ${rate}x: a box being typed in is not drawn again under the student; the new words come once it loses focus`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDemo(page, {}, 'demo-card');
    // Slowed four to six times in Chromium (docs/testing.md, Timing); WebKit runs it at its own speed.
    if (rate > 1 && browserName === 'chromium')
      await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
    await start(page).click();
    await card(page, 'dq1').locator('[data-act="quiz-pick"]').first().click();
    await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
    await page.evaluate(() =>
      StudentPage._test.quizDemoChange('dq1', 'Which graph best shows how the height changes?'),
    );
    const box = card(page, 'dq4').locator('input');
    await box.click();
    await box.pressSequentially('1');
    await expect(card(page, 'dq1').locator('.sp-quiz-chg')).toHaveText('Changed');
    // The box was not drawn again: the same element, still focused, still holding what was typed; the words wait.
    await box.pressSequentially('0');
    await expect(box).toHaveValue('10');
    await expect(box).toBeFocused();
    await expect(card(page, 'dq1').locator('.sp-q')).not.toHaveText('Which graph best shows how the height changes?');
    await card(page, 'dq3').locator('[data-act="quiz-pick"]').first().click();
    await expect(card(page, 'dq1').locator('.sp-q')).toHaveText('Which graph best shows how the height changes?');
    await expect(card(page, 'dq4').locator('input')).toHaveValue('10');
    await expect(card(page, 'dq1').locator('.sp-quiz-chg-note')).toHaveText(NOTE);
  });
}

for (const rate of [1, 5]) {
  test(`CPU ${rate}x: typing in the changed question keeps the notice until the new words are shown`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDemo(page, {}, 'demo-card');
    if (rate > 1 && browserName === 'chromium')
      await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
    await start(page).click();
    const four = card(page, 'dq4');
    const box = four.locator('input');
    await box.click();
    await box.pressSequentially('1');
    await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
    await page.evaluate(() =>
      StudentPage._test.quizDemoChange(
        'dq4',
        'Three plants grew 2.5 cm, 3.5 cm and 4.5 cm. How many centimetres in all?',
      ),
    );
    // Still typing in it: the save finds the change; the notice comes at once, the words wait for the box to lose focus.
    await box.pressSequentially('0');
    await expect(four.locator('.sp-quiz-chg')).toHaveText('Changed');
    await box.pressSequentially('.5');
    await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
    await page.waitForTimeout(1200);
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('10.5');
    // Every save while the old words show names the old version: the notice stays.
    await expect(four.locator('.sp-quiz-chg')).toHaveText('Changed');
    await expect(four.locator('.sp-q')).not.toContainText('4.5 cm');
    // Focus leaves the box: the new words come, and the notice is still there to read.
    await card(page, 'dq3').locator('[data-act="quiz-pick"]').first().click();
    await expect(four.locator('.sp-q')).toContainText('4.5 cm');
    await expect(four.locator('.sp-quiz-chg')).toHaveText('Changed');
    await expect(four.locator('.sp-quiz-chg-note')).toHaveText(NOTE);
    await expect(four.locator('input')).toHaveValue('10.5');
    // Answered again on the new words: it goes.
    await four.locator('input').fill('11');
    await card(page, 'dq3').locator('[data-act="quiz-pick"]').nth(1).click();
    await expect(four.locator('.sp-quiz-chg')).toHaveCount(0);
  });
}

test('Keep My Answer clears the notice and keeps the answer, here and when the quiz is opened again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, {}, 'demo-card');
  await start(page).click();
  const two = card(page, 'dq2');
  await two.locator('[data-act="quiz-pick"]').nth(0).click();
  await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
  await page.evaluate(w => StudentPage._test.quizDemoChange('dq2', w), NEW_WORDS);
  await card(page, 'dq1').locator('[data-act="quiz-pick"]').first().click();
  await expect(two.locator('.sp-quiz-chg')).toHaveText('Changed');
  await two.locator('[data-act="quiz-keep"]').click();
  await expect(two.locator('.sp-quiz-chg')).toHaveCount(0);
  await expect(two.locator('.sp-quiz-chg-note')).toHaveCount(0);
  await expect(two.locator('.sp-quiz-st')).toHaveText('Answered');
  await expect(two.locator('[data-act="quiz-pick"][aria-checked="true"]')).toHaveCount(1);
  // The focus stays in the question, on its own answer.
  expect(await page.evaluate(() => document.activeElement.closest('[data-qbox]').getAttribute('data-qbox'))).toBe(
    'dq2',
  );
  await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
  await page.locator('[data-act="quiz-back"]').click();
  await start(page).click();
  await expect(page.locator('.sp-quiz-body .sp-quiz-chg')).toHaveCount(0);
  await page.locator('[data-act="quiz-carry-on"]').click();
  await expect(card(page, 'dq2').locator('.sp-quiz-chg')).toHaveCount(0);
  await expect(card(page, 'dq2').locator('[data-act="quiz-pick"][aria-checked="true"]')).toHaveCount(1);
});

test('with quizBlocks off nothing of it shows', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fv-build-quizBlocks', '0'));
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, {}, 'demo-card');
  await start(page).click();
  await card(page, 'dq2').locator('[data-act="quiz-pick"]').first().click();
  await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
  await page.evaluate(() => StudentPage._test.quizDemoChange('dq2', 'Which of these do all plants need to grow?'));
  await card(page, 'dq1').locator('[data-act="quiz-pick"]').first().click();
  await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
  await page.locator('[data-act="quiz-back"]').click();
  await start(page).click();
  if (await page.locator('[data-act="quiz-carry-on"]').count())
    await page.locator('[data-act="quiz-carry-on"]').click();
  await expect(card(page, 'dq2').locator('.sp-q')).toHaveText('Which of these do all plants need to grow?');
  await expect(page.locator('.sp-quiz-chg, .sp-quiz-chg-note')).toHaveCount(0);
});
