// Groups Asking, Change Groups and the Work Wall over the rebuilt Assignments page (features/work-groups/,
// features/work-wall/). Each test names the lines of assignments-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const LAB = 'Light Refraction Lab';
const card = (page, title) => page.getByRole('article', { name: title, exact: true });
const box = (page, name) => page.getByRole('dialog', { name });
const askingBox = page => box(page, /Asking to Work Together$/);
const column = (page, name) => box(page, 'Change Groups').getByRole('region', { name, exact: true });

async function openCard(page, title) {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
  await card(page, title).getByRole('button', { name: title, exact: true }).click();
}

const menu = (page, title) => card(page, title).getByRole('button', { name: `More for ${title}` });

async function choose(page, title, line) {
  await card(page, title).getByRole('button', { name: title, exact: true }).hover(); // a closed card's buttons show then
  await menu(page, title).click();
  await page.getByRole('menuitem', { name: line, exact: true }).click();
}

async function drag(page, name, to) {
  const from = await box(page, 'Change Groups').getByText(name, { exact: true }).boundingBox();
  const into = await column(page, to).boundingBox();
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(into.x + into.width / 2, into.y + 30, { steps: 5 });
  await page.mouse.up();
}

test('groups that ask are answered here: OK, Say No, then the last, and the button goes (D19)', async ({ page }) => {
  await openCard(page, LAB);
  const button = card(page, LAB).getByRole('button', { name: /Groups? Asking$/ });
  await expect(button).toHaveText('3 Groups Asking');
  await button.click();
  const asking = askingBox(page).getByRole('listitem');
  await expect(asking).toHaveCount(3);
  await expect(asking.first()).toContainText(/Priya Kaur.*Asked \w{3} \d{1,2}:\d{2} · /);
  await asking.first().getByRole('button', { name: 'OK' }).click();
  await expect(box(page, '2 Groups Asking to Work Together')).toBeVisible();
  await expect(asking.first()).toContainText('Noor');
  await asking.first().getByRole('button', { name: 'Say No' }).click();
  await expect(box(page, '1 Group Asking to Work Together')).toBeVisible();
  await askingBox(page).getByRole('button', { name: 'OK', exact: true }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button).toHaveCount(0);
  await expect(menu(page, LAB)).toBeFocused();
  // Kept: the group told yes is on the work, and the one told no is not.
  await page.reload();
  await choose(page, LAB, 'Change Groups');
  await expect(column(page, 'Not in a Group')).toContainText('Noor Al-Rashid');
  await expect(box(page, 'Change Groups').getByText('Made by Students')).toHaveCount(2);
});

