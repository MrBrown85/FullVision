import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { quizzesWaiting } from './demo-quizzes.js';

/* A question changed after students answered it, as the teacher sees it in the quiz's card, By Student (Stage 3;
   docs/decisions/2026-12-09-quiz-changed-while-writing.md), in Demo Mode: the teacher saves the sample quiz with
   question 1's words changed, through the app's own save (what the Quiz Creator calls), and each sent answer to it
   says "Answered Before the Change"; no other answer does. A save that changes only points or the key moves nothing.
   With quizBlocks off nothing of it shows. Run in the page's font and a wide one. */

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

const PLANT = 'sci8-quiz-plant-growth';
const CHIP = 'Answered Before the Change';

async function demo(page, store = {}) {
  await quizzesWaiting(page);
  await page.addInitScript(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), store);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
}

/* The sample quiz saved again as the Quiz Creator saves it, with `change` made to its questions first. */
function saveWith(page, change) {
  return page.evaluate(
    ([aid, change]) => {
      const cid = 'sci8';
      const r = QuizData.get(cid, aid);
      const p = { updated_at: r.quiz.updated_at };
      Object.keys(QuizData.defaults()).forEach(k => (p[k] = k in r.quiz ? r.quiz[k] : QuizData.defaults()[k]));
      if (r.passages && r.passages.length) p.passages = r.passages;
      p.questions = r.questions.map(q => {
        const out = { id: q.id, kind: q.kind, prompt: q.prompt, multiple: q.multiple === true, points: q.points };
        out.tag_id = q.tag_id;
        out.key = { answer: q.key.answer };
        if (q.key.tolerance != null) out.key.tolerance = q.key.tolerance;
        if (q.key.why) out.key.why = q.key.why;
        if (q.key.rules) out.key.rules = q.key.rules;
        if (q.body) out.body = q.body;
        if (q.passage_id) out.passage_id = q.passage_id;
        if (q.choices) out.choices = q.choices.map(c => ({ id: c.id, text: c.text }));
        return out;
      });
      const first = p.questions[0];
      if (change === 'words') first.prompt += ' Look again.';
      if (change === 'points') first.points = Number(first.points) + 1;
      const a = getAssessments(cid).find(x => x.id === aid);
      return { ok: QuizData.save(cid, aid, p, a.tagIds || a.tag_ids || []).ok, first: first.id };
    },
    [PLANT, change],
  );
}

async function openCard(page) {
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  const card = page.locator('#ac-' + PLANT + ' .quiz-grade');
  await expect(card).toBeVisible();
  return card;
}

for (const font of FONTS) {
  test(font + ' font: each sent answer to the changed question says Answered Before the Change', async ({ page }) => {
    await demo(page);
    await useFont(page, font);
    const before = await openCard(page);
    await expect(before.getByText(CHIP)).toHaveCount(0);
    await page.reload();
    await page.waitForSelector('[data-action="showNewForm"]');
    const saved = await saveWith(page, 'words');
    expect(saved.ok).toBe(true);
    await page.reload();
    await page.waitForSelector('[data-action="showNewForm"]');
    const card = await openCard(page);
    const answers = card.locator('.quiz-grade-answers > .quiz-ans');
    await expect(answers.first()).toBeVisible();
    const flagged = card.locator('.quiz-ans', { hasText: CHIP });
    await expect(flagged).toHaveCount(1);
    await expect(flagged.locator('.quiz-grade-qtext')).toContainText('Look again.');
    // The chip is whole and inside the answer.
    const fit = await flagged.evaluate(li => {
      const box = li.getBoundingClientRect();
      const tag = [...li.querySelectorAll('.quiz-tag')].find(t => t.textContent === 'Answered Before the Change');
      const r = tag.getBoundingClientRect();
      return r.left >= box.left - 1 && r.right <= box.right + 1 && tag.scrollWidth <= tag.clientWidth + 1;
    });
    expect(fit).toBe(true);
  });
}

test('a save that changes only points moves nothing', async ({ page }) => {
  await demo(page);
  expect((await saveWith(page, 'points')).ok).toBe(true);
  await page.reload();
  await page.waitForSelector('[data-action="showNewForm"]');
  const card = await openCard(page);
  await expect(card.locator('.quiz-grade-answers > .quiz-ans').first()).toBeVisible();
  await expect(card.getByText(CHIP)).toHaveCount(0);
});

test('with quizBlocks off nothing of it shows', async ({ page }) => {
  await demo(page, { 'fv-build-quizBlocks': '0' });
  expect((await saveWith(page, 'words')).ok).toBe(true);
  await page.reload();
  await page.waitForSelector('[data-action="showNewForm"]');
  const card = await openCard(page);
  await expect(card.locator('.quiz-grade-answers > .quiz-ans').first()).toBeVisible();
  await expect(card.getByText(CHIP)).toHaveCount(0);
});
