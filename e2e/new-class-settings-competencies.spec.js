// Class Settings' Competencies tab in the new web app. Each test names the lines of docs/plans/class-settings-parity.md
// it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const card = (page, name) => page.getByRole('region', { name, exact: true });
const question = page => page.getByRole('alertdialog');
const row = (page, name) => page.getByRole('button', { name, expanded: false });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=competencies`);
  await expect(card(page, 'How Folders Count')).toBeVisible();
});

test('a new competency is named, moved by key, and stays after a reload (AA1, Z1, Z6, Y7)', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Competency' }).click();
  const title = page.getByLabel('Title', { exact: true });
  await expect(title).toBeFocused();
  await page.keyboard.type('Lab Safety');
  await page.keyboard.press('Tab');
  await page.keyboard.type('lab-1');
  await page.getByLabel('Add an I Can statement').fill('I can work safely');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('I Can Statements 1')).toHaveValue('I can work safely');
  await page.getByLabel('Folder', { exact: true }).selectOption('Evaluating');
  await page.getByRole('button', { name: 'Move competency: Lab Safety' }).press('ArrowUp');
  await page.reload();
  const codes = page.getByRole('group', { name: 'Evaluating' }).getByRole('button', { name: /^Move competency/ });
  await expect(codes).toHaveCount(7);
  await expect(codes.nth(5)).toHaveAccessibleName('Move competency: Lab Safety');
});

test('Remove says whose grade changes, and Re-link puts it back (AA2, AA4, AA14, AA19, AA20)', async ({ page }) => {
  await page.getByRole('button', { name: 'More actions for Hypotheses' }).click();
  await page.getByRole('menuitem', { name: 'Remove from Class…' }).click();
  await expect(question(page)).toContainText('Its scores are kept, so Re-link can put it back.');
  await question(page).getByRole('button', { name: 'Remove' }).click();
  await expect(row(page, /^QP4/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Re-link Curriculum' }).click();
  await expect(page.getByRole('checkbox', { name: /^Science 8/ })).toBeChecked();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(
    page.getByRole('checkbox', { name: /Hypotheses.*You removed this from the class earlier/ }),
  ).toBeChecked();
  await expect(page.locator('main').getByRole('status')).toHaveText('1 change: add back Hypotheses. Scores are kept.');
  await page.getByRole('button', { name: 'Apply Changes' }).click();
  const asked = question(page).getByRole('button', { name: 'Apply Changes' });
  if (await asked.isVisible()) await asked.click();
  await expect(row(page, /^QP4/)).toBeVisible();
});

test('how a folder counts asks when grades move, and Cancel leaves it (Y12)', async ({ page }) => {
  const folder = page.getByRole('switch', { name: 'Processing and Analyzing Counts as One' });
  await folder.click();
  await expect(question(page)).toContainText('grades would change');
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(folder).toBeChecked();
  await folder.click();
  await question(page).getByRole('button', { name: 'Change' }).click();
  await expect(folder).not.toBeChecked();
  await expect(card(page, 'How Folders Count')).toContainText('5 competencies · 5 parts');
});
