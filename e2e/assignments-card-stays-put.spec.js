import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* Two fixes found on Dec 15 2026 on a long group piece on the Assignments page, both needing a real browser.

   1. A click into an empty Overall Comment made the card wider than the window when the rubric's comment bank held
      overall comments: the bank's chips counted as the narrowest the card could be (1,334 px in a 1,280 px window).
   2. A dialog gave the focus back to what opened it with a plain focus(). Safari scrolls to the focus a moment
      later, and by then it scrolled to whatever the dialog's own answer had focused since, even something focused
      with preventScroll: the page jumped there. The focus now goes back without moving the page
      (teacher/focus-back.js). Chromium never jumped, so the second test proves the fix in WebKit only.

   Demo Mode's Science 8, with a new group piece on the Advanced lab rubric (groups of four: a card far taller than
   the window; the lab rubric holds two overall comments). */

const AID = 'e2e-card-stays-put';
// A wide face as a Chromebook, Windows or CI's Linux draws it, forced on every element (docs/testing.md).
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function openCard(page, wide) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0, null, {
    timeout: 15000,
  });
  await page.evaluate(aid => {
    const cid = 'sci8';
    const list = getAssessments(cid);
    const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
    const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
    const fours = [];
    for (let i = 0; i < ids.length; i += 4) fours.push(ids.slice(i, i + 4));
    saveAssessments(
      cid,
      list.concat([
        {
          id: aid,
          title: 'Regions Presentation',
          date: courseToday(cid),
          type: 'summative',
          created: new Date().toISOString(),
          tagIds: lab.tagIds.slice(),
          rubricId: lab.rubricId,
          collaboration: 'group',
          groups: fours,
        },
      ]),
    );
  }, AID);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(card(page).locator('.rsg-student').first()).toBeVisible();
  // The card's own opening has finished before anything is measured.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    ),
  );
}

const card = page => page.locator('#ac-' + AID);

for (const wide of [false, true]) {
  test(
    (wide ? 'In a wide font, a' : 'A') + ' click into an empty Overall Comment leaves the card inside the window',
    async ({ page }) => {
      await openCard(page, wide);
      const widths = () =>
        card(page).evaluate(c => ({
          card: Math.round(c.getBoundingClientRect().width),
          inside: c.getBoundingClientRect().right <= document.documentElement.clientWidth,
          page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        }));
      const was = await widths();
      expect(was).toMatchObject({ inside: true, page: true });
      await card(page).locator('.rsg-overall-comment').first().click();
      await expect(card(page).locator('.rsg-overall .rsg-crit-bank-box').first()).toBeVisible();
      expect(await widths()).toEqual(was);
    },
  );
}

/* The app's own question (showConfirm), asked from a button at the end of the long card. Its answer moves the focus
   to the card's header, some 6,000 px above, without moving the page, as a Return on the page does. */
test('a dialog closing leaves the page where it is: Cancel gives the focus back, and OK’s own focus far away does not pull the page there', async ({
  page,
}) => {
  await openCard(page);
  const opener = card(page).locator('.rsg-student').last().locator('button').last();
  await opener.scrollIntoViewIfNeeded();
  const ask = () =>
    page.evaluate(aid => {
      const c = document.getElementById('ac-' + aid);
      const groups = c.querySelectorAll('.rsg-student');
      const buttons = groups[groups.length - 1].querySelectorAll('button');
      buttons[buttons.length - 1].focus({ preventScroll: true });
      const far = c.querySelector('.assess-header-actions button');
      showConfirm('Carry On?', 'A question from the end of a long card.', 'Carry On', 'primary', () =>
        far.focus({ preventScroll: true }),
      );
    }, AID);
  const at = () => page.evaluate(() => Math.round(document.getElementById('main').scrollTop));
  const here = await at();
  expect(here).toBeGreaterThan(3000);

  await ask();
  await page.locator('#confirm-cancel-btn').click();
  await expect(opener).toBeFocused();
  expect(await at()).toBe(here);

  await ask();
  await page.locator('#confirm-ok-btn').click();
  await expect(card(page).locator('.assess-header-actions button').first()).toBeFocused();
  // Safari's scroll came a moment after the focus, not with it.
  await page.waitForTimeout(500);
  expect(await at()).toBe(here);
  await expect(opener).toBeInViewport();
});
