import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { FONTS, useFont } from './wide-font.js';
import { openToolbarMenu } from './helpers.js';
import { appBooted } from './app-booted.js';

/* The Quiz Creator, redrawn (docs/plans/quiz-board-build-plan.md, Stage 2,
   slice C1; board Creator2), in Demo Mode with quizCreator2 on: a quiz built
   with the keyboard alone and kept, a save stopped beside what is wrong, the
   sample quiz students have answered (Type and Choices Locked, a key change
   with its Undo, removing a question asks first), New Quiz, and the fit.
   Today's card, with the switch off, is e2e/quiz-builder.spec.js's. */

test.beforeEach(async ({ page, browserName }) => {
  await demoStudentPageOff(page);
  // QUIZ_SLOW=4: the CPU slowed four times, for the focus that follows each drawing (docs/testing.md).
  if (process.env.QUIZ_SLOW && browserName === 'chromium')
    await (
      await page.context().newCDPSession(page)
    ).send('Emulation.setCPUThrottlingRate', {
      rate: Number(process.env.QUIZ_SLOW),
    });
});
test.use({ serviceWorkers: 'block' });

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    localStorage.setItem('fv-build-quizzes', '1');
    localStorage.setItem('fv-build-quizCreator2', '1');
    setStudentPageSwitch('sci8', true);
  });
  await page.goto('/assignments?course=sci8');
  await expect(page.locator('#app-loading')).toHaveCount(0);
  await page.waitForSelector('[data-action="showNewForm"]');
}

async function openSample(page, aid) {
  await page.waitForSelector('[data-aid="' + aid + '"]');
  await page.evaluate(id => document.querySelector('[data-action="editAssess"][data-aid="' + id + '"]').click(), aid);
  await expect(page.locator('.qz')).toBeVisible();
}

/* Tab forward (or back) until the element matching `sel` has the focus: it is reachable by the keyboard. */
async function tabTo(page, sel, back) {
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(s => !!document.activeElement && document.activeElement.matches(s), sel)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error('Tab never reached ' + sel);
}

const open = '.qz-edit';

/* From a menu's button: Enter opens it on the item in use, the arrows reach `label` (or the item at that place),
   Enter picks it, and the focus is back on the button. Returns what was picked. */
async function pick(page, button, label, back) {
  await tabTo(page, button, back);
  await page.keyboard.press('Enter');
  await expect(page.locator('.qz-menu')).toBeVisible();
  await expect(page.locator('.qz-menu [role="menuitemradio"][aria-checked="true"]')).toBeFocused();
  if (typeof label === 'number') label = await page.locator('.qz-menu [role="menuitemradio"]').nth(label).textContent();
  for (let i = 0; i < 8; i++) {
    if ((await page.evaluate(() => document.activeElement.textContent)) === label) break;
    await page.keyboard.press('ArrowDown');
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('.qz-menu')).toHaveCount(0);
  await expect(page.locator(button)).toBeFocused();
  await expect(page.locator(button)).toHaveText(label);
  return label;
}

