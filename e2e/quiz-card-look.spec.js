import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';

/* How a quiz's card looks (Quiz Answers Board, batch C of the card fixes; the Letter artboard), in Demo Mode with the
   quizCard switch on: every word in the page's ink, no grey; an answer's links to the right of the answer, shown on
   the answer pointed at, which is tinted; By Question's list two lines a question; and the card's Return N Graded a
   44 px button with its icon. At 1280, 1440 and 1680 wide, in the page's font and in a wide one. */

test.use({ serviceWorkers: 'block' });

const PLANT = 'sci8-quiz-plant-growth';

async function openCard(page, width, font) {
  await page.setViewportSize({ width: width, height: 1000 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  await page.evaluate(() => {
    localStorage.setItem('fv-build-quizCard', '1');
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

test('the card’s Return N Graded is 44 px tall with its icon, and its words fit', async ({ page }) => {
  const card = await openCard(page, 1440, 'wide');
  await card.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
  await page.locator('.confirm-ok').click();
  const give = page.locator('#ac-' + PLANT + ' .assess-return-btn');
  await expect(give).toBeVisible();
  await expect(give.locator('svg')).toHaveCount(1);
  const fit = await give.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { h: Math.round(r.height), fits: el.scrollWidth <= el.clientWidth + 1 };
  });
  expect(fit).toEqual({ h: 44, fits: true });
});
