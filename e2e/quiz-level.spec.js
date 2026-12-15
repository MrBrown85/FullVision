import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { quizzesWaiting } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* Text Assessed by Level, the teacher's side (Quiz Answers Board, Stage 4, slice T8), behind the quizTypes build
   switch, in Demo Mode's sample quiz Explaining Plant Growth: in the Quiz Creator, the row's By Level, Assessed By with
   the Points stepper gone, the four Descriptors, Points and back, a new Text question's Descriptors filled from its
   competency, and the Levels in Preview as a Student; in the card (quizCard on), By Student's four levels for a
   written answer, saved at once with the level's descriptor under them and taken away when pressed again, the
   competency's suggestion following, and By Question's row for each student; each inside the card at 1280 in the
   page's font and a wide one. The student's side: e2e/quiz-level-student.spec.js. QUIZ_SHOTS=<folder> keeps a
   picture of each. */

const AID = 'sci8-quiz-growth-explain';
const shot = (loc, name) =>
  process.env.QUIZ_SHOTS ? loc.screenshot({ path: `${process.env.QUIZ_SHOTS}/${name}.png` }) : null;

async function teacherDemo(page, more = []) {
  await page.addInitScript(
    flags => flags.forEach(f => localStorage.setItem('fv-build-' + f, '1')),
    ['quizzes', 'quizCreator2', 'quizTypes', ...more],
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

/** Each of `kids` inside `loc`, and nothing in it wider than its box. */
async function fits(loc, kids, what) {
  const r = await loc.evaluate((el, k) => {
    const b = el.getBoundingClientRect();
    return {
      over: el.scrollWidth - el.clientWidth,
      out: Array.from(el.querySelectorAll(k))
        .filter(x => x.getClientRects().length)
        .filter(x => {
          const c = x.getBoundingClientRect();
          return c.left < b.left - 1 || c.right > b.right + 1;
        })
        .map(x => x.className || x.tagName),
    };
  }, kids);
  expect(r.over, what).toBeLessThanOrEqual(0);
  expect(r.out, what).toEqual([]);
}

test.describe('Text Assessed by Level in the Quiz Creator', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 1280, height: 900 } });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  for (const font of FONTS) {
    test('the row, Assessed By, the Descriptors, Points and back, and Preview, ' + font + ' font', async ({ page }) => {
      test.setTimeout(90000);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await teacherDemo(page);
      await useFont(page, font);
      await page.evaluate(
        aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(),
        AID,
      );
      await expect(page.locator('.qz')).toBeVisible();
      const row = page.locator('.quiz-row').nth(3);
      await expect(row.locator('.qz-pts')).toHaveText('By Level');
      await row.click();
      const ed = page.locator('.quiz-edit');
      const seg = ed.getByRole('radiogroup', { name: 'Assessed By' });
      await expect(seg.getByRole('radio', { name: 'Level' })).toHaveAttribute('aria-checked', 'true');
      await expect(ed.locator('.quiz-points')).toHaveCount(0);
      const descs = ed.getByRole('list', { name: 'Descriptors' }).getByRole('textbox');
      await expect(descs).toHaveCount(4);
      await expect(ed.getByRole('textbox', { name: 'Proficient descriptor' })).toHaveValue(
        'Consistently uses the data to describe and explain a pattern.',
      );
      await expect(ed.getByRole('switch', { name: 'Long Answer' })).toHaveAttribute('aria-checked', 'true');
      await fits(ed, '.qz-desc-row, .qz-edit-foot > *', 'the open question, ' + font);
      await shot(ed, 'creator-level-' + font);
      // Points: the stepper comes back at 1 and the Descriptors go; Level again brings back what was there.
      await seg.getByRole('radio', { name: 'Points' }).click();
      await expect(ed.locator('.quiz-points')).toHaveValue('1');
      await expect(ed.getByRole('list', { name: 'Descriptors' })).toHaveCount(0);
      await seg.getByRole('radio', { name: 'Level' }).click();
      await expect(ed.getByRole('textbox', { name: 'Proficient descriptor' })).toHaveValue(
        'Consistently uses the data to describe and explain a pattern.',
      );
      await ed.getByRole('button', { name: 'Done' }).click();
      // Preview as a Student: the Levels open the four descriptors.
      await page.getByRole('button', { name: 'Preview as a Student' }).click();
      const lv = page.locator('.qz-pv-lv').first();
      await lv.getByRole('button', { name: 'Levels' }).click();
      await expect(lv.getByRole('button', { name: 'Levels' })).toHaveAttribute('aria-expanded', 'true');
      await expect(lv.locator('.qz-pv-descs li')).toHaveCount(4);
      await shot(page.locator('.qz-pv'), 'creator-preview-' + font);
      expect(errors).toEqual([]);
    });
  }

  test('a new Text question by level takes its competency’s wording, and is worth no points', async ({ page }) => {
    await teacherDemo(page);
    await page.evaluate(
      aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(),
      AID,
    );
    const head = page.locator('#quiz-head');
    const before = await head.textContent();
    await page.locator('.qz-add-btn[data-v="text"]').click();
    const ed = page.locator('.quiz-edit');
    await ed.locator('.quiz-prompt').fill('Explain what the graph shows.');
    await ed.getByRole('radiogroup', { name: 'Assessed By' }).getByRole('radio', { name: 'Level' }).click();
    const descs = ed.getByRole('list', { name: 'Descriptors' }).getByRole('textbox');
    await expect(descs).toHaveCount(4);
    for (const v of await descs.evaluateAll(els => els.map(e => e.value))) expect(v.length).toBeGreaterThan(10);
    // The question count goes up by one and the points stay as they were.
    await expect(head).toHaveText(before.replace(/^(\d+)/, n => String(Number(n) + 1)));
    // With No Competency the level would feed nothing: Done says so beside the Competency menu.
    const tag = ed.locator('[data-qc="menu"][data-v="tag"]');
    await tag.click();
    await ed.getByRole('menuitemradio', { name: 'No Competency' }).click();
    await ed.locator('[data-qc="done"]').click();
    const row = page.locator('.quiz-row').last();
    await expect(row).toContainText('By Level needs a competency. Choose one, or choose Points.');
  });
});

