import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Fill in the Blanks (Quiz Answers Board, Stage 4, slice T2), behind the quizTypes build switch,
   in Demo Mode's sample quiz Plant Cells Check: the Sentence, Make a Blank round a selected word and round the word
   the cursor is in, Also Accept, Word Bank, the points each blank earns, and Preview as a Student's boxes all one
   width; and that it fits at 1280 and 769 in the page's font and a wide one. The student's side:
   e2e/quiz-blanks.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-plant-cells';

async function teacherDemo(page) {
  // FV_CPU=4 runs the page on a CPU slowed four times (docs/testing.md, Timing): the list redrawn as the sentence is typed.
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
  // The switches before the first page, so Demo Mode's class is made with the sample quiz.
  await page.addInitScript(() =>
    ['quizzes', 'quizCreator2', 'quizTypes'].forEach(f => localStorage.setItem('fv-build-' + f, '1')),
  );
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => setStudentPageSwitch('sci8', true));
  await page.goto('/assignments?course=sci8');
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}

test.describe('the Quiz Creator’s Fill in the Blanks', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('Sentence, Make a Blank, Also Accept and Word Bank, and Preview as a Student', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await page.evaluate(
      aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(),
      AID,
    );
    await expect(page.locator('.qz')).toBeVisible();
    await page.locator('.quiz-row').nth(1).click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Fill in the Blanks');
    const sentence = open.locator('.qz-sentence');
    await expect(sentence).toHaveValue(
      'A plant cell has a [cell wall] outside its [cell membrane], and a large [vacuole] that stores water.',
    );
    await expect(open.locator('.qz-blank-word')).toHaveText(['cell wall', 'cell membrane', 'vacuole']);
    await expect(open.locator('#qz-per-' + (await open.getAttribute('data-k')))).toHaveText('1 Point per Blank');
    // The board's sizes: Make a Blank 32 px in dark text, each blank's row 40 px.
    const [make, row, color, text] = await page.evaluate(() => [
      document.querySelector('.qz-make').getBoundingClientRect().height,
      document.querySelector('.qz-blank-row').getBoundingClientRect().height,
      getComputedStyle(document.querySelector('.qz-make')).color,
      getComputedStyle(document.querySelector('.qz-edit')).color,
    ]);
    expect([make, row]).toEqual([32, 40]);
    expect(color).toBe(text);
    // Make a Blank round the word the cursor is in: "water" becomes a fourth blank, the cursor after it.
    await sentence.evaluate(el => {
      const at = el.value.indexOf('water') + 2;
      el.focus();
      el.setSelectionRange(at, at);
    });
    await open.locator('[data-qc="makeBlank"]').click();
    await expect(sentence).toHaveValue(
      'A plant cell has a [cell wall] outside its [cell membrane], and a large [vacuole] that stores [water].',
    );
    await expect(sentence).toBeFocused();
    await expect(open.locator('.qz-blank-word')).toHaveText(['cell wall', 'cell membrane', 'vacuole', 'water']);
    await expect(open.locator('[id^="qz-per-"]')).toHaveText('0.75 Points per Blank');
    // Round a selection of two words; a selection with a bracket in it changes nothing.
    await sentence.evaluate(el => {
      const at = el.value.indexOf('plant cell');
      el.focus();
      el.setSelectionRange(at, at + 'plant cell'.length);
    });
    await open.locator('[data-qc="makeBlank"]').click();
    await expect(sentence).toHaveValue(
      'A [plant cell] has a [cell wall] outside its [cell membrane], and a large [vacuole] that stores [water].',
    );
    await sentence.evaluate(el => {
      el.focus();
      el.setSelectionRange(0, 8);
    });
    await open.locator('[data-qc="makeBlank"]').click();
    await expect(open.locator('.qz-blank-word')).toHaveCount(5);
    // Also Accept on the cell membrane, kept with its blank as the sentence changed.
    const also = open.locator('[data-quiz-f="alt"]');
    await also.nth(2).fill('membrane, plasma membrane');
    await expect(also.nth(2)).toBeFocused();
    await open.locator('[data-qc="bank"]').click();
    await expect(open.locator('[data-qc="bank"]')).toHaveAttribute('aria-checked', 'true');
    const p = await page.evaluate(() => QuizBuilder._payload().questions[1]);
    const ids = p.body.parts.filter(x => typeof x === 'object').map(x => x.id);
    expect(ids).toHaveLength(5);
    expect(p.key.answer[ids[2]]).toEqual(['cell membrane', 'membrane', 'plasma membrane']);
    expect(p.body.bank).toEqual(['cell membrane', 'cell wall', 'plant cell', 'vacuole', 'water']);
    // Preview as a Student: the Word Bank and five boxes, every one the same width.
    await page.locator('[data-qc="preview"]').click();
    const q2 = page.locator('.qz-pv-q').nth(1);
    await expect(q2.locator('.qz-pv-bank li')).toHaveCount(5);
    const widths = await q2.locator('.qz-pv-gap').evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
    expect(widths).toHaveLength(5);
    expect(new Set(widths).size).toBe(1);
    expect(errors).toEqual([]);
  });

  for (const font of FONTS) {
    test(`fits at 1280 and 769 in the ${font} font`, async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize({ width: 1280, height: 900 });
      await teacherDemo(page);
      await useFont(page, font);
      await page.evaluate(
        aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(),
        AID,
      );
      await page.locator('.quiz-row').first().click();
      await page.locator('.qz-edit [data-qc="spelling"]').click();
      for (const width of [1280, 769]) {
        await page.setViewportSize({ width, height: 900 });
        const out = await page.evaluate(() => {
          const card = document.querySelector('.qz-edit').getBoundingClientRect();
          const bad = [];
          document
            .querySelectorAll(
              '.qz-edit .qz-sub, .qz-edit .qz-sentence, .qz-edit .qz-blank-row, .qz-edit .qz-blank-row > *, .qz-edit .qz-rules, .qz-edit .qz-chip',
            )
            .forEach(el => {
              const r = el.getBoundingClientRect();
              if (r.left < card.left - 1 || r.right > card.right + 1)
                bad.push(el.className + ' ' + r.right + '>' + card.right);
            });
          document
            .querySelectorAll('.qz-edit .qz-label, .qz-edit .qz-line-name, .qz-edit .qz-chip, .qz-edit .qz-mb-text')
            .forEach(el => {
              if (el.scrollWidth > el.clientWidth + 1) bad.push('cut: ' + el.textContent);
            });
          return bad;
        });
        expect(out, font + ' at ' + width).toEqual([]);
        if (process.env.QUIZ_SHOTS)
          await page
            .locator('.qz-edit')
            .screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-blanks-${font}-${width}.png` });
      }
    });
  }
});
