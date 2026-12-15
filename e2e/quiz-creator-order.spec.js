import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Ordering (Quiz Answers Board, Stage 4, slice T4), behind the quizTypes build switch, in Demo
   Mode's sample quiz How We See Check: the Right Order with Move Up, Move Down and Remove, Add Item, Scoring, a move
   that changes students' scores named on the Undo bar, and Preview as a Student's mixed items; the card's By Question
   rows; and that it fits at 1280 and 769 in the page's font and a wide one. The student's side:
   e2e/quiz-order.spec.js. QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-how-we-see';
const STEPS = [
  'Light reflects off the object',
  'Light enters the cornea',
  'The lens focuses the light',
  'The retina detects the light',
  'The optic nerve carries the signal to the brain',
];

async function teacherDemo(page, more = []) {
  // The switches before the first page, so Demo Mode's class is made with the sample quiz.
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
const openQuiz = page =>
  page.evaluate(aid => document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]').click(), AID);

test.describe('the Quiz Creator’s Ordering', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('the Right Order, Move Up and Move Down, Scoring, the Undo bar, and Preview as a Student', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await expect(page.locator('.qz')).toBeVisible();
    await page.locator('.quiz-row').first().click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Ordering');
    const items = open.locator('[data-quiz-f="item"]');
    expect(await items.evaluateAll(els => els.map(e => e.value))).toEqual(STEPS);
    await expect(open.locator('[data-qc="score"][data-v="steps"]')).toHaveAttribute('aria-checked', 'true');
    // Students have answered: the type is locked, no item can be added or removed, but one can move.
    await expect(open.locator('.qz-chip.is-lock')).toBeVisible();
    await expect(open.locator('[data-qc="addItem"]')).toHaveCount(0);
    await expect(open.locator('[data-qc="rmItem"]:not([disabled])')).toHaveCount(0);
    // Every button 44 px, each field no taller.
    const sizes = await open
      .locator('.qz-ord-row')
      .first()
      .evaluate(row => ({
        field: row.querySelector('.qz-field').getBoundingClientRect().height,
        icons: Array.from(row.querySelectorAll('.qz-icon')).map(b => b.getBoundingClientRect().height),
      }));
    expect(sizes.field).toBeLessThanOrEqual(44);
    expect(sizes.icons).toEqual([44, 44, 44]);
    // By the keyboard: the lens before the cornea. The focus stays on the moved item's Move Up.
    const up = open.getByRole('button', { name: 'Move item 3 up' });
    await up.focus();
    await page.keyboard.press('Enter');
    expect(await items.evaluateAll(els => els.map(e => e.value))).toEqual([
      STEPS[0],
      STEPS[2],
      STEPS[1],
      ...STEPS.slice(3),
    ]);
    await expect(open.getByRole('button', { name: 'Move item 2 up' })).toBeFocused();
    await expect(page.locator('#qz-order-said')).toHaveText('The lens focuses the light moved to 2 of 5.');
    // Every student's neighbours are read again against the new key: Noor and Sam now have it right, the rest move.
    await open.locator('[data-qc="done"]').click();
    await expect(page.locator('.qz-undo')).toContainText('Question 1 key changed. 6 scores change.');
    await page.locator('.qz-undo button').click();
    await page.locator('.quiz-row').first().click();
    expect(await items.evaluateAll(els => els.map(e => e.value))).toEqual(STEPS);
    // All or Nothing goes into the key.
    await open.locator('[data-qc="score"][data-v="all"]').click();
    const p = await page.evaluate(() => QuizBuilder._payload().questions[0]);
    expect(p.choices.map(c => c.text)).toEqual(STEPS);
    expect(p.key.answer).toEqual(p.choices.map(c => c.id));
    expect(p.key.rules).toEqual({ score: 'all' });
    await open.locator('[data-qc="done"]').click();
    // Preview as a Student: the items mixed, each row with its grip and two arrows.
    await page.locator('[data-qc="preview"]').click();
    const q1 = page.locator('.qz-pv-q').first();
    const shown = await q1.locator('.qz-pv-ord-t').allTextContents();
    // The items as a try draws them (md5 of the seed and each id, shared/quiz-try-rules.js), not the teacher's order;
    // the demo's ids are new each load, so the draw is read for them rather than written here.
    const drawn = await page.evaluate(() => {
      const c = QuizBuilder._payload().questions[0].choices;
      const ids = c.map(x => x.id);
      return quizItemOrder(ids, [], 'preview').map(id => c[ids.indexOf(id)].text);
    });
    expect(shown.slice().sort()).toEqual(STEPS.slice().sort());
    expect(shown).toEqual(drawn);
    await expect(q1.locator('.qz-pv-ord li')).toHaveCount(5);
    if (process.env.QUIZ_SHOTS) await q1.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-order-preview.png` });
    expect(errors).toEqual([]);
  });

  test('a new Ordering: Add Item, Move Down, Remove, and a save that stops at an empty item', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await page.locator('.qz-add [data-qc="add"][data-v="order"]').click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Ordering');
    const items = open.locator('[data-quiz-f="item"]');
    await expect(items).toHaveCount(2);
    await open.locator('.quiz-prompt').fill('Put the numbers in order.');
    await open.locator('[data-qc="addItem"]').click();
    await expect(items.nth(2)).toBeFocused();
    await items.nth(0).fill('First');
    await items.nth(1).fill('Second');
    await items.nth(2).fill('Third');
    await open.getByRole('button', { name: 'Move item 1 down' }).click();
    expect(await items.evaluateAll(els => els.map(e => e.value))).toEqual(['Second', 'First', 'Third']);
    await open.getByRole('button', { name: 'Remove item 3' }).click();
    await expect(items).toHaveCount(2);
    await items.nth(1).fill(' ');
    await open.locator('[data-qc="done"]').click();
    await expect(page.locator('.quiz-row').last()).toContainText('Write each item, or remove the empty one.');
  });

  test('the card’s By Question folds the same order into one row, read place by place', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await teacherDemo(page, ['quizCard']);
    const rows = await page.evaluate(aid => {
      const m = QuizResults.model('sci8', aid);
      return QuizCardGroups.layout(m, m.questions[0]).rows.map(r => r.text);
    }, AID);
    expect(rows[0]).toBe(STEPS.map((t, i) => i + 1 + '. ' + t).join('; '));
    expect(rows).toContain(
      '1. Light reflects off the object; 2. The lens focuses the light; 3. Light enters the cornea; ' +
        '4. The retina detects the light; 5. The optic nerve carries the signal to the brain',
    );
    expect(errors).toEqual([]);
  });

  test('Preview as Student: the items in a new try’s order move in the device, and nothing is sent', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const errors = [];
    const posts = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      if (/functions\/v1\/|\/rest\/v1\/rpc\//.test(req.url())) posts.push(req.url());
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    // Due in a week, for a student who has not tried it.
    const opened = await page.evaluate(aid => {
      const list = getAssessments('sci8');
      const piece = list.find(a => a.id === aid);
      piece.dueDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      saveAssessments('sci8', list);
      const tried = ['Cece', 'Noor', 'Sam', 'Liam', 'Mateo', 'Priya'];
      const sid = getStudents('sci8').find(s => tried.indexOf(s.firstName) < 0).id;
      return PreviewStudent.open('sci8', sid, null, null);
    }, AID);
    expect(opened).toBeTruthy();
    const screen = page.locator('.ps-screen');
    await screen.getByRole('button', { name: /^Coming Up/ }).click();
    await screen.locator('[data-act="quiz-open"][data-piece="' + AID + '"]').click();
    const card = screen.locator('.sp-quiz-q', { hasText: 'Put the steps of how we see an object in order.' });
    const start = await card.locator('.sp-quiz-ord-t').allTextContents();
    // A new try's order, drawn from the preview's seed and each item's id, as the server draws a try's: never the
    // right order (2026120805), so a draw that lands on it is drawn again, as quizTryChoices does.
    const drawn = await page.evaluate(
      aid => quizTryChoices(QuizData.get('sci8', aid).questions[0], { seed: 'preview' + aid }).map(c => c.text),
      AID,
    );
    expect(drawn).not.toEqual(STEPS);
    expect(start.slice().sort()).toEqual(STEPS.slice().sort());
    expect(start).toEqual(drawn);
    await card.getByRole('button', { name: 'Move ' + start[0] + ' down' }).click();
    await expect(card.locator('.sp-quiz-ord-t').first()).toHaveText(start[1]);
    await expect(card.locator('.sp-quiz-said')).toHaveText(start[0] + ' moved to 2 of 5.');
    await expect(screen.locator('#sp-quiz-count')).toContainText('1 of 3');
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const font of FONTS) {
    test(`fits at 1280 and 769 in the ${font} font`, async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize({ width: 1280, height: 900 });
      await teacherDemo(page);
      await useFont(page, font);
      await openQuiz(page);
      await page.locator('.quiz-row').first().click();
      for (const width of [1280, 769]) {
        await page.setViewportSize({ width, height: 900 });
        const out = await page.evaluate(() => {
          const card = document.querySelector('.qz-edit').getBoundingClientRect();
          const bad = [];
          document
            .querySelectorAll('.qz-edit .qz-ord-row, .qz-edit .qz-ord-row > *, .qz-edit .qz-score > *')
            .forEach(el => {
              const r = el.getBoundingClientRect();
              if (r.width && (r.left < card.left - 1 || r.right > card.right + 1))
                bad.push(el.className + ' ' + r.right + '>' + card.right);
            });
          document
            .querySelectorAll('.qz-edit .qz-label, .qz-edit .qz-line-name, .qz-edit .qz-mb-text, .qz-edit .qz-seg-btn')
            .forEach(el => {
              if (el.scrollWidth > el.clientWidth + 1) bad.push('cut: ' + el.textContent);
            });
          return bad;
        });
        expect(out, font + ' at ' + width).toEqual([]);
        if (process.env.QUIZ_SHOTS)
          await page
            .locator('.qz-edit')
            .screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-order-${font}-${width}.png` });
      }
    });
  }
});
