import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* A click into an empty Overall Comment made the card wider than the window when the rubric's comment bank held
   overall comments: the bank's chips counted as the narrowest the card could be (1,334 px in a 1,280 px window,
   Dec 15 2026). The bank's box under the Overall Comment now asks for no width of its own (teacher/assignments.css).

   Demo Mode's Science 8, with a new group piece on the Advanced lab rubric, which holds two overall comments. */

const AID = 'e2e-overall-width';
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
