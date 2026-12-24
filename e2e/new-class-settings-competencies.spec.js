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

test('wording and an I Can statement still being typed are saved when Back, or a link, takes the page away (AB2)', async ({
  page,
}) => {
  const open = async () => {
    await row(page, /^QP4/).click();
    await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
  };
  // As Back does: the page goes with the cursor still in the box.
  const leave = async () => {
    await page
      .getByRole('navigation')
      .getByRole('link', { name: 'Assignments', exact: true })
      .evaluate(link => link.click());
    await expect(page.getByRole('article').first()).toBeVisible();
    await page.goto(`${NEW_APP}/class-settings?manage=competencies`);
    await open();
  };
  await open();
  await page.getByRole('button', { name: 'Edit Wording' }).click();
  await page.getByLabel('Curricular Competency', { exact: true }).fill('Ask better questions');
  await leave();
  await expect(page.locator('main')).toContainText('Ask better questions');
  await page.getByLabel('Add an I Can statement').fill('I can ask why');
  await leave();
  await expect(page.locator('input[value="I can ask why"]')).toBeVisible();
});

test('Restore Original Wording is there once it was edited, and a shut folder opens under a drag (Y19, Z5)', async ({
  page,
}) => {
  const more = page.getByRole('button', { name: 'More actions for Hypotheses' });
  const restore = page.getByRole('menuitem', { name: 'Restore Original Wording' });
  await more.click();
  await expect(page.getByRole('menuitem', { name: 'Remove from Class…' })).toBeVisible();
  await expect(restore).toHaveCount(0);
  await page.keyboard.press('Escape');
  const words = () =>
    page.evaluate(() => window.getSections('sci8').find(({ name }) => name === 'Hypotheses').tags[0].text);
  const original = await words();
  await row(page, /Hypotheses/)
    .first()
    .click();
  await page.setViewportSize({ width: 1440, height: 2400 }); // all of it on screen, for the drag
  const over = async place => {
    const { x, y, width, height } = await place.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
  };
  await over(page.getByRole('button', { name: 'Move competency: Hypotheses' }));
  await page.mouse.down();
  await over(folder);
  await expect(inside.first()).toBeVisible();
  // Over one inside it, it stays open.
  await over(inside.nth(1));
  await over(inside.nth(2));
  await expect(inside.nth(1)).toBeVisible();
  await page.mouse.up();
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
