import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* Writes Later in a quiz's card (Quiz Answers Board, slice H2), in Demo Mode with the quizCard and quizBlocks
   switches on: on Plant Growth Quick Check (closed to the class), Ethan Dubois, who sent nothing, writes it the day
   after today. His row reads "Writes <day>", his status row is Missing | Excused | Writes Later with Writes Later on
   and its day, and the bar says the answers wait for him. Missing takes his day off; Writes Later takes Missing off
   and gives him tomorrow; a day picked is kept; pressed again it is off. The status row and the bar fit the card in
   the page's font and a wide one, at 1440 and at 1280. With quizBlocks off nothing of it is drawn. The old Results
   Screen says "Writes <day>" for him too, in normal ink, where it said Not Sent. */

test.use({ serviceWorkers: 'block' });

const PLANT = 'sci8-quiz-plant-growth';

async function demo(page, blocks) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(on => {
    localStorage.setItem('fv-build-quizCard', '1');
    if (on) localStorage.setItem('fv-build-quizBlocks', '1');
    else localStorage.setItem('fv-build-quizBlocks', '0'); // on by default since H3; a device can turn it off
    setStudentPageSwitch('sci8', true);
    localStorage.setItem('gb-demo-quiz-returned', '1');
  }, blocks);
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
}

async function ethan(page) {
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  const card = page.locator('#ac-' + PLANT + ' .quiz-grade');
  await expect(card).toBeVisible();
  await card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' }).click();
  await expect(card.locator('.quiz-grade-title')).toHaveText('Ethan Dubois');
  return card;
}

/* The class's day and the day after, as the card writes them. */
const days = page =>
  page.evaluate(() => {
    const t = courseToday('sci8');
    const d = new Date(t + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    const p = n => (n < 10 ? '0' : '') + n;
    const next = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    return { next, word: QuizLater.word('sci8', next) };
  });

for (const [width, height] of [
  [1440, 1000],
  [1280, 800],
]) {
  for (const font of FONTS) {
    test(`${width}, ${font} font: Ethan writes it later; the row, the status row, the day and the bar`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await demo(page, true);
      await useFont(page, font);
      const card = await ethan(page);
      const d = await days(page);
      await expect(card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' })).toContainText(d.word);
      const later = card.getByRole('button', { name: 'Writes Later' });
      await expect(later).toHaveAttribute('aria-pressed', 'true');
      await expect(card.getByLabel('Day Ethan writes it')).toHaveValue(d.next);
      await expect(card.locator('.quiz-grade-wait')).toHaveText('Answers Wait for Ethan');
      // The status row, its day and the bar sit inside the card; each segment holds its words.
      const fit = await page.evaluate(aid => {
        const box = document.querySelector('#ac-' + aid + ' .quiz-grade').getBoundingClientRect();
        const parts = [
          ...document.querySelectorAll(
            '#ac-' +
              aid +
              ' .quiz-grade-status, #ac-' +
              aid +
              ' .quiz-grade-later, #ac-' +
              aid +
              ' .quiz-grade-bar > *',
          ),
        ];
        const inside = parts.every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1;
        });
        const words = [...document.querySelectorAll('#ac-' + aid + ' .quiz-grade-status .grader-status-btn')].every(
          el => el.scrollWidth <= el.clientWidth + 1,
        );
        // The chip gives way in a tight bar, never the buttons: Confirm and Results Screen keep one line (44 px).
        const oneLine = [
          ...document.querySelectorAll(
            '#ac-' + aid + ' .quiz-grade-bar-end > .btn, #ac-' + aid + ' .quiz-grade-bar-end > .quiz-grade-btn',
          ),
        ].every(el => el.getBoundingClientRect().height <= 46);
        const chip = document.querySelector('#ac-' + aid + ' .quiz-grade-wait > span');
        return { inside, words, oneLine, chipWhole: chip.scrollWidth <= chip.clientWidth + 1, n: parts.length };
      }, PLANT);
      expect(fit).toMatchObject({ inside: true, words: true, oneLine: true });
      // In the page's font at 1440 the chip's words show whole.
      if (width === 1440 && font === 'page') expect(fit.chipWhole).toBe(true);
      if (process.env.FV_SHOTS)
        await page
          .locator('#ac-' + PLANT)
          .screenshot({ path: process.env.FV_SHOTS + '/quiz-writes-later-' + width + '-' + font + '.png' });
    });
  }
}

