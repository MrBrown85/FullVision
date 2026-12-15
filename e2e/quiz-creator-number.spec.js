import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { sampleQuizzesUnreturned } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator's Number With a Unit (Quiz Answers Board, Stage 4, slice T5), behind the quizTypes build switch, in
   Demo Mode's sample quiz Measuring Check: Right Answer, Within and Unit, the chip naming each form Fractions Accepted
   takes, Fractions Accepted locked on once answered, Unit Required and Missing Unit, a change that moves students' scores named on the Undo bar, and Preview as a
   Student's unit; the card's To Assess and By Question rows; Preview as Student's box and read-back in the device; and
   that it fits at 1280 and 769 in the page's font and a wide one. The student's side: e2e/quiz-number.spec.js.
   QUIZ_SHOTS=<folder> keeps a picture of each. */

const AID = 'sci8-quiz-measuring';

async function teacherDemo(page, more = []) {
  // The sample quizzes still to grade: Demo Mode's first load confirms and returns Measuring Growth otherwise (U9).
  await sampleQuizzesUnreturned(page);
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

test.describe('the Quiz Creator’s Number With a Unit', () => {
  test.use({ serviceWorkers: 'block', bypassCSP: true });
  test.beforeEach(async ({ page }) => demoStudentPageOff(page));

  test('Unit, Fractions Accepted, Unit Required, Missing Unit, the Undo bar, and Preview as a Student', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1280, height: 900 });
    await teacherDemo(page);
    await openQuiz(page);
    await expect(page.locator('.qz')).toBeVisible();
    await page.locator('.quiz-row').first().click();
    const open = page.locator('.qz-edit');
    await expect(open.locator('.qz-type')).toHaveText('Number');
    await expect(open.locator('[data-quiz-f="answer"]')).toHaveValue('2.25');
    await expect(open.locator('[data-quiz-f="unit"]')).toHaveValue('cm');
    await expect(open.locator('.quiz-range')).toHaveText('Accepts 2.25, 9/4 or 2 1/4');
    const sw = name => open.getByRole('switch', { name });
    await expect(sw('Fractions Accepted')).toHaveAttribute('aria-checked', 'true');
    await expect(sw('Unit Required')).toHaveAttribute('aria-checked', 'true');
    await expect(open.getByRole('radio', { name: 'To Assess' })).toHaveAttribute('aria-checked', 'true');
    // Each switch is a 44 px target: a press 21 px above or below its middle still lands on it.
    for (const name of ['Fractions Accepted', 'Unit Required']) {
      await sw(name).scrollIntoViewIfNeeded();
      const hits = await sw(name).evaluate(el => {
        const b = el.getBoundingClientRect();
        const x = b.left + b.width / 2;
        const y = b.top + b.height / 2;
        return [y - 21, y + 21].map(at => el.contains(document.elementFromPoint(x, at)));
      });
      expect(hits, name).toEqual([true, true]);
    }
    // Unit Required off: Sam's 2 1/4 with no unit and Priya's 2.25 mm are right now; Missing Unit hides.
    await sw('Unit Required').focus();
    await page.keyboard.press('Enter');
    await expect(sw('Unit Required')).toHaveAttribute('aria-checked', 'false');
    await expect(sw('Unit Required')).toBeFocused();
    await expect(open.getByRole('radio', { name: 'To Assess' })).toBeHidden();
    await open.locator('[data-qc="done"]').click();
    await expect(page.locator('.qz-undo')).toContainText('Question 1 key changed. 2 scores change.');
    await page.locator('.qz-undo button').click();
    await page.locator('.quiz-row').first().click();
    await expect(sw('Unit Required')).toHaveAttribute('aria-checked', 'true');
    // Students have answered, some with 9/4 cm: Fractions Accepted is locked on. Within typed keeps it, and the chip
    // gives the range.
    await expect(sw('Fractions Accepted')).toBeDisabled();
    await open.locator('[data-quiz-f="within"]').fill('0.05');
    await expect(sw('Fractions Accepted')).toBeVisible();
    await expect(sw('Fractions Accepted')).toHaveAttribute('aria-checked', 'true');
    await expect(open.locator('.quiz-range')).toHaveText('Accepts 2.2 to 2.3');
    await expect(open.locator('[data-quiz-f="within"]')).toBeFocused();
    const p = await page.evaluate(() => QuizBuilder._payload().questions[0]);
    expect(p.body).toEqual({ unit: 'cm', fractions: true });
    expect(p.key).toMatchObject({
      answer: 2.25,
      tolerance: 0.05,
      rules: { unit_required: true, missing_unit: 'assess' },
    });
    await open.locator('[data-quiz-f="within"]').fill('');
    await open.locator('[data-qc="done"]').click();
    // Preview as a Student: with Unit Required the student types the unit, so none is beside the box (2026120805);
    // the second question, Unit Required off, shows its unit.
    await page.locator('[data-qc="preview"]').click();
    const q1 = page.locator('.qz-pv-q').first();
    await expect(q1.locator('.qz-pv-line .qz-pv-box')).toHaveCount(1);
    await expect(q1.locator('.qz-pv-unit')).toHaveCount(0);
    await expect(page.locator('.qz-pv-q').nth(1).locator('.qz-pv-unit')).toHaveText('cm');
    if (process.env.QUIZ_SHOTS) await q1.screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-number-preview.png` });
    expect(errors).toEqual([]);
  });

  test('the card: two To Assess, By Question folds answers by what they read as', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await teacherDemo(page, ['quizCard']);
    const rows = await page.evaluate(aid => {
      const m = QuizResults.model('sci8', aid);
      const l = QuizCardGroups.layout(m, m.questions[0]);
      return l.rows.flatMap(r => (r.other ? r.others : [r])).map(r => [r.text, r.who.length]);
    }, AID);
    // 2.25 cm, 9/4 cm and 2 1/4 cm are one right row, each wording named; the rest stand apart.
    expect(rows.find(r => r[1] === 3)[0]).toBe('2.25 cm · 9/4 cm · 2 1/4 cm');
    expect(rows.map(r => r[0])).toEqual(expect.arrayContaining(['2 1/4', '2.25 mm', '2.5 cm']));
    const waiting = await page.evaluate(aid => {
      const m = QuizResults.model('sci8', aid);
      return m.students.filter(s => s.sug.counted && s.sug.counted.questions[m.questions[0].id].result === 'waiting')
        .length;
    }, AID);
    expect(waiting).toBe(2);
    expect(errors).toEqual([]);
  });

  test('Preview as Student: the box, its unit and the read-back in the device, and nothing is sent', async ({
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
    const card = screen.locator('.sp-quiz-q', { hasText: 'A seedling grows 3/4 cm each day.' });
    // Unit Required: the student types the unit, so none is shown beside the box (2026120805).
    await expect(card.locator('.sp-quiz-unit')).toHaveCount(0);
    await expect(card.locator('input')).toHaveAttribute('inputmode', 'text');
    await card.locator('input').fill('2 1/4');
    await expect(card.locator('.sp-quiz-read')).toHaveText('= 2.25');
    await card.locator('input').fill('cm');
    await expect(card.locator('.sp-quiz-read')).toHaveText('Not a Number');
    await card.locator('input').fill('2 1/4 cm');
    await expect(card.locator('.sp-quiz-read')).toHaveText('= 2.25');
    // A unit not required and no Fractions: the unit beside the box, and still the full keyboard, as the unit may be
    // typed and a decimal pad has no letters.
    const grew = screen.locator('.sp-quiz-q', { hasText: 'A bean plant was 12.4 cm tall' });
    await expect(grew.locator('.sp-quiz-unit')).toHaveText('cm');
    await expect(grew.locator('input')).toHaveAttribute('inputmode', 'text');
    await grew.locator('input').fill('2,7');
    // Both answered: 2 1/4 cm with the unit typed, and 2,7.
    await expect(screen.locator('#sp-quiz-count')).toContainText('2 of 3');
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
          document.querySelectorAll('.qz-edit .qz-nums > *, .qz-edit .qz-rules .qz-line > *').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width && (r.left < card.left - 1 || r.right > card.right + 1))
              bad.push(el.className + ' ' + r.right + '>' + card.right);
          });
          document
            .querySelectorAll('.qz-edit .qz-label, .qz-edit .qz-line-name, .qz-edit .qz-seg-btn, .qz-edit .qz-chip')
            .forEach(el => {
              if (el.scrollWidth > el.clientWidth + 1) bad.push('cut: ' + el.textContent);
            });
          return bad;
        });
        expect(out, font + ' at ' + width).toEqual([]);
        if (process.env.QUIZ_SHOTS)
          await page
            .locator('.qz-edit')
            .screenshot({ path: `${process.env.QUIZ_SHOTS}/creator-number-${font}-${width}.png` });
      }
    });
  }
});
