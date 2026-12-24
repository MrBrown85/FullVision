// The rebuilt Assignments page can be read in light and dark, and its boxes open with animations stuck, in Demo Mode.
// Each test names the lines of docs/plans/assignments-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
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

for (const colorScheme of ['light', 'dark'])
  test(`every word has the contrast to be read, ${colorScheme}: a card, both other views, the Bank and Print (N33 X17 AB5)`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPage(page);
    // Asked again while a colour is still on its way.
    const faint = async () => {
      const { violations } = await new AxeBuilder({ page })
        // The student list beside it is every page's, and its grades have a colour of their own to settle.
        .exclude('aside[aria-label="Student roster"]')
        .withRules(['color-contrast'])
        .analyze();
      return violations.flatMap(({ nodes }) =>
        nodes.map(({ html, any }) => `${any[0]?.message} ${html.slice(0, 120)}`),
      );
    };
    await title(page).click();
    await expect(card(page).locator('[data-row]').first()).toBeVisible();
    await expect.poll(faint, 'a rubric card').toEqual([]);
    await title(page).click();
    await menu(page, /^Print Rubrics/);
    await expect(page.getByRole('dialog', { name: 'Print Rubrics' })).toBeVisible();
    await expect.poll(faint, 'Print Rubrics').toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('main').getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rubrics' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(faint, 'the Rubric Bank').toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Calendar' }).click();
    await page.locator('[data-bar]').first().click();
    await expect.poll(faint, 'the calendar').toEqual([]);
    await page.getByRole('tab', { name: 'Bulk Edit' }).click();
    await expect(page.getByRole('row').nth(2)).toBeVisible();
    await expect.poll(faint, 'Bulk Edit').toEqual([]);
  });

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
