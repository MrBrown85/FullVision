// The menu on a student's name in the rebuilt Gradebook (features/gradebook/), in Demo Mode. Each test names the lines
// of docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const grid = page => page.getByRole('grid');
const name = (page, who) => page.getByRole('rowheader').getByRole('link', { name: who });
const item = (page, words) => page.getByRole('menuitem', { name: words });
const rowOf = (page, who) => page.getByRole('row').filter({ has: name(page, who) });
const marked = (page, who, mark) => rowOf(page, who).getByRole('gridcell').getByText(mark, { exact: true });
const message = page => page.getByRole('alert');

test.beforeEach(async ({ page }) => {
  // Wide enough to draw every column.
  await page.setViewportSize({ width: 3200, height: 900 });
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
});

test('a click opens the menu, and a click with ⌘ or Ctrl opens the student page (D6 D7)', async ({ page, context }) => {
  const who = 'Mateo Cruz';
  await name(page, who).click();
  await expect(page.getByRole('menu', { name: who })).toBeVisible();
  await expect(item(page, 'Open Student Page')).toHaveAttribute('href', /\/student\?id=/);
  await item(page, 'Show Only This Student').click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '3');
  await expect(page.getByText('Showing 1 Student', { exact: true })).toBeVisible();
  await name(page, who).click({ button: 'right' });
  await item(page, 'Show All Students').click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '29');

  const opened = context.waitForEvent('page');
  await name(page, who).click({ modifiers: ['ControlOrMeta'] });
  expect((await opened).url()).toContain('/student?id=');
  await expect(page.getByRole('menu')).toBeHidden();
});

test('Show Only This Student keeps the student once the server names them (B19)', async ({ page }) => {
  const who = 'Mateo Cruz';
  await name(page, who).click();
  await item(page, 'Show Only This Student').click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '3');
  const link = await name(page, who).getAttribute('href');
  const before = new URL(link, NEW_APP).searchParams.get('id');
  const named = '90000000-0000-4000-8000-000000000001';
  // What the save of a student just added does when it comes back.
  await page.evaluate(([from, to]) => window._rekey('sci8', 'student', from, to), [before, named]);
  await expect(name(page, who)).toHaveAttribute('href', new RegExp(`id=${named}`));
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '3');
  await expect(page.getByText('Showing 1 Student', { exact: true })).toBeVisible();
  await name(page, who).click();
  await item(page, 'Show All Students').click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '29');
});

test('marks the blank cells on screen Missing, and takes them back three ways (D9 D12 D14)', async ({ page }) => {
  const who = 'Mateo Cruz';
  const missing = marked(page, who, 'M');
  const before = await missing.count();
  const mark = async () => {
    await name(page, who).click();
    await item(page, 'Mark Missing').hover();
    const line = item(page, /^All Blank Cells/);
    const count = Number((await line.innerText()).match(/\d+/)[0]);
    await line.click();
    await expect(message(page)).toContainText(`${count} blank cells marked Missing for ${who}`);
    await expect(missing).toHaveCount(before + count);
  };
  await mark();
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(missing).toHaveCount(before);
  await mark();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(missing).toHaveCount(before);
  await expect(message(page)).toBeHidden();
  await mark();
  await page.reload();
  await name(page, who).click();
  await item(page, 'Undo Last Marking').click();
  await expect(missing).toHaveCount(before);
  await name(page, who).click();
  await expect(item(page, 'Undo Last Marking')).toBeHidden();
});

test('excuses, clears and copies missing work, in either view (D8 D10 D11)', async ({ page, context, browserName }) => {
  // Each browser knows its own permissions; Firefox has none for the clipboard.
  const allowed = { chromium: ['clipboard-read', 'clipboard-write'], webkit: ['clipboard-read'], firefox: [] };
  await context.grantPermissions(allowed[browserName], { origin: NEW_APP });
  const who = 'Ethan Dubois';
  await name(page, who).click();
  await item(page, /^Copy Missing Work List/).click();
  await expect(message(page)).toHaveText('Missing work list copied');
  const list = await page.evaluate(() => navigator.clipboard.readText());
  expect(list).toMatch(/^Ethan Dubois: missing work in .+\n.+ \(\w+ \d+\)$/);

  await page.getByRole('tab', { name: 'Competencies' }).click();
  await name(page, who).click();
  await item(page, 'Excuse').hover();
  await item(page, /^Missing Cells/).click();
  await expect(message(page)).toContainText(`1 cell marked Excused for ${who}`);
  await page.getByRole('tab', { name: 'Scores' }).click();
  await expect(marked(page, who, 'M')).toHaveCount(0);
  await name(page, who).click();
  await expect(item(page, /^Copy Missing Work List/)).toHaveAttribute('aria-disabled', 'true');
  await item(page, 'Clear').hover();
  await item(page, /^All Excused/).click();
  await expect(message(page)).toContainText('Excused cleared from');
  await expect(marked(page, who, 'EXC')).toHaveCount(0);
});

test('the keyboard opens the menu and its lists, and gets the grid back (K2 K5)', async ({ page }) => {
  await page.getByRole('gridcell').first().click();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(item(page, 'Open Student Page')).toBeFocused();
  await page.keyboard.press('End');
  await expect(item(page, 'Clear')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  const list = page.getByRole('menu', { name: 'Excuse' });
  await expect(list.getByRole('menuitem', { name: /^Blank Cells/ })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(list).toBeHidden();
  await expect(item(page, 'Excuse')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(item(page, 'Excuse')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+F10');
  await expect(item(page, 'Open Student Page')).toBeFocused();
});
