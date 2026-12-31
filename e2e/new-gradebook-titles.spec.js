// The menu on an assessment's title in the rebuilt Gradebook (features/gradebook/), and Return under a title in the
// Competencies view, in Demo Mode. Each test names the lines of gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const title = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const menu = page => page.getByRole('menu');
const item = (page, name) => menu(page).getByRole('menuitem', { name });
const toReturn = page => page.getByRole('button', { name: /^To Return/ });
/** Every score on screen in a title's column, top to bottom. */
const scoresUnder = async (page, name) => {
  const column = await title(page, name).getAttribute('data-title');
  return page.locator(`[data-row][data-column="${column}"]`);
};
async function openMenu(page, name) {
  await title(page, name).focus();
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
});

test('a click where a title leans opens its own menu, and its column stays lit (G1 G2 G6)', async ({ page }) => {
  const name = 'Growth Journal';
  // Its top end hangs over the columns to its right.
  const box = await title(page, name).boundingBox();
  await page.mouse.click(box.x + box.width - 30, box.y + 30);
  await expect(page.getByRole('menu', { name: new RegExp(`^${name}`) })).toBeVisible();
  const first = (await scoresUnder(page, name)).first();
  await expect(first).toHaveAttribute('data-lit', 'true');
  await expect(item(page, 'Edit Assessment Details')).toHaveAttribute('href', /^\/assignments\/new\?.*edit=/);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await page.mouse.move(5, 5);
  await expect(first).not.toHaveAttribute('data-lit', 'true');
});

for (const [prints, name] of [
  ['Print Rubrics', 'Science Fair Proposal'],
  ['Print Scores', 'Data Reading Quiz'],
])
  test(`${prints} opens the print box on this assessment (G7)`, async ({ page }) => {
    await openMenu(page, name);
    await expect(item(page, 'Edit Assessment Details').locator('xpath=following-sibling::*[1]')).toHaveText(prints);
    await item(page, prints).click();
    const box = page.getByRole('dialog', { name: prints });
    await expect(box).toBeVisible();
    await expect(box).toContainText(name);

    // One that isn't in the class opens nothing. The card is asked for with it, so by then it has been looked for.
    const id = new URL(page.url()).searchParams.get('print');
    await page.goto(`${NEW_APP}/assignments?course=sci8&print=gone&open=${id}`);
    await expect(page.getByRole('button', { name, exact: true, expanded: true })).toBeVisible();
    await expect(page.getByRole('dialog', { name: /^Print/ })).toHaveCount(0);
  });

test('the titles are one Tab stop the arrows go along, however far (K4)', async ({ page }) => {
  await title(page, 'Science Fair Proposal').focus();
  await page.keyboard.press('ArrowRight');
  await expect(title(page, 'Explaining Plant Growth')).toBeFocused();
  await page.keyboard.press('End');
  const last = page.locator('[data-title]:focus');
  await expect(last).toBeInViewport();
  const name = await last.getAttribute('title');
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menu', { name })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(last).toBeFocused();
  await expect(page.locator('[data-title][tabindex="0"]')).toHaveCount(1);
});