test('Missing takes the day off; Writes Later takes Missing off and gives tomorrow; a day picked; pressed again, off', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await demo(page, true);
  const card = await ethan(page);
  const d = await days(page);
  const row = card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' });
  await card.getByRole('button', { name: 'Missing', exact: true }).click();
  await expect(row).toContainText('Missing');
  await expect(card.getByRole('button', { name: 'Writes Later' })).toHaveAttribute('aria-pressed', 'false');
  await expect(card.getByLabel('Day Ethan writes it')).toHaveCount(0);
  await expect(card.locator('.quiz-grade-wait')).toHaveCount(0);
  expect(await page.evaluate(aid => QuizLater.day('sci8', aid, 'st6'), PLANT)).toBe('');
  await card.getByRole('button', { name: 'Writes Later' }).click();
  await expect(card.getByRole('button', { name: 'Missing', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(card.getByLabel('Day Ethan writes it')).toHaveValue(d.next);
  await expect(row).toContainText(d.word);
  await expect(card.getByRole('button', { name: 'Writes Later' })).toBeFocused();
  // A day picked in the field is kept, and the list says it.
  const picked = await page.evaluate(next => {
    const x = new Date(next + 'T12:00:00');
    x.setDate(x.getDate() + 3);
    return x.toISOString().slice(0, 10);
  }, d.next);
  await card.getByLabel('Day Ethan writes it').fill(picked);
  await expect.poll(() => page.evaluate(aid => QuizLater.day('sci8', aid, 'st6'), PLANT)).toBe(picked);
  await expect(row).toContainText(await page.evaluate(p => QuizLater.word('sci8', p), picked));
  // Kept after a reload.
  await page.reload();
  await page.waitForSelector('[data-action="showNewForm"]');
  const again = await ethan(page);
  await expect(again.getByLabel('Day Ethan writes it')).toHaveValue(picked);
  await again.getByRole('button', { name: 'Writes Later' }).click();
  await expect(again.getByLabel('Day Ethan writes it')).toHaveCount(0);
  await expect(again.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' })).toContainText('Not Sent');
  await expect(again.locator('.quiz-grade-wait')).toHaveCount(0);
});

test('Answers Wait for Ethan opens what releases them; Escape shuts it; Take Ethan’s Day Off releases them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await demo(page, true);
  const card = await ethan(page);
  const chip = card.getByRole('button', { name: 'Answers Wait for Ethan' });
  await chip.click();
  const menu = card.getByRole('menu', { name: 'Answers Wait for Ethan' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Mark Ethan Missing', 'Excuse Ethan', 'Take Ethan’s Day Off']);
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  // Inside the card, and over nothing it would hide: it opens below the bar.
  const inside = await page.evaluate(aid => {
    const box = document.querySelector('#ac-' + aid + ' .quiz-grade').getBoundingClientRect();
    const m = document.querySelector('#ac-' + aid + ' .quiz-grade-wait-menu').getBoundingClientRect();
    return m.left >= box.left - 1 && m.right <= box.right + 1;
  }, PLANT);
  expect(inside).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(chip).toBeFocused();
  await chip.click();
  await card.getByRole('menuitem', { name: 'Take Ethan’s Day Off' }).click();
  await expect(card.locator('.quiz-grade-wait')).toHaveCount(0);
  await expect(card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' })).toContainText('Not Sent');
  await expect(card.getByRole('button', { name: 'Writes Later' })).toHaveAttribute('aria-pressed', 'false');
});

test('quizBlocks off: no Writes Later, no day, no wait', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await demo(page, false);
  const card = await ethan(page);
  await expect(card.getByRole('button', { name: 'Writes Later' })).toHaveCount(0);
  await expect(card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' })).toContainText('Not Sent');
  await expect(card.locator('.quiz-grade-wait')).toHaveCount(0);
});

/* The old Results Screen says what the card's list says for him, in the page's font and a wide one, at 1440 and 769. */
for (const [width, height] of [
  [1440, 1000],
  [769, 900],
]) {
  for (const font of FONTS) {
    test(`${width}, ${font} font: the Results Screen says Writes <day> for Ethan in normal ink, not Not Sent`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await demo(page, true);
      await useFont(page, font);
      await resultsScreen(page);
    });
  }
}

/* Whether an element's words sit inside it on one line. */
const fits = loc =>
  loc.evaluate(el => {
    const box = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()];
    return {
      inside: rects.every(r => r.left >= box.left - 1 && r.right <= box.right + 1),
      lines: new Set(rects.map(r => Math.round(r.top))).size,
    };
  });

async function resultsScreen(page) {
  const d = await days(page);
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  const card = page.locator('#ac-' + PLANT + ' .quiz-grade');
  await expect(card.locator('.quiz-grade-row', { hasText: 'Ethan Dubois' })).toContainText(d.word);
  await card.getByRole('button', { name: 'Results Screen' }).click();
  const overlay = page.locator('.quiz-results-overlay');
  await expect(overlay).toBeVisible();
  const rowOf = name => overlay.locator('table.quiz-rt tbody tr').filter({ hasText: name }).first();
  const ink = loc => loc.evaluate(el => getComputedStyle(el).color);
  await expect(rowOf('Ethan Dubois').locator('td').last()).toHaveText(d.word);
  await expect(rowOf('Hannah Berg').locator('td').last()).toHaveText('Not Sent');
  // Normal ink, as the student's name: not the Sent column's quiet figures.
  const name = await ink(rowOf('Ethan Dubois').locator('.quiz-name button'));
  expect(await ink(rowOf('Ethan Dubois').locator('.quiz-later'))).toBe(name);
  expect(await ink(rowOf('Hannah Berg').locator('td').last())).not.toBe(name);
  expect(await fits(rowOf('Ethan Dubois').locator('td').last())).toEqual({ inside: true, lines: 1 });
  // By Student: the same words beside his name, whole on one line in the list.
  await overlay.locator('[data-quiz-view="student"]').click();
  const listed = overlay.locator('.quiz-who-list li', { hasText: 'Ethan Dubois' });
  await expect(listed.locator('.quiz-sub')).toHaveText(d.word);
  expect(await ink(listed.locator('.quiz-later'))).toBe(name);
  expect(await fits(listed)).toMatchObject({ inside: true });
  expect(await fits(listed.locator('.quiz-sub'))).toEqual({ inside: true, lines: 1 });
  await expect(overlay.locator('.quiz-who-list li', { hasText: 'Hannah Berg' }).locator('.quiz-sub')).toHaveText(
    'Not Sent',
  );
}
