import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';

/* The student's Matching (Quiz Answers Board, Stage 4, slice T3), behind the quizTypes build switch, in Demo Mode:
   the sample quiz's last question, each item with a drop-down of the matches in the try's order, every drop-down
   44 px tall and inside the card, at each Text Size in the page's font and a wide one, at 390 px and the 246 px the
   largest Text Size lays out at; a match picked twice leaves the first item (Matches Can Repeat is off); then sent,
   returned, and read back item by item. In WebKit too (e2e/webkit/student/quiz-match.txt). The Quiz Creator's side:
   e2e/quiz-creator-match.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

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

const ITEMS = ['Nucleus', 'Mitochondria', 'Cell membrane', 'Chloroplast'];

test.describe('the student’s Matching', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const font of ['own', 'wide'])
    for (const size of ['normal', 'large', 'larger']) {
      test(`a drop-down for each item, inside the card, kept as picked, in the ${font} font at ${size} Text Size`, async ({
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
        const picks = page.locator('select[data-kind="match"]');
        await expect(picks).toHaveCount(4);
        for (const [i, item] of ITEMS.entries()) {
          await expect(page.getByLabel(item, { exact: true })).toHaveAttribute('data-kind', 'match');
          await expect(picks.nth(i).locator('option').first()).toHaveText('Choose');
        }
        // The matches are mixed: never the teacher's order, which lines each up with its item.
        const listed = await picks.first().locator('option').allTextContents();
        expect(listed).toHaveLength(6);
        expect(listed.slice(1, 5)).not.toEqual([
          'Holds the cell’s instructions',
          'Releases energy from food',
          'Controls what enters and leaves',
          'Makes food from light',
        ]);
        await picks.nth(1).selectOption({ label: 'Releases energy from food' });
        await expect(page.locator('#sp-quiz-count')).toHaveText('1 of 13 answered');
        // Matches Can Repeat is off: the same match picked for Nucleus leaves Mitochondria, which goes back to Choose
        // and says so under it, in a status a screen reader reads, inside the card at 246 px.
        await picks.first().selectOption({ label: 'Releases energy from food' });
        await expect(picks.nth(1)).toHaveValue('');
        const lost = page.locator('#' + (await picks.nth(1).getAttribute('aria-describedby')));
        await expect(lost).toHaveText('Its match went to Nucleus. Choose again.');
        await expect(lost).toHaveAttribute('role', 'status');
        await expect(lost).toBeVisible();
        await page.setViewportSize({ width: 246, height: 844 });
        const box = await page.locator('.sp-quiz-q', { has: picks.first() }).boundingBox();
        const said = await lost.boundingBox();
        expect(said.x + said.width, 'the line under Mitochondria at 246').toBeLessThanOrEqual(box.x + box.width + 1);
        await page.setViewportSize({ width: 390, height: 844 });
        await picks.nth(1).selectOption({ label: 'Controls what enters and leaves' });
        await expect(lost).toHaveText('');
        await expect(page.locator('#sp-quiz-saved')).toContainText('Saved');
        const card = page.locator('.sp-quiz-q', { has: picks.first() });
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
          for (const p of await picks.all()) {
            const r = await p.boundingBox();
            expect(r.height, 'a drop-down’s height at ' + width).toBeGreaterThanOrEqual(44);
            expect(r.x >= inner.left && r.x + r.width <= inner.right + 1, 'a drop-down at ' + width).toBe(true);
          }
          for (const l of await page.locator('.sp-quiz-pair-item').all()) {
            const r = await l.boundingBox();
            expect(r.x + r.width, 'an item at ' + width).toBeLessThanOrEqual(inner.right + 1);
          }
          // On a phone each drop-down has the line to itself, so a picked match has the most room.
          const whole = await picks.nth(1).evaluate(el => el.getBoundingClientRect().width);
          expect(whole, 'the drop-down’s width at ' + width).toBeGreaterThan((inner.right - inner.left) * 0.75);
          expect(
            await card.evaluate(el => el.scrollWidth - el.clientWidth),
            'the card at ' + width,
          ).toBeLessThanOrEqual(0);
        }
        if (process.env.QUIZ_SHOTS) {
          await page.setViewportSize({ width: 390, height: 844 });
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `${process.env.QUIZ_SHOTS}/student-match-${font}-${size}.png` });
        }
        // Back and in again: the matches are as picked.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-act="quiz-back"]').click();
        await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
        await page.getByRole('button', { name: /^Carry On at Question \d+$/ }).click();
        const again = page.locator('select[data-kind="match"]');
        await expect(again.first().locator('option:checked')).toHaveText('Releases energy from food');
        await expect(again.nth(1).locator('option:checked')).toHaveText('Controls what enters and leaves');
        await expect(again.nth(2)).toHaveValue('');
        expect(errors).toEqual([]);
      });
    }

  test('with Matches Can Repeat on, two items keep the same match', async ({ page }) => {
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    const kept = await page.evaluate(() => {
      const q = JSON.parse(JSON.stringify(StudentQuizMatch.SAMPLE.question));
      q.body.reuse = true;
      const box = document.createElement('div');
      box.setAttribute('data-qbox', q.id);
      // html-safe: the sample's own words, through StudentQuizMatch's esc
      box.innerHTML = StudentQuizMatch.body(q, {});
      document.body.appendChild(box);
      const picks = Array.from(box.querySelectorAll('select'));
      picks[0].value = 'dq8-m2';
      StudentQuizMatch.value(q, picks[0]);
      picks[1].value = 'dq8-m2';
      const out = StudentQuizMatch.value(q, picks[1]);
      box.remove();
      return out;
    });
    expect(kept).toEqual({ 'dq8-i1': 'dq8-m2', 'dq8-i2': 'dq8-m2' });
  });

  test('returned: your matches and the right ones, item by item', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await sampleOn(page, false);
    await openDemo(page, {}, 'demo-card');
    await page.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
    await page.locator('select[data-kind="match"]').first().selectOption({ label: 'Holds the cell’s instructions' });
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
    const row = page.locator('.sp-quiz-ra', { hasText: 'Match each part of the cell to its job.' });
    await expect(row.locator('.sp-quiz-ra-n')).toContainText('Partly Right');
    await expect(row.locator('.sp-quiz-ra-yours')).toHaveText(
      'Your answer: Nucleus → Holds the cell’s instructions; Mitochondria → Releases energy from food; ' +
        'Cell membrane → Controls what enters and leaves; Chloroplast → Stores water for the whole plant',
    );
    await expect(row.locator('.sp-quiz-ra-key')).toHaveText(
      'Right Answer: Nucleus → Holds the cell’s instructions; Mitochondria → Releases energy from food; ' +
        'Cell membrane → Controls what enters and leaves; Chloroplast → Makes food from light',
    );
    expect(errors).toEqual([]);
  });
});
