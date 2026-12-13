import { test, expect } from '@playwright/test';
import { quizCardOn } from './demo-quizzes.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

/* How a quiz's card looks (Quiz Answers Board, batch C of the card fixes; the Letter artboard), in Demo Mode with the
   quizCard switch on: every word in the page's ink, no grey; an answer's links to the right of the answer, shown on
   the answer pointed at, which is tinted; By Question's list two lines a question; and the card's Return N Graded
   with its icon, the size of its row's Grade Submissions and ⋯. At 1280, 1440 and 1680 wide, in the page's font and
   in a wide one. */

test.use({ serviceWorkers: 'block' });

const PLANT = 'sci8-quiz-plant-growth';

async function openCard(page, width, font) {
  await page.setViewportSize({ width: width, height: 1000 });
  await quizCardOn(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    setStudentPageSwitch('sci8', true, 'on_return');
  });
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
  await useFont(page, font);
  await page.locator('[data-action="openQuizResults"][data-aid="' + PLANT + '"]').click();
  const card = page.locator('#ac-' + PLANT + ' .quiz-grade');
  await expect(card).toBeVisible();
  return card;
}

/* The words in the card drawn in the quiet grey (--text-2). A segmented control's other options are the app's own
   control, grey wherever it is drawn, so they are not words of the card's. */
function greyWords(page) {
  return page.evaluate(aid => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--text-2)';
    document.body.appendChild(probe);
    const grey = getComputedStyle(probe).color;
    probe.remove();
    const out = [];
    document.querySelectorAll('#ac-' + aid + ' .quiz-grade *').forEach(el => {
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (own && el.offsetParent && !el.closest('.seg-btn') && getComputedStyle(el).color === grey)
        out.push(el.textContent.trim());
    });
    return out;
  }, PLANT);
}

for (const width of [1280, 1440, 1680])
  for (const font of FONTS)
    test(
      width + ' wide, ' + font + ' font: no grey words, and the answer links beside the answer',
      async ({ page }) => {
        const card = await openCard(page, width, font);
        expect(await greyWords(page)).toEqual([]);
        // Question 4 was not right for the first student: its links sit to the right of the answer, on its line.
        const ans = card.locator('.quiz-grade-answers > .quiz-ans').nth(3);
        await ans.hover();
        const box = await page.evaluate(aid => {
          const li = document.querySelectorAll('#ac-' + aid + ' .quiz-grade-answers > .quiz-ans')[3];
          const r = el => el.getBoundingClientRect();
          const said = r(li.querySelector('.quiz-yours'));
          const tools = r(li.querySelector('.quiz-grade-atools'));
          const panel = r(document.querySelector('#ac-' + aid + ' .quiz-grade-panel'));
          return {
            beside: tools.left >= said.right - 1 && tools.top < said.bottom,
            inside: tools.right <= panel.right + 1,
            tint: getComputedStyle(li).backgroundColor,
            shown: getComputedStyle(li.querySelector('.quiz-grade-atools > *')).opacity,
          };
        }, PLANT);
        expect(box.beside).toBe(true);
        expect(box.inside).toBe(true);
        expect(box.tint).not.toBe('rgba(0, 0, 0, 0)');
        expect(box.shown).toBe('1');
        // By Question: no grey either, and each question in the list on two lines, its number over its words.
        await card.locator('[data-qq="view"][data-view="question"]').click();
        await expect(card.locator('.qq-groups')).toBeVisible();
        expect(await greyWords(page)).toEqual([]);
        const lines = await card
          .locator('.qq-qname')
          .first()
          .evaluate(el => {
            const [b, s] = [el.querySelector('b'), el.querySelector('span')].map(x => x.getBoundingClientRect());
            return s.top >= b.bottom - 1;
          });
        expect(lines).toBe(true);
        // By Competency too.
        await card.locator('[data-qq="view"][data-view="competency"]').click();
        await expect(card.locator('.quiz-grade-table')).toBeVisible();
        expect(await greyWords(page)).toEqual([]);
      },
    );

for (const width of [1280, 1440, 1680])
  for (const font of FONTS)
    test(
      width +
        ' wide, ' +
        font +
        ' font: the card’s Return N Graded is its row’s size, with its icon, and its words fit',
      async ({ page }) => {
        const card = await openCard(page, width, font);
        await card.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
        await page.locator('.confirm-ok').click();
        const head = page.locator('#ac-' + PLANT + ' .assess-header-actions');
        const give = head.locator('.assess-return-btn');
        await expect(give).toBeVisible();
        await expect(give.locator('svg')).toHaveCount(1);
        // Every button on the card's row is one height: Return N Graded, ⋯, and Grade Submissions where a card has it.
        const sizes = await head.evaluate(el => {
          const tall = [...el.querySelectorAll('button')]
            .filter(b => b.getBoundingClientRect().height > 0)
            .map(b => Math.round(b.getBoundingClientRect().height));
          const give = el.querySelector('.assess-return-btn');
          const r = give.getBoundingClientRect();
          const row = el.getBoundingClientRect();
          return {
            give: Math.round(r.height),
            more: Math.round(el.querySelector('.assess-more-btn').getBoundingClientRect().height),
            same: tall.length > 1 && tall.every(h => h === tall[0]),
            fits: give.scrollWidth <= give.clientWidth + 1,
            inRow: r.left >= row.left - 1 && r.right <= row.right + 1,
          };
        });
        expect(sizes).toEqual({ give: 28, more: 28, same: true, fits: true, inRow: true });
        // Grade Submissions, on the cards that have it, is the same 28 px.
        const grade = page.locator('.assess-grade-work-btn[data-action="gradeSubmissions"]').first();
        if (await grade.count()) expect(Math.round((await grade.boundingBox()).height)).toBe(28);
      },
    );