test('builds a quiz with the keyboard alone, and it is kept', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await demo(page);
  const menu = await openToolbarMenu(page, 'new');
  await menu.locator('[data-action="newQuiz"]').click();
  await expect(page.locator(open + ' .quiz-prompt')).toBeFocused();
  await tabTo(page, '#af-title', true);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Light Check');
  await tabTo(page, '#af-category');
  await page.keyboard.type('Quizzes');
  await tabTo(page, '#af-comp-choose');
  await page.keyboard.press('Enter');
  for (const code of ['PA3', 'PA4']) {
    await tabTo(page, '.af-tag-cb[value="' + code + '"]');
    await page.keyboard.press('Space');
  }
  await tabTo(page, '[data-action="closeCompPicker"]');
  await page.keyboard.press('Enter');

  // 1: Choice. Enter in a choice adds the next one.
  await tabTo(page, open + ' .quiz-prompt');
  await page.keyboard.type('Which graph shows growth over time?');
  await tabTo(page, open + ' .quiz-choice-text');
  await page.keyboard.type('A line graph');
  await tabTo(page, open + ' .quiz-choice:nth-child(2) .quiz-choice-text');
  await page.keyboard.type('A pie chart');
  await page.keyboard.press('Enter');
  await expect(page.locator(open + ' .quiz-choice-text')).toHaveCount(3);
  await page.keyboard.type('A table only');
  await tabTo(page, open + ' .quiz-choice:nth-child(1) .quiz-key', true);
  await page.keyboard.press('Space');
  await expect(page.locator(open + ' .quiz-key').first()).toHaveAttribute('aria-checked', 'true');
  // The second competency on the piece.
  await pick(page, open + ' .qz-tag', 1);
  await tabTo(page, open + ' [data-qc="step"][data-v="1"]');
  await page.keyboard.press('Enter');
  await expect(page.locator(open + ' .quiz-points')).toHaveValue('2');
  await tabTo(page, open + ' [data-qc="done"]');
  await page.keyboard.press('Enter');
  await expect(page.locator(open)).toHaveCount(0);
  await expect(page.locator('.quiz-row').first()).toBeFocused();

  // 2: True or False, from Add a Question.
  await tabTo(page, '.qz-add [data-v="true_false"]');
  await page.keyboard.press('Enter');
  await expect(page.locator(open + ' .quiz-prompt')).toBeFocused();
  await page.keyboard.type('The pattern held for every plant.');
  await tabTo(page, open + ' [data-quiz-tf="False"]');
  await page.keyboard.press('Space');
  await tabTo(page, open + ' .quiz-prompt', true);
  await page.keyboard.press('Escape');
  await expect(page.locator(open)).toHaveCount(0);
  await expect(page.locator('#new-assess-form')).toBeVisible();

  // 3: a Choice turned into a Number by its type menu.
  await tabTo(page, '.qz-add [data-v="choice"]');
  await page.keyboard.press('Enter');
  await pick(page, open + ' .qz-type', 'Number', true);
  await tabTo(page, open + ' .quiz-prompt');
  await page.keyboard.type('Average height at week 4, in cm?');
  await tabTo(page, open + ' [data-quiz-f="answer"]');
  await page.keyboard.type('12.5');
  await tabTo(page, open + ' [data-quiz-f="within"]');
  await page.keyboard.type('0.1');
  await expect(page.locator(open + ' .quiz-range')).toHaveText('Accepts 12.4 to 12.6');
  await tabTo(page, open + ' [data-qc="done"]');
  await page.keyboard.press('Enter');

  await expect(page.locator('#quiz-head')).toHaveText('3 Questions, 4 Points');
  await expect(page.locator('.qz-row-bad')).toHaveCount(0);

  // Preview as a Student, and back.
  await tabTo(page, '[data-qc="preview"]', true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.qz-pv')).toContainText('Average height at week 4, in cm?');
  await expect(page.locator('.qz-pv input')).toHaveCount(0);
  await expect(page.locator('[data-qc="preview"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.qz-pv')).toHaveCount(0);

  await tabTo(page, '.af-actions [data-action="saveNewAssess"]:not([data-draft])');
  await page.keyboard.press('Enter');
  await expect(page.locator('#new-assess-form')).toBeHidden();
  const quiz = await page.evaluate(() => {
    const a = getAssessments('sci8').find(x => x.title === 'Light Check');
    return QuizData.get('sci8', a.id);
  });
  expect(quiz.questions.map(q => [q.kind, q.points])).toEqual([
    ['choice', 2],
    ['true_false', 1],
    ['number', 1],
  ]);
  expect(quiz.questions[0].key.answer).toEqual([quiz.questions[0].choices[0].id]);
  expect(quiz.questions[1].key.answer).toBe(false);
  expect(quiz.questions[2].key).toMatchObject({ answer: 12.5, tolerance: 0.1 });
  expect(errors).toEqual([]);
});

test('a save with a Choice that has no right answer stops beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await demo(page);
  const menu = await openToolbarMenu(page, 'new');
  await menu.locator('[data-action="newQuiz"]').click();
  await expect(page.locator('.qz')).toBeVisible();
  await page.locator('#af-title').fill('Quick Check');
  await page.locator('#af-category').selectOption({ label: 'Quizzes & Checks' });
  await page.locator('#af-comp-choose').click();
  await page.locator('.af-tag-cb[value="PA3"]').check();
  await page.locator('[data-action="closeCompPicker"]').click();
  await page.locator(open + ' .quiz-prompt').fill('Which axis?');
  await page
    .locator(open + ' .quiz-choice-text')
    .nth(0)
    .fill('Across');
  await page
    .locator(open + ' .quiz-choice-text')
    .nth(1)
    .fill('Up');
  const n = await page.evaluate(() => getAssessments('sci8').length);
  await page.locator('.af-actions [data-action="saveNewAssess"]:not([data-draft])').click();
  await expect(page.locator(open + ' .quiz-err')).toHaveText('Choose the right answer.');
  await expect(page.locator(open + ' .quiz-key').first()).toBeFocused();
  expect(await page.evaluate(() => getAssessments('sci8').length)).toBe(n);
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
});

