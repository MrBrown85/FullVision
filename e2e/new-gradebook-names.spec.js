// The menu on a student's name in the rebuilt Gradebook (features/gradebook/), in Demo Mode. Each test names the lines
// of docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { chooseCell } from './new-grader.js';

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

test('a link holds its student and its competency through a reload once the server names them (B19)', async ({
  page,
}) => {
  const who = 'Mateo Cruz';
  const student = new URL(await name(page, who).getAttribute('href'), NEW_APP).searchParams.get('id');
  const section = await page.evaluate(() => window.getSections('sci8')[0].id);
  const [studentNow, sectionNow] = [1, 2].map(n => `90000000-0000-4000-8000-00000000000${n}`);
  const isNarrowed = async () => {
    await expect(name(page, who)).toBeVisible();
    await expect(page.getByText('Showing 1 Student', { exact: true })).toBeVisible();
    const chip = page.getByRole('button', { name: /^Remove Filter: / });
    await expect(chip).toHaveCount(1);
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    const list = page.getByRole('group', { name: 'Filter', exact: true }).getByRole('group', { name: 'Competencies' });
    const closed = list.getByRole('button', { expanded: false });
    while (await closed.count()) await closed.first().click();
    await expect(list.getByRole('checkbox', { name: await chip.innerText(), exact: true })).toBeChecked();
    await page.keyboard.press('Escape');
  };
  const renamed = () => page.evaluate(() => Object.keys(window._idRekeys?.sci8 ?? {}));
  await page.goto(`${NEW_APP}/gradebook?course=sci8&students=${student}&section=${section}`);
  await isNarrowed();
  const entries = await page.evaluate(() => history.length);
  await page.evaluate(
    all => all.forEach(([kind, from, to]) => window._rekey('sci8', kind, from, to)),
    [
      ['student', student, studentNow],
      ['section', section, sectionNow],
    ],
  );
  await isNarrowed();
  expect(await renamed()).toEqual([student]);
  await page.reload();
  await isNarrowed();
  // It was read from the address alone: the old ids are forgotten.
  expect(await renamed()).toEqual([]);
  await expect(page).toHaveURL(`${NEW_APP}/gradebook?course=sci8&students=${studentNow}&section=${sectionNow}`);
  expect(await page.evaluate(() => history.length)).toBe(entries);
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

test('the message has its Undo button’s edge in dark, none in light, and is the same size in both', async ({
  page,
  browserName,
}) => {
  await name(page, 'Mateo Cruz').click();
  await item(page, 'Mark Missing').hover();
  await item(page, /^All Blank Cells/).click();
  const undo = message(page).getByRole('button', { name: 'Undo' });
  await expect(message(page)).toHaveCSS('outline-style', 'none');
  await expect(message(page)).toHaveCSS('transform', /matrix\(1, 0, 0, 1, -?[\d.]+, 0\)/);
  const boxes = async () => [await message(page).boundingBox(), await undo.boundingBox()];
  const light = await boxes();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(message(page)).toHaveCSS('outline-style', 'solid');
  await expect(message(page)).toHaveCSS('outline-width', '1px');
  const edge = await undo.evaluate(button => getComputedStyle(button).borderTopColor);
  await expect(message(page)).toHaveCSS('outline-color', edge);
  expect(await boxes()).toEqual(light);
  if (browserName === 'webkit') return; // NO_HIGH_CONTRAST (new-app.js)
  // The system draws its own colours: still the one line, with no border under it.
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({ colorScheme, forcedColors: 'active' });
    await expect(message(page)).toHaveCSS('outline-style', 'solid');
    await expect(message(page)).toHaveCSS('outline-width', '1px');
    await expect(message(page)).toHaveCSS('border-top-width', '0px');
    await expect(message(page)).toHaveCSS('box-shadow', 'none');
    expect(await boxes()).toEqual(light);
  }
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
  await chooseCell(page.getByRole('gridcell').first());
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
