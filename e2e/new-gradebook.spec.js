// The rebuilt Gradebook's Scores view (features/gradebook/), in Demo Mode. Each test names the lines of
// gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { chooseCell } from './new-grader.js';

const grid = page => page.getByRole('grid', { name: 'Scores' });
const chosen = page => page.getByRole('gridcell', { selected: true });
const names = page => page.getByRole('rowheader').locator('a');
const box = page => page.getByRole('gridcell').getByRole('textbox');
const size = async page => [
  Number(await grid(page).getAttribute('aria-rowcount')) - 2,
  Number(await grid(page).getAttribute('aria-colcount')) - 1,
];
/** A column whose work is typed as asked: 'points' out of 10, or one 'level'. */
const column = (page, kind) =>
  page.evaluate(want => {
    const titles = [...document.querySelectorAll('[role=columnheader]')];
    return titles.findIndex(title => (want === 'points' ? /Out of 10$/ : /Quick Check/).test(title.innerText.trim()));
  }, kind);
const cellAt = (page, row, at) => page.locator(`[data-row="${row}"][data-column="${at}"]`);

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
});

test('opens on Scores with everyone, and finds students and work (A1 A9 B3 B4 B6 B9 B11)', async ({ page }) => {
  await expect(page.getByRole('tab', { name: 'Scores' })).toHaveAttribute('aria-selected', 'true');
  const all = await size(page);
  const search = page.getByLabel('Search students');
  await search.fill('zzz');
  await expect(page.getByText('No students match “zzz”.')).toBeVisible();
  await search.press('Escape');
  await expect(search).toBeFocused();
  expect(await size(page)).toEqual(all);

  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  const boxes = page.getByRole('checkbox');
  // By the keyboard: Safari gives a box no focus from a click.
  await boxes.first().press('Space');
  await expect(boxes.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(boxes.nth(1)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(filter).toBeFocused();
  await expect.poll(async () => (await size(page))[1]).toBeLessThan(all[1]);
  await page.getByRole('button', { name: /^Remove Filter/ }).click();
  await expect.poll(() => size(page)).toEqual(all);
});

test('Show leaves the work waiting, and a second press brings the rest back (B13)', async ({ page }) => {
  const all = await size(page);
  const show = page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^To Return/ });
  await show.click();
  await expect.poll(async () => (await size(page))[0]).toBeLessThan(all[0]);
  await show.click();
  await expect.poll(() => size(page)).toEqual(all);
});

test('sorts by name and Overall, and turns the order of the work (C3 C4 C5)', async ({ page }) => {
  const first = await names(page).first().innerText();
  const byName = page.locator('button[title*="Last Name"]');
  await byName.click();
  await expect(names(page).first()).not.toHaveText(first);
  await page.locator('button[title^="Click to sort by Overall"]').click();
  await expect(names(page).first()).not.toHaveText(first);
  const newest = await page.getByRole('columnheader').first().innerText();
  await page.getByText('Newest First').click();
  await expect(page.getByRole('columnheader').first()).not.toHaveText(newest);
  await page.reload();
  await expect(page.getByRole('columnheader').first()).not.toHaveText(newest);
});

test('typing saves and moves on, and a slip is not saved (C15 E12 E13 E14 I2 I3)', async ({ page }) => {
  const level = await column(page, 'level');
  await chooseCell(cellAt(page, 2, level));
  const shown = await cellAt(page, 2, level).innerText();
  await page.keyboard.press(shown.startsWith('3') ? '2' : '3');
  await page.keyboard.press('Enter');
  await expect(cellAt(page, 2, level)).not.toHaveText(shown);
  await expect(chosen(page)).toHaveAttribute('data-row', '3');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);

  const points = await column(page, 'points');
  await chooseCell(cellAt(page, 5, points));
  await page.keyboard.press('9');
  await page.keyboard.press('Tab');
  await expect(cellAt(page, 5, points)).toContainText('9');
  await expect(chosen(page)).toHaveAttribute('data-column', String(points + 1));
  await chooseCell(cellAt(page, 5, points));
  await page.keyboard.press('9');
  await page.keyboard.press('9');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('grid').getByText(/99 was not saved\. This is out of 10, and extra credit stops at 20\./),
  ).toBeVisible();
  await expect(cellAt(page, 5, points)).toContainText('9');
  await expect(cellAt(page, 5, points)).not.toContainText('99');
});

test('undo takes scores back one at a time, and shows which (J1 J2 J7)', async ({ page }) => {
  const points = await column(page, 'points');
  const [one, two] = [cellAt(page, 6, points), cellAt(page, 7, points)];
  const before = [await one.innerText(), await two.innerText()];
  await chooseCell(one);
  for (const digit of ['1', '2']) {
    await page.keyboard.press(digit);
    await page.keyboard.press('Enter');
  }
  // The box is open on the third student, and ⌘Z there is the box's own.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(two).toContainText('2');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await page.goBack();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(two).toHaveText(before[1]);
  await expect(two).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(one).toHaveText(before[0]);
});

