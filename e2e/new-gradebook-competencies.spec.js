// The rebuilt Gradebook's Competencies view (features/gradebook/), in Demo Mode. Each test names the lines of
// gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { chooseCell } from './new-grader.js';

const grid = page => page.getByRole('grid', { name: 'Scores by competency' });
const chosen = page => page.getByRole('gridcell', { selected: true });
const codes = page => grid(page).getByRole('columnheader').locator('button[data-column]');
const cellAt = (page, row, at) => page.locator(`[data-row="${row}"][data-column="${at}"]`);
const names = page => grid(page).getByRole('rowheader');
const averages = page => page.getByRole('row', { name: /^Class Average/ });
/** The first column whose assessment's heading has these words in it. */
const columnOf = (page, words) =>
  codes(page).evaluateAll(
    (all, want) => all.findIndex(code => code.closest('[role=columnheader]').innerText.includes(want)),
    words,
  );
/** Brings a column on screen, and chooses its cell on a row. */
async function choose(page, row, at) {
  await codes(page).nth(at).focus();
  await chooseCell(cellAt(page, row, at));
  return cellAt(page, row, at);
}

test.beforeEach(async ({ page }) => {
  // Demo Mode's days move with today. Held still, so a day on screen can be checked.
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00-08:00'));
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(grid(page)).toBeVisible();
});

test('a column for each criterion, or each competency, as the class is kept (H1 H2 H5)', async ({ page }) => {
  const heading = grid(page).getByRole('columnheader', { name: /Science Fair Proposal/ });
  await expect(heading.getByText('Projects & Communication')).toBeVisible();
  await expect(heading.getByText('Dec 21')).toBeVisible();
  await expect(codes(page).first()).toHaveText('Variable Identification');
  await page.getByLabel('Rubric columns').selectOption('Rubrics by Competency');
  await expect(codes(page).first()).toHaveText('QP2');
  await page.reload();
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(codes(page).first()).toHaveText('QP2');
  // Work with one score names every competency it feeds.
  await expect(codes(page).nth(await columnOf(page, '/ 80'))).toHaveText('QP1 PA3 EV5');
});

test('the search and the sort hold from one view to the other (B2)', async ({ page }) => {
  await page.locator('button[title^="Click to sort by Overall"]').click();
  const first = await names(page).first().locator('a').innerText();
  await page.getByRole('tab', { name: 'Scores' }).click();
  await expect(page.getByRole('rowheader').first().locator('a')).toHaveText(first);
  await page.getByLabel('Search students').fill('cruz');
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '3');
});

test('a long title and a code say themselves in full (H3 H4 K4)', async ({ page }) => {
  const tip = page.getByRole('tooltip');
  const code = codes(page).nth(await columnOf(page, 'Explaining Plant Growth'));
  await code.hover();
  await expect(tip).toContainText('PA3 Construct and use a range of methods');
  await expect(tip).toContainText('Data Representation');
  await expect(tip.getByRole('listitem').first()).toHaveText(/^I can /);
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);

  await codes(page).first().focus();
  await expect(tip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await page.keyboard.press('End');
  await expect(codes(page).last()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await expect(codes(page).first()).toBeFocused();
  await expect(codes(page).and(page.locator('[tabindex="0"]'))).toHaveCount(1);

  await codes(page)
    .nth(await columnOf(page, '/ 80'))
    .focus();
  const title = page.getByRole('link', { name: 'Mid-Year Comprehensive Exam' });
  await title.hover();
  await expect(tip).toHaveText('Mid-Year Comprehensive Exam');
  await expect(title).toHaveAttribute('href', /\/assignments\?course=\w+&open=\w+/);
});

test('a level saves at once and moves down, and the averages follow (H9 H10 H13 H15)', async ({ page }) => {
  const at = await columnOf(page, 'Explaining Plant Growth');
  const cell = await choose(page, 2, at);
  await expect(cell).toHaveText('—');
  const [name, average] = [names(page).nth(2), averages(page)];
  const before = [await name.innerText(), await average.innerText()];
  await page.keyboard.press('1');
  await expect(cell).toHaveText('1');
  await expect(chosen(page)).toHaveAttribute('data-row', '3');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('1');
  await expect(name).not.toHaveText(before[0], { useInnerText: true });
  await expect(average).not.toHaveText(before[1], { useInnerText: true });

  for (const [key, text] of [
    ['+', '1+'],
    ['-', '1+'],
    ['2', '2'],
    ['-', '2−'],
    ['-', '2'],
    ['7', '2'],
    ['4', '4'],
  ]) {
    await chooseCell(cell);
    await page.keyboard.press(key);
    await expect(cell).toHaveText(text);
  }
  await chooseCell(cell);
  await page.keyboard.press('+');
  await expect(cell).toHaveText('4');

  await page.keyboard.press('0');
  await expect(cell).toHaveText('—');
  const message = page.getByRole('alert');
  await expect(message).toContainText('Score cleared for');
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(cell).toHaveText('4');
  await expect(cell).toHaveAttribute('aria-selected', 'true');
});

test('points show their percent as they are typed, and 0 is a score (H6 H11 H13)', async ({ page }) => {
  const cell = await choose(page, 1, await columnOf(page, '/ 12'));
  await page.keyboard.press('9');
  await expect(cell).toContainText('75.0%');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('15');
  await expect(cell).toContainText('125.0%bonus');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('0');
  await page.keyboard.press('Enter');
  await expect(cell).toHaveText('0/120.0%');
  await expect(chosen(page)).toHaveAttribute('data-row', '2');
  await expect(cell.getByRole('textbox')).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Delete');
  await expect(cell).toHaveText('—');
});

test('C and X mark work Complete and Incomplete (H12)', async ({ page }) => {
  const cell = await choose(page, 1, await columnOf(page, '✓/✗'));
  await page.keyboard.press('x');
  await expect(cell).toHaveText('✗');
  await expect(chosen(page)).toHaveAttribute('data-row', '2');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('c');
  await expect(cell).toHaveText('✓');
});

test('a rubric’s competency is not typed on, and → goes on to the next row (C2 H14)', async ({ page }) => {
  await page.getByLabel('Rubric columns').selectOption('Rubrics by Competency');
  const cell = await choose(page, 0, 0);
  const shown = await cell.innerText();
  await page.keyboard.press('1');
  await expect(page.getByRole('grid').getByText('Scored on the rubric. Press Return to open it.')).toBeVisible();
  await expect(cell).toHaveText(shown);
  await choose(page, 0, (await codes(page).count()) - 1);
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page)).toHaveAttribute('data-row', '1');
  await expect(chosen(page)).toHaveAttribute('data-column', '0');
});