test('the sample quiz students answered: locked, a key change with its Undo, and removing a question asks first', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await demo(page);
  await openSample(page, 'sci8-quiz-plant-growth');
  await expect(page.locator('.qz-chip.is-live')).toHaveText(/^\d+ Answered$/);
  await expect(page.locator('.quiz-remove')).toHaveCount(0);

  // Question 4: Type and Choices Locked; the right answers can still change.
  await page.locator('.quiz-row').nth(3).click();
  await expect(page.locator(open + ' .qz-chip.is-lock')).toHaveText('Type and Choices Locked');
  await expect(page.locator(open + ' .qz-type')).toBeDisabled();
  const before = await page.locator(open + ' .quiz-key[aria-checked="true"]').count();
  await page
    .locator(open + ' .quiz-key')
    .nth(1)
    .click();
  await page
    .locator(open + ' .quiz-key')
    .nth(2)
    .click();
  await page.locator(open + ' [data-qc="done"]').click();
  await expect(page.locator('.qz-undo')).toHaveText(
    /^Question 4 key changed\. (\d+ scores? change|No scores change)\.Undo$/,
  );
  await expect(page.locator('.quiz-row').nth(3).locator('.qz-chip.is-changed')).toHaveText('Key Changed');
  await page.locator('.qz-undo button').click();
  await expect(page.locator('.qz-undo')).toHaveCount(0);
  await expect(page.locator('.qz-chip.is-changed')).toHaveCount(0);
  await page.locator('.quiz-row').nth(3).click();
  await expect(page.locator(open + ' .quiz-key[aria-checked="true"]')).toHaveCount(before);
  await page.keyboard.press('Escape');
  await expect(page.locator(open)).toHaveCount(0);

  // Remove from the row's ⋯: it asks first, and Escape keeps the question with the focus back on the ⋯.
  const rows = await page.locator('.quiz-row').count();
  const more = page.locator('.qz-item').nth(0).locator('.qz-row .qz-more');
  await more.click();
  await page.locator('.qz-menu [data-qc="remove"]').click();
  await expect(page.locator('#confirm-title')).toHaveText('Remove Question 1?');
  await expect(page.locator('#confirm-cancel-btn')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#confirm-title')).toHaveCount(0);
  await expect(page.locator('.quiz-row')).toHaveCount(rows);
  await expect(page.locator('#new-assess-form')).toBeVisible();
  await more.click();
  await page.locator('.qz-menu [data-qc="remove"]').click();
  await page.locator('#confirm-ok-btn').click();
  await expect(page.locator('.quiz-row')).toHaveCount(rows - 1);
  await expect(page.locator('.qz-undo')).toHaveText('Question 1 removed.Undo');
  await page.locator('.qz-undo button').click();
  await expect(page.locator('.quiz-row')).toHaveCount(rows);
  expect(errors).toEqual([]);
});

test('points changed on an answered question show Points Changed and how many scores move; the segmented controls are 44 px to hit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await demo(page);
  await openSample(page, 'sci8-quiz-plant-growth');
  await page.locator('.quiz-row').nth(0).click();
  await page.locator(open + ' [data-qc="step"][data-v="1"]').click({ clickCount: 2 });
  // A segmented control's hit area, the button and the strip it spills into, is at least 44 px tall.
  const seg = await page
    .locator(open + ' .qz-seg-btn')
    .first()
    .evaluate(b => {
      const r = b.getBoundingClientRect();
      const a = getComputedStyle(b, '::after');
      return r.height + Math.abs(parseFloat(a.top)) + Math.abs(parseFloat(a.bottom));
    });
  expect(seg).toBeGreaterThanOrEqual(44);
  await page.locator(open + ' [data-qc="done"]').click();
  await expect(page.locator('.qz-undo')).toHaveText(
    /^Question 1 points changed\. (\d+ scores? change|No scores change)\.Undo$/,
  );
  await expect(page.locator('.quiz-row').nth(0).locator('.qz-chip.is-changed')).toHaveText('Points Changed');
  await page.locator('.qz-undo button').click();
  await expect(page.locator('.qz-chip.is-changed')).toHaveCount(0);
});

/* Nothing in the card runs out of its box, in the page's font and in a wider stand-in, at 1280 and 769. */
const MEASURED = [
  '.qz-head',
  '.qz-row',
  '.qz-edit-bar',
  '.qz-edit-foot',
  '.qz-choice-row',
  '.qz-add',
  '.qz-seg',
  '.qz-undo',
  '.qz-menu',
]
  .map(c => '#quiz-mount ' + c)
  .join(', ');