test('the menu on a score marks it Missing and takes that off, and keeps the score (F3)', async ({ page }) => {
  const cell = cellAt(page, 0, await column(page, 'points'));
  await chooseCell(cell);
  await page.keyboard.press('7');
  await page.keyboard.press('Escape');
  await page.keyboard.press('7');
  await page.keyboard.press('Enter');
  await expect(cell).toHaveText('7');
  const pick = async name => {
    await cell.click({ button: 'right' });
    await page.getByRole('menuitem', { name, exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
  };
  await pick('Mark Missing');
  await expect(cell).toHaveText('M');
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('5');
  await expect(grid(page).getByText(/^Marked Missing\./)).toBeVisible();
  await pick('Excuse');
  await expect(cell).toHaveText('EXC');
  await pick('Undo Excuse');
  await expect(cell).toHaveText('7');
  await pick('Mark Late');
  await expect(cell).toHaveText(/7.*L/);
  await pick('Undo Late');
  await expect(cell).toHaveText('7');
});

test('Clear Score says so, and Undo or ⌘Z puts it back (F2)', async ({ page }) => {
  const cell = cellAt(page, 0, await column(page, 'points'));
  await chooseCell(cell);
  await page.keyboard.press('7');
  await page.keyboard.press('Enter');
  const clear = async () => {
    await cell.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Clear Score' }).click();
    await expect(cell).toHaveText('—');
  };
  const message = page.getByRole('alert');
  await clear();
  await expect(message).toContainText('Score cleared for ');
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(cell).toHaveText('7');
  await expect(message).toHaveCount(0);
  await expect(grid(page)).toBeFocused();
  await clear();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(cell).toHaveText('7');
  await expect(message).toHaveCount(0);
  await clear();
  await cell.click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Clear Score' })).toHaveAttribute('aria-disabled', 'true');
});

test('the menu opens from the keyboard, and Edit Score opens the box on the score (F1)', async ({ page }) => {
  const cell = cellAt(page, 1, await column(page, 'points'));
  await chooseCell(cell);
  await page.keyboard.press('6');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowUp');
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menu', { name: /^Score for / })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Edit Score' })).toBeFocused();
  await page.keyboard.press('Enter');
  const input = cell.getByRole('spinbutton');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('6');
  await input.fill('8');
  await page.keyboard.press('Enter');
  await expect(cell).toHaveText('8');
});

test('is one Tab stop the arrows move through, and says each cell (C1 K1 K3 K8)', async ({ page }) => {
  await chooseCell(cellAt(page, 0, 0));
  await expect(grid(page)).toBeFocused();
  await expect(chosen(page)).toHaveAccessibleName(/.+, .+/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('rowheader', { selected: true })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
  await expect(chosen(page)).toBeInViewport({ ratio: 1 });
  const id = await chosen(page).getAttribute('id');
  await expect(grid(page)).toHaveAttribute('aria-activedescendant', id);
  // The titles stand still over the scores, each over its own column.
  const at = await chosen(page).getAttribute('data-column');
  const [title, cell] = await Promise.all([
    page.getByRole('columnheader').first().boundingBox(),
    chosen(page).boundingBox(),
  ]);
  expect(title.y).toBeLessThan(cell.y);
  expect(Number(at)).toBe(20);
});

test('the names widen by drag and key, and fit again (C6 C7 C9)', async ({ page }) => {
  const edge = page.getByRole('separator', { name: 'Names Column Width' });
  const width = async () => Number(await edge.getAttribute('aria-valuenow'));
  const fitted = await width();
  const { x, y } = await edge.boundingBox();
  await page.mouse.move(x + 3, y + 300);
  await page.mouse.down();
  await page.mouse.move(x + 53, y + 300, { steps: 3 });
  await page.mouse.up();
  await expect.poll(width).toBe(fitted + 50);
  await page.reload();
  await expect.poll(width).toBe(fitted + 50);
  await edge.dblclick({ position: { x: 3, y: 300 } });
  await expect.poll(width).toBe(fitted);
  const titles = page.getByRole('separator', { name: 'Titles Row Height' });
  const height = Number(await titles.getAttribute('aria-valuenow'));
  await titles.press('ArrowDown');
  await expect(titles).toHaveAttribute('aria-valuenow', String(height + 8));
});

test('keeps to one row and shorter rows in a small window (B18 C10)', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await expect.poll(async () => (await cellAt(page, 0, 0).boundingBox()).height).toBe(32);
  const tops = await Promise.all(
    [page.getByRole('tab', { name: 'Scores' }), page.getByRole('link', { name: /New Assessment/ })].map(async part => {
      const { y, height } = await part.boundingBox();
      return y + height / 2;
    }),
  );
  expect(Math.abs(tops[0] - tops[1])).toBeLessThan(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
