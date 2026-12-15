/**
 * Each level's words in the grader (Colin, Nov 30 2026: "i can't see the words from the descriptions
 * like i can on the assignments page? why not? when it's pulled wide, it should show the
 * descriptions. there should be an option to view them..."). teacher/rubric-words.js.
 *
 * - A Standard rubric shows each level's words under its button, as on the Assignments page, the
 *   chosen level's reading dark, while the rubric column is at least 560 px wide.
 * - ⋯ › Level Words is ticked while they show; it hides them, or shows them at any width. It is the
 *   same choice as the Assignments page's Show Level Words.
 * - The chosen level reads its name alone, the + or − pressed beside it, as on the Assignments page.
 * Demo Mode, Science 8's Disease Research Poster (a Standard rubric with words for every level).
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const POSTER = 'sci8a3';

async function openPoster(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a3'));
  const sid = await page.evaluate(() => {
    localStorage.removeItem('rsg-words');
    return sortStudents(getStudents(getActiveCourse()), 'lastName')[0].id;
  });
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + POSTER + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grdr-crit').first()).toBeVisible();
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog;
}

const shownWords = dialog =>
  dialog.locator('.grdr-crit .rsg-words').evaluateAll(els => els.filter(e => e.offsetParent).length);

async function menuItem(dialog) {
  await dialog.locator('.grader-more-btn').click();
  const item = dialog.locator('[data-rw="grader"]');
  await expect(item).toBeVisible();
  return item;
}

test('a wide rubric shows each level’s words, the chosen level’s dark; ⋯ › Level Words hides them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const dialog = await openPoster(page);
  const crits = await dialog.locator('.grdr-crit').count();
  await expect.poll(() => shownWords(dialog)).toBe(crits);
  // Each level's words sit under its own button, in the class's order.
  const first = dialog.locator('.grdr-crit').first();
  const levels = await first.locator('.grdl-level').evaluateAll(bs => bs.map(b => Number(b.dataset.level)));
  const words = await first.locator('.rsg-words-col').allTextContents();
  const want = await page.evaluate(
    ({ aid, levels }) => {
      const cid = getActiveCourse();
      const a = getAssessments(cid).find(x => x.id === aid);
      const crit = getRubricById(cid, a.rubricId).criteria[0];
      return levels.map(lv => crit.levels[lv] || crit.levels[String(lv)] || '');
    },
    { aid: POSTER, levels },
  );
  expect(words).toEqual(want);
  // Chosen, the level's words read dark; it reads its name alone, the + pressed beside it.
  const crit = dialog.locator('.grdr-crit').first();
  const prf = crit.locator('[data-action="graderLevel"][data-level="3"]');
  // A click on the chosen level clears it: chosen only if it is not already.
  if ((await prf.getAttribute('aria-pressed')) !== 'true') await prf.click();
  const plus = crit.locator('.grdl-stepper [data-mod="1"]');
  if ((await plus.getAttribute('aria-pressed')) !== 'true') await plus.click();
  await expect(crit.locator('.grdl-level.is-on .lvl-code')).toHaveText('Proficient');
  await expect(crit.locator('.grdl-stepper [data-mod="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(crit.locator('.grdl-level.is-on')).toHaveAccessibleName(/^Proficient\s*\+$/);
  const chosenIdx = levels.indexOf(3);
  await expect(crit.locator('.rsg-words-col').nth(chosenIdx)).toHaveClass(/is-chosen/);
  // Nothing in a row of words runs past its cell or the card.
  const over = await dialog.evaluate(d =>
    [...d.querySelectorAll('.grdr-crit .rsg-words')].some(row => {
      const card = row.closest('.grdr-crit').getBoundingClientRect();
      const r = row.getBoundingClientRect();
      return r.right > card.right + 0.5 || [...row.children].some(c => c.scrollWidth > c.clientWidth + 1);
    }),
  );
  expect(over).toBe(false);

  // ⋯ › Level Words: ticked while they show; off, they go, and the Assignments page's choice goes with it.
  let item = await menuItem(dialog);
  await expect(item).toHaveAttribute('aria-checked', 'true');
  await item.click();
  await expect.poll(() => shownWords(dialog)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('rsg-words'))).toBe('hide');
  await expect(dialog.locator('[data-rw="grader"]')).toHaveAttribute('aria-checked', 'false');
  // And on again.
  await dialog.locator('[data-rw="grader"]').click();
  await expect.poll(() => shownWords(dialog)).toBe(crits);
  expect(await page.evaluate(() => localStorage.getItem('rsg-words'))).toBe('show');
});

test('a narrow rubric hides the words until ⋯ › Level Words shows them at any width', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const dialog = await openPoster(page);
  // The column narrowed to 480 px, as the small rubric beside work is.
  await dialog.locator('.grader-panel-col').evaluate(c => {
    c.style.maxWidth = '480px';
  });
  await expect.poll(() => shownWords(dialog)).toBe(0);
  const item = await menuItem(dialog);
  await expect(item).toHaveAttribute('aria-checked', 'false');
  await item.click();
  const crits = await dialog.locator('.grdr-crit').count();
  await expect.poll(() => shownWords(dialog)).toBe(crits);
  await expect(dialog.locator('[data-rw="grader"]')).toHaveAttribute('aria-checked', 'true');
});