test.describe('Text Assessed by Level in the card', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });

  async function openCard(page) {
    // Every sample quiz still to grade: Demo Mode's first load gives Explaining Plant Growth its levels otherwise (U9).
    await quizzesWaiting(page);
    await page.addInitScript(() => {
      localStorage.setItem('fv-build-quizTypes', '1');
      localStorage.setItem('fv-build-quizCreator2', '1');
    });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
    await page.evaluate(() => setStudentPageSwitch('sci8', true));
    await page.goto('/assignments?course=sci8');
    await page.waitForSelector('[data-action="showNewForm"]');
    await page.locator('[data-action="openQuizResults"][data-aid="' + AID + '"]').click();
    const card = page.locator('#ac-' + AID + ' .quiz-grade');
    await expect(card).toBeVisible();
    return card;
  }

  for (const font of FONTS) {
    test(
      'By Student: a level saved at once, its descriptor, taken away, and the suggestion, ' + font + ' font',
      async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const card = await openCard(page);
        await useFont(page, font);
        await card.locator('[data-qg="student"]', { hasText: 'Sam' }).first().click();
        const pick = card.getByRole('group', { name: /^Level for Question 4, Sam/ });
        await expect(pick.getByRole('button')).toHaveCount(4);
        await expect(pick.getByRole('button', { pressed: true })).toHaveCount(0);
        await expect(card.locator('.quiz-grade-crit').first()).toContainText('Assess Question 4');
        await pick.getByRole('button', { name: 'Proficient' }).click();
        await expect(pick.getByRole('button', { name: 'Proficient' })).toHaveAttribute('aria-pressed', 'true');
        await expect(pick.getByRole('button', { name: 'Proficient' })).toBeFocused();
        await expect(card.locator('.quiz-level-desc').first()).toHaveText(
          'Consistently uses the data to describe and explain a pattern.',
        );
        const ans = card.locator('.quiz-ans').nth(3);
        await expect(ans.locator('.quiz-lv')).toHaveText('Proficient');
        await expect(ans.getByRole('button', { name: /Change Points/ })).toHaveCount(0);
        await fits(card.locator('.quiz-grade-panel'), '.quiz-level, .quiz-level-pick, .quiz-grade-qline', font);
        await shot(ans, 'card-level-' + font);
        // Pressed again, it is taken away and the answer waits again.
        await pick.getByRole('button', { name: 'Proficient' }).click();
        await expect(pick.getByRole('button', { pressed: true })).toHaveCount(0);
        await expect(card.locator('.quiz-level-desc')).toHaveCount(0);
        expect(errors).toEqual([]);
      },
    );
  }

  test('By Question: each student’s answer its own row, with the four levels; no Full Points', async ({ page }) => {
    const card = await openCard(page);
    await card.locator('[data-qq="view"][data-view="question"]').click();
    await card.locator('.quiz-grade-row[data-qq="question"]').nth(3).click();
    await expect(card.locator('.quiz-grade-title')).toContainText('Question 4');
    await expect(card.locator('.qq-colrow')).toHaveCount(6);
    await expect(card.getByRole('button', { name: 'Give Everyone Full Points' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Drop This Question' })).toBeVisible();
    const sam = card.getByRole('group', { name: /^Level for Sam/ });
    await sam.getByRole('button', { name: 'Developing' }).click();
    await expect(sam.getByRole('button', { name: 'Developing' })).toHaveAttribute('aria-pressed', 'true');
    await fits(card.locator('.quiz-grade-panel'), '.qq-colrow > *', 'By Question');
    await shot(card, 'card-level-by-question');
  });
});