test('marks the blank cells shown, and takes them back three ways (G8 G9 I6 J6)', async ({ page }) => {
  const name = 'Growth Journal';
  const message = page.getByRole('alert');
  const missing = page.locator('[data-row]').getByText('M', { exact: true });
  await page.getByLabel('Search students').fill('cruz');
  await expect(page.getByRole('grid', { name: 'Scores' })).toHaveAttribute('aria-rowcount', '3');
  const before = await missing.count();

  await openMenu(page, name);
  await item(page, 'Mark Blank Cells Missing').click();
  await expect(message).toContainText('1 blank cell marked Missing');
  await expect(missing).toHaveCount(before + 1);
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(missing).toHaveCount(before);

  await openMenu(page, name);
  await item(page, 'Mark Blank Cells Missing').click();
  await expect(missing).toHaveCount(before + 1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(missing).toHaveCount(before);
  await expect(message).toBeHidden();

  await openMenu(page, name);
  await item(page, 'Mark Blank Cells Missing').click();
  // Kept on the device: it is still offered after the page is opened again.
  await page.reload();
  await openMenu(page, name);
  await item(page, 'Undo Marking Blank Cells').click();
  await page.getByLabel('Search students').fill('cruz');
  await expect(missing).toHaveCount(before);
});

test('returns the drafts in one click, and takes them back after asking (G3 G10)', async ({ page }) => {
  const name = 'Light Refraction Lab';
  await expect(toReturn(page)).toContainText('2');
  await openMenu(page, name);
  await expect(page.getByText('2 drafts: Liv and Maya can’t see them yet.')).toBeVisible();
  await item(page, 'Return 2 Graded').click();
  await expect(toReturn(page)).toBeHidden();

  await openMenu(page, name);
  await item(page, 'Take Back Returned Work…').click();
  const question = page.getByRole('alertdialog', { name: 'Take Back 2 Grades?' });
  await expect(question).toContainText('Maya, Liv. They won’t see these grades');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(toReturn(page)).toBeHidden();
  await openMenu(page, name);
  await item(page, 'Take Back Returned Work…').click();
  await page.getByRole('button', { name: 'Take Back 2' }).click();
  await expect(toReturn(page)).toContainText('2');
});

test('takes one grade back from its own menu, unless Undo comes first (F5)', async ({ page }) => {
  const name = 'Light Refraction Lab';
  await openMenu(page, name);
  await item(page, 'Return 2 Graded').click();
  await expect(toReturn(page)).toBeHidden();
  await page.getByLabel('Search students').fill('maya');
  const score = (await scoresUnder(page, name)).first();
  const message = page.getByRole('alert');
  const takeBack = async () => {
    await score.click({ button: 'right' });
    await item(page, 'Take Back').click();
    await expect(message).toContainText('Taking back from Maya');
  };

  await takeBack();
  await score.click({ button: 'right' });
  await expect(item(page, 'Edit Score')).toBeVisible();
  await expect(item(page, 'Take Back')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await message.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(6500);
  await expect(toReturn(page)).toBeHidden();

  await takeBack();
  await expect(toReturn(page)).toContainText('1', { timeout: 8000 });
  await expect(message).toBeHidden();
});

test('a grade on its way back is taken back when the page is left (F5)', async ({ page }) => {
  await openMenu(page, 'Light Refraction Lab');
  await item(page, 'Return 2 Graded').click();
  await expect(toReturn(page)).toBeHidden();
  await page.getByLabel('Search students').fill('maya');
  await (await scoresUnder(page, 'Light Refraction Lab')).first().click({ button: 'right' });
  await item(page, 'Take Back').click();
  await page.reload();
  await expect(toReturn(page)).toContainText('1');
});

test('Return under a title in Competencies asks first, then hands the keyboard to the title (H8)', async ({ page }) => {
  await page.getByRole('tab', { name: 'Competencies' }).click();
  const button = page.getByRole('button', { name: 'Return 2 Graded' });
  // By the keyboard: Safari gives a button no focus from a click.
  await button.press('Enter');
  const question = page.getByRole('alertdialog', { name: 'Return 2 Grades Now?' });
  await expect(question).toContainText('Liv and Maya');
  await expect(question.getByRole('button', { name: 'Return 2 Graded' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await question.getByRole('button', { name: 'Return 2 Graded' }).click();
  await expect(button).toBeHidden();
  await expect(toReturn(page)).toBeHidden();
  await expect(page.getByRole('link', { name: 'Light Refraction Lab' })).toBeFocused();
});

test('Delete Assessment asks, moves it to Recently Deleted with its scores, and Restore brings them back (G11)', async ({
  page,
}) => {
  const name = 'Data Reading Quiz';
  const scores = async () => (await scoresUnder(page, name)).allInnerTexts();
  const before = await scores();
  expect(before.join('')).toMatch(/\d/);
  const ask = page.getByRole('alertdialog', { name: `Delete “${name}”?` });
  const choose = async () => {
    await openMenu(page, name);
    await item(page, 'Delete Assessment').click();
    await expect(ask).toContainText('It moves to Recently Deleted with its scores and the work students sent.');
  };
  await choose();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toHaveCount(0);
  expect(await scores()).toEqual(before);

  await choose();
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(title(page, name)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(scores).toEqual(before);

  await choose();
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(title(page, name)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(scores).toEqual(before);

  await choose();
  await ask.getByRole('button', { name: 'Delete' }).click();
  await expect(title(page, name)).toHaveCount(0);
  await page.goto(NEW_APP + '/assignments');
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Recently Deleted' }).click();
  const list = page.getByRole('dialog', { name: 'Recently Deleted' });
  await expect(list).toContainText(name);
  await list.getByRole('button', { name: 'Restore' }).click();
  await list.getByRole('button', { name: 'Done' }).click();
  await page.goto(NEW_APP + '/gradebook');
  await expect(title(page, name)).toBeVisible();
  await expect.poll(scores).toEqual(before);
});