test.describe('fit', () => {
  // The stand-in font is a style the page's own CSP would refuse.
  test.use({ bypassCSP: true });
  test('the Quiz Creator fits in the page font and a wide font, at 1280 and 769', async ({ page }) => {
    await demo(page);
    await openSample(page, 'sci8-quiz-data-patterns');
    await page.locator('.quiz-row').nth(3).click();
    await expect(page.locator(open)).toBeVisible();
    await page.locator(open + ' .qz-tag').click();
    await expect(page.locator('.qz-menu')).toBeVisible();
    const overflow = () =>
      page.evaluate(
        sel =>
          Array.from(document.querySelectorAll(sel))
            .filter(el => el.scrollWidth > el.clientWidth + 1)
            .map(el => el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth),
        MEASURED,
      );
    for (const width of [1280, 769]) {
      await page.setViewportSize({ width, height: 800 });
      for (const font of FONTS) {
        await useFont(page, font);
        expect(await overflow(), width + ' in the ' + font + ' font').toEqual([]);
      }
    }
  });
});

/* The side column (slice C2): the table, and Quiz Settings with each row open, at 1280 and 769 (under the questions
   at both: the card is under 1080 px), and beside them at 1600. QUIZ_SHOTS=<folder> keeps a picture of each. */
const SIDE = [
  '.qz-side',
  '.qz-evt-head',
  '.qz-ev',
  '.qz-evt-total',
  '.qz-set-row',
  '.qz-line',
  '.qz-sub',
  '.qz-seg',
  '.qz-opt',
]
  .map(c => '#quiz-mount ' + c)
  .join(', ');

test.describe('fit, the side column', () => {
  test.use({ bypassCSP: true });
  test('Evidence by Competency and Quiz Settings fit in the page font and a wide font, at 1280 and 769', async ({
    page,
  }) => {
    await demo(page);
    await openSample(page, 'sci8-quiz-data-patterns');
    await page.locator('.qz-set-row[data-v="tries"]').click();
    await page.locator('[data-quiz-set="tries"][data-value="2"]').click();
    await expect(page.locator('#quiz-settings .qz-sub')).toBeVisible();
    const overflow = () =>
      page.evaluate(
        sel =>
          Array.from(document.querySelectorAll(sel))
            .filter(el => el.scrollWidth > el.clientWidth + 1)
            .map(el => el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth),
        SIDE,
      );
    for (const width of [1280, 769]) {
      await page.setViewportSize({ width, height: 900 });
      for (const row of ['tries', 'returned', 'after']) {
        if ((await page.locator('.qz-set-row[data-v="' + row + '"]').getAttribute('aria-expanded')) !== 'true')
          await page.locator('.qz-set-row[data-v="' + row + '"]').click();
        for (const font of FONTS) {
          await useFont(page, font);
          expect(await overflow(), width + ', ' + row + ' open, in the ' + font + ' font').toEqual([]);
          if (process.env.QUIZ_SHOTS && font === 'page') {
            await page.locator('.qz-side').evaluate(el => el.scrollIntoView({ block: 'start' }));
            await page.screenshot({ path: process.env.QUIZ_SHOTS + '/side-' + width + '-' + row + '.png' });
          }
        }
      }
    }
    // Beside the questions on a wide screen, under them when the card is under 1080 px.
    await page.setViewportSize({ width: 1600, height: 900 });
    const beside = await page.evaluate(() => {
      const a = document.querySelector('.qz-main').getBoundingClientRect();
      const b = document.querySelector('.qz-side').getBoundingClientRect();
      return b.left >= a.right - 1;
    });
    expect(beside).toBe(true);
    await page.setViewportSize({ width: 769, height: 900 });
    const under = await page.evaluate(() => {
      const a = document.querySelector('.qz-main').getBoundingClientRect();
      const b = document.querySelector('.qz-side').getBoundingClientRect();
      return b.top >= a.bottom - 1;
    });
    expect(under).toBe(true);
  });
});

test.describe('+ New Quiz', () => {
  test.use({ bypassCSP: true });
  for (const font of FONTS) {
    test('opens the form on the redrawn card, the cursor in Question 1 (' + font + ' font)', async ({ page }) => {
      await demo(page);
      await useFont(page, font);
      const menu = await openToolbarMenu(page, 'new');
      await menu.locator('[data-action="newQuiz"]').click();
      await expect(page.locator('#af-title')).toHaveValue('Quiz');
      await expect(page.locator('.qz')).toBeVisible();
      await expect(page.locator('.quiz-card')).toHaveCount(0);
      await expect(page.locator(open + ' .quiz-prompt')).toBeFocused();
      await expect(page.locator('#quiz-head')).toHaveText('1 Question, 1 Point');
    });
  }
});