test('groups are changed by drag and by menu, a graded student stays, and Cancel keeps them (E7)', async ({ page }) => {
  await openCard(page, LAB);
  await choose(page, LAB, 'Change Groups');
  const dialog = box(page, 'Change Groups');
  await expect(dialog.getByRole('button', { name: 'Move Maya' })).toHaveCount(0);
  await drag(page, 'Priya Kaur', 'Group 3');
  await expect(column(page, 'Group 3')).toContainText('Priya Kaur');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await choose(page, LAB, 'Change Groups');
  await expect(column(page, 'Group 2')).toContainText('Priya Kaur');
  await drag(page, 'Priya Kaur', 'Not in a Group');
  await dialog.getByRole('button', { name: 'Move Sam Blackwood To…' }).click();
  await page.getByRole('menuitem', { name: 'Group 2', exact: true }).click();
  await expect(column(page, 'Group 2')).toContainText('Sam Blackwood');
  await expect(dialog.getByRole('button', { name: 'Move Sam Blackwood To…' })).toBeFocused();
  await expect(dialog.getByRole('status')).toContainText('A group of one is saved as Not in a Group.');
  await dialog.getByRole('button', { name: 'Save Groups' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await choose(page, LAB, 'Change Groups');
  await expect(column(page, 'Group 2')).toContainText('Jordan Kim');
  await expect(column(page, 'Group 2')).toContainText('Sam Blackwood');
  for (const name of ['Priya Kaur', 'Noor Al-Rashid']) await expect(column(page, 'Not in a Group')).toContainText(name);
});

test('Change on a group asking opens it, and comes back to the list (E7)', async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/assignments?course=sci8&open=sci8a21&groups=1`);
  await askingBox(page).getByRole('listitem').nth(1).getByRole('button', { name: 'Change' }).click();
  await expect(box(page, 'Change Groups').locator('[data-asked]')).toContainText('Noor');
  await box(page, 'Change Groups').getByRole('button', { name: 'Cancel' }).click();
  await askingBox(page).getByRole('button', { name: 'Later' }).click();
  await expect(card(page, LAB).getByRole('button', { name: '3 Groups Asking' })).toBeVisible();
});

test('the Work Wall grades in its own order, and the open cards show it as it closes (E8 D28)', async ({ page }) => {
  await openCard(page, LAB);
  const other = card(page, 'Cell Microscope Lab');
  await other.getByRole('button', { name: 'Cell Microscope Lab', exact: true }).click();
  await choose(page, LAB, 'Work Wall');
  const wall = box(page, 'Work Wall');
  const waiting = wall.getByRole('button', { name: /^To Grade \d+$/ });
  await expect(waiting).toHaveText('To Grade 4');
  await waiting.click();
  const those = wall.getByRole('region').getByRole('button');
  await expect(those).toHaveCount(4);
  await those.nth(1).click();
  const grader = page.getByRole('dialog').filter({ hasText: 'Overall Comment' });
  await expect(grader).toContainText('2 of 4');
  await grader.getByRole('button', { name: 'Proficient', exact: true }).first().click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(waiting).toHaveText('To Grade 3');
  // One level alone, under its heading. Pressed again, everyone shows.
  const proficient = wall.getByRole('button', { name: /^Proficient \d+$/ });
  await proficient.click();
  const has = Number((await proficient.textContent()).replace(/\D/g, ''));
  expect(has).toBeGreaterThan(0);
  await expect(wall.getByRole('region', { name: 'Proficient' }).getByRole('button')).toHaveCount(has);
  await expect(wall.getByRole('region')).toHaveCount(1);
  await proficient.click();
  await expect(wall.getByRole('button', { name: /^All \d+$/ })).toHaveAttribute('aria-pressed', 'true');
  await wall.getByRole('button', { name: 'Back to Assignments' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(menu(page, LAB)).toBeFocused();
  for (const title of [LAB, 'Cell Microscope Lab'])
    await expect(card(page, title).getByRole('button', { name: title, exact: true })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  await expect(card(page, LAB)).toContainText('3 To Grade');
});

test('View as Student opens the student’s page at this work (E6)', async ({ page }) => {
  await openCard(page, 'Cell Microscope Lab');
  await choose(page, 'Cell Microscope Lab', 'View as Student');
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(preview.getByRole('heading', { name: 'Cell Microscope Lab' })).toBeVisible();
});

test('one student picked has no Work Wall, a quiz no Change Groups, and a Draft none of these (E6 E7 E8)', async ({
  page,
}) => {
  await openCard(page, LAB);
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').nth(2).click();
  await expect(page.getByText(/^Grading: /)).toBeVisible();
  await menu(page, LAB).click();
  await expect(page.getByRole('menuitem', { name: 'Change Groups' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Work Wall' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  for (const [title, line] of [
    ['Data Patterns Quick Check', 'Assign'],
    ['Plant Growth Quick Check', 'Class Results'],
  ]) {
    await card(page, title).getByRole('button', { name: title, exact: true }).hover();
    await menu(page, title).click();
    await expect(page.getByRole('menuitem', { name: line })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Change Groups' })).toHaveCount(0);
    if (line === 'Assign')
      await expect(page.getByRole('menuitem', { name: /^(View as Student|Work Wall)$/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});