for (const view of ['Scores', 'Competencies'])
  test(`Tab at either end of a row leaves the grid in ${view} (K9)`, async ({ page }) => {
    await page.getByRole('tab', { name: view }).click();
    const box = page.getByRole('grid');
    const last = Number(await box.getAttribute('aria-colcount')) - 2;
    for (const [key, column] of [
      ['Tab', last],
      ['Shift+Tab', 0],
    ]) {
      await box.focus();
      await page.keyboard.press('ArrowDown');
      for (let i = 0; i < last; i++) await page.keyboard.press(key === 'Tab' ? 'ArrowRight' : 'ArrowLeft');
      await expect(chosen(page)).toHaveAttribute('data-column', String(column));
      const row = await chosen(page).getAttribute('data-row');
      await page.keyboard.press(key);
      await expect(box).not.toBeFocused();
      await expect(chosen(page)).toHaveAttribute('data-row', row);
      await expect(chosen(page)).toHaveAttribute('data-column', String(column));
    }
  });

test('a score has the menu it has in Scores (H16)', async ({ page }) => {
  const menu = page.getByRole('menu', { name: /^Score for / });
  const pick = async (cell, line) => {
    await cell.click({ button: 'right' });
    await menu.getByRole('menuitem', { name: line }).click();
    await expect(menu).toHaveCount(0);
  };
  const at = await columnOf(page, 'Explaining Plant Growth');
  const cell = await choose(page, 2, at);
  await page.keyboard.press('3');
  await cell.click({ button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Edit Score',
    'Clear Score',
    'Mark Missing',
    'Excuse',
    'Mark Late',
    'Add Observation',
  ]);
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await expect(cell).toHaveAttribute('data-lit', 'true');
  await page.keyboard.press('Escape');
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  await pick(cell, 'Mark Missing');
  await expect(cell).toHaveText('M');
  await pick(cell, 'Undo Missing');
  await expect(cell).toHaveText('3');
  await pick(cell, 'Edit Score');
  await expect(page.getByRole('grid').getByText('Type a level from 1 to 4.')).toBeVisible();
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('2');
  await expect(cell).toHaveText('2');
  await pick(cell, 'Clear Score');
  await expect(cell).toHaveText('—');
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(cell).toHaveText('2');

  const points = await choose(page, 1, await columnOf(page, '/ 12'));
  await page.keyboard.press('9');
  await page.keyboard.press('Enter');
  await pick(points, 'Edit Score');
  await expect(points.getByRole('spinbutton')).toHaveValue('9');
});

test('a heading has the menu a title has in Scores (H17)', async ({ page }) => {
  const at = await columnOf(page, 'Explaining Plant Growth');
  await codes(page).nth(at).focus();
  const menu = page.getByRole('menu', { name: 'Explaining Plant Growth' });
  const link = page.getByRole('link', { name: 'Explaining Plant Growth' });
  await link.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'View Class Results' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Edit Assessment Details' })).toHaveAttribute(
    'href',
    /^\/assignments\/new\?.*edit=/,
  );
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  await codes(page).nth(at).focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await expect(cellAt(page, 0, at)).toHaveAttribute('data-lit', 'true');
  await menu.getByRole('menuitem', { name: 'Mark Blank Cells Missing' }).click();
  await expect(page.getByRole('alert')).toContainText(/blank cells? marked Missing/);
  await expect(cellAt(page, 2, at)).toHaveText('M');
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(cellAt(page, 2, at)).toHaveText('—');

  await codes(page).nth(at).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'View Class Results' }).click();
  await expect(page.getByRole('complementary').filter({ hasText: 'Explaining Plant Growth' })).toBeVisible();
});
