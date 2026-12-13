import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { quizCardOn } from './demo-quizzes.js';
import { quizCardOff } from './quiz-card-off.js';
import { appBooted } from './app-booted.js';

/* Results by Question on the Class Results panel (Quiz Answers Board, slice G9), in Demo Mode with the sample
   quiz (Plant Growth Quick Check, seeded answers): one row a question in quiz order with its counts, share
   right and most picked wrong answer; a row opens the quiz's results on that question (the quizCard switch
   is off); a piece that is not a quiz has no such section. Run in the page's font and in a wide one. */
test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

const AID = 'sci8-quiz-plant-growth';

async function openPanel(page, aid, card = false) {
  await (card ? quizCardOn(page) : quizCardOff(page));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true);
    window.Router.navigate('/gradebook?course=sci8');
  });
  await page.waitForSelector('#gb-data .gb-stats-row td[data-aid="sci8a4"]');
  await page.evaluate(id => ClassResults.open('sci8', id), aid);
  await expect(page.locator('#class-results')).toBeVisible();
}

for (const font of FONTS) {
  test('a quiz piece lists each question with its counts, and a row opens it, ' + font + ' font', async ({ page }) => {
    await openPanel(page, AID);
    await useFont(page, font);
    const rows = page.locator('.crq-row');
    await expect(rows.first()).toBeVisible();
    const total = await page.evaluate(aid => QuizData.get('sci8', aid).questions.length, AID);
    await expect(rows).toHaveCount(total);
    await expect(page.locator('.crq .cr-sh h3')).toContainText('Results by Question');
    // Every row is a 44 px target and nothing runs past the panel.
    for (const box of await rows.evaluateAll(els => els.map(e => e.getBoundingClientRect().height)))
      expect(box).toBeGreaterThanOrEqual(44);
    expect(await page.locator('#class-results').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // The competency stays beside the prompt, and Most Picked Wrong takes at most two lines.
    const beside = await page.locator('.crq-q').evaluateAll(els =>
      els.every(q => {
        const tag = q.querySelector('.crq-tag');
        return !tag || tag.getBoundingClientRect().top < q.querySelector('.crq-stem').getBoundingClientRect().bottom;
      }),
    );
    expect(beside).toBe(true);
    const lines = await page
      .locator('.crq-top')
      .evaluateAll(els => els.map(e => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));
    for (const n of lines) expect(n).toBeLessThanOrEqual(2.05);
    // The numbers are the results screen's own: the first row's Right count and share.
    const want = await page.evaluate(aid => ClassResultsQuiz.stats(QuizResults.model('sci8', aid))[0], AID);
    const label = await rows.first().getAttribute('aria-label');
    expect(label).toContain(want.right + ' Right, ' + want.partly + ' Partly Right, ' + want.wrong + ' Not Right');
    // The row opens the quiz's results on By Question, with the switch off.
    await rows.nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.quiz-results-overlay')).toBeVisible();
    await expect(page.locator('[data-quiz-view="question"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.quiz-q-list > li').nth(1)).toBeFocused();
  });
}

test('with the quizCard switch on, a row opens the card on that question', async ({ page }) => {
  await openPanel(page, AID, true);
  await page.locator('.crq-row').nth(1).click();
  await expect(page).toHaveURL(/\/assignments/);
  await expect(page.locator('#ac-' + AID + ' [data-qq="view"][data-view="question"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#ac-' + AID + ' [data-qq="question"][data-n="1"]')).toHaveAttribute(
    'aria-current',
    'true',
  );
});

test('a piece that is not a quiz has no Results by Question', async ({ page }) => {
  await openPanel(page, 'sci8a4');
  await expect(page.locator('.cr-sh').first()).toBeVisible();
  await expect(page.locator('.crq')).toHaveCount(0);
});

/* Text Assessed by Level (behind quizTypes), Demo Mode's Explaining Plant Growth: the level counts each named beside
   their colour, the legend naming every colour, and the row inside the panel, in the page's font and a wide one. */
for (const font of FONTS)
  for (const width of [1440, 1280])
    test(`a question by level names its levels beside their counts, at ${width} in the ${font} font`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => ['quizzes', 'quizTypes'].forEach(f => localStorage.setItem('fv-build-' + f, '1')));
      await openPanel(page, 'sci8-quiz-growth-explain');
      await useFont(page, font);
      const rows = page.locator('.crq-row').filter({ has: page.locator('.crq-lvs') });
      const want = await page.evaluate(() =>
        ClassResultsQuiz.stats(QuizResults.model('sci8', 'sci8-quiz-growth-explain'))
          .filter(x => x.levels)
          .map(r => r.levels.map((c, i) => scoreLevelText(i + 1, 0) + c)),
      );
      expect(want.length).toBeGreaterThan(0);
      await expect(rows).toHaveCount(want.length);
      for (let i = 0; i < want.length; i++) {
        const said = await rows.nth(i).locator('.crq-lvs .crq-n').allInnerTexts();
        expect(said.slice(0, 4).map(t => t.replace(/\s+/g, ''))).toEqual(want[i]);
      }
      const row = rows.first();
      await expect(page.locator('.crq-key')).toContainText('Proficient');
      await expect(page.locator('.crq-key')).toContainText('No Answer');
      // Inside the panel, and each count inside its row.
      expect(await page.locator('#class-results').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const out = await row.evaluate(el => {
        const b = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('.crq-n, .crq-bar'))
          .map(x => x.getBoundingClientRect())
          .filter(c => c.left < b.left - 1 || c.right > b.right + 1).length;
      });
      expect(out).toBe(0);
    });
