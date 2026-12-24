// Boxes on the rebuilt Assignments page open with the browser's animations stuck, in Demo Mode. The test names the line of
// docs/plans/assignments-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const RUBRIC = 'Cell Microscope Lab';
const card = page => page.getByRole('article', { name: RUBRIC, exact: true });
const title = page => card(page).getByRole('button', { name: RUBRIC, exact: true });
const menu = async (page, name) => {
  await title(page).hover();
  await card(page)
    .getByRole('button', { name: `More for ${RUBRIC}` })
    .click();
  await page.getByRole('menuitem', { name }).click();
};

async function openPage(page) {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
}

test('a window and the form open and can be used while animations are stuck (N35)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openPage(page);
  // The clock of every animation stands still, as an embedded browser was seen to do (shared/motion-safety.js).
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await menu(page, /^Print Rubrics/);
  const box = page.getByRole('dialog', { name: 'Print Rubrics' });
  const seen = async () =>
    box.evaluate(each => {
      let faded = 1;
      for (let at = each; at; at = at.parentElement) faded *= Number(getComputedStyle(at).opacity);
      return faded;
    });
  await expect(box).toBeVisible();
  await expect.poll(seen, { timeout: 3000 }).toBe(1);
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
});
