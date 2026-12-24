// Class Settings' Grading tab in the new web app. Each test names the lines of docs/plans/class-settings-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const card = (page, name) => page.getByRole('region', { name, exact: true });
const check = page => card(page, 'Check With a Student');
const question = page => page.getByRole('alertdialog');

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=grading`);
  await page.getByRole('radio', { name: /^Both/ }).check();
});

test('a method that moves grades asks first, and Cancel leaves it (S10, S11, W1)', async ({ page }) => {
  const highest = page.getByRole('radio', { name: /^Highest Score/ });
  const before = await check(page).getByRole('strong').first().textContent();
  await highest.click();
  await expect(question(page)).toContainText(/overall proficiency for \d+ of your 27 students/);
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(highest).not.toBeChecked();
  await highest.click();
  await question(page).getByRole('button', { name: 'Change Method' }).click();
  await expect(highest).toBeChecked();
  await expect(check(page).getByRole('strong').first()).not.toHaveText(before);
});

test('markers move only in Edit, Save asks and Undo puts them back (V5, V9, V14, V15, V20, V22, W7)', async ({
  page,
}) => {
  const scale = card(page, 'Points and Proficiency');
  await expect(scale.getByRole('img', { name: '3 counts as 75%' })).toBeVisible();
  await scale.getByRole('button', { name: 'Edit' }).click();
  await scale.getByRole('button', { name: '3 counts as 75%' }).focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect(scale.getByRole('button', { name: '3 counts as 81%' })).toBeFocused();
  await scale.getByRole('button', { name: 'Put 3 back at 75%' }).click();
  await expect(scale.getByRole('button', { name: 'Save' })).toBeDisabled();
  await scale.getByRole('button', { name: 'BC Letter Bands' }).click();
  await expect(check(page)).toContainText('Was ');
  await scale.getByRole('button', { name: 'Save' }).click();
  await expect(question(page)).toContainText('3: 75% → 80%.');
  await question(page).getByRole('button', { name: 'Save' }).click();
  await expect(scale.getByRole('img', { name: '3 counts as 80%' })).toBeVisible();
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(scale.getByRole('img', { name: '3 counts as 75%' })).toBeVisible();
});

test('a draft shows in Check With a Student only once saved, and the ruler is there in every style (V2 W9)', async ({
  page,
}) => {
  const percent = card(page, 'Course Percentage');
  await percent.getByRole('button', { name: 'Edit' }).click();
  await expect(check(page)).toContainText('40%');
  await percent.getByLabel('Weight percent').first().fill('30');
  await percent.getByLabel('Weight percent').nth(1).fill('45');
  await expect(percent.getByRole('status')).toHaveText('Total: 100 / 100%');
  await expect(check(page)).toContainText('40%');
  await expect(check(page)).not.toContainText('45%');
  await percent.getByRole('button', { name: 'Save' }).click();
  await question(page).getByRole('button', { name: 'Save' }).click();
  await expect(check(page)).toContainText('45%');
  for (const style of ['Letter', 'Proficiency']) {
    await page.getByRole('radio', { name: new RegExp(`^${style}`) }).check();
    await expect(card(page, 'Points and Proficiency').getByRole('button', { name: 'Edit' })).toBeVisible();
  }
});

test('a list an older FullVision kept is shown with Discard My Changes (U32)', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem('gb-category-draft-sci8', '{"rows":[{"name":"Mine","weight":100,"calcMode":"points"}]}'),
  );
  await page.reload();
  const percent = card(page, 'Course Percentage');
  await expect(percent).toContainText('Mine · 100% · Total Points');
  await percent.getByRole('button', { name: 'Discard My Changes' }).click();
  await expect(percent).not.toContainText('Mine · 100%');
  await expect(percent.getByText('40%').first()).toBeVisible();
});

test('counts the year so far, though a report was in view (A9 S21)', async ({ page }) => {
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }).click();
  await expect(card(page, 'Course Percentage')).toHaveCount(0);
  const term = () => page.evaluate(() => window.getActiveTerm('sci8')?.ordinal ?? null);
  await page.evaluate(() => window.setActiveTerm('sci8', 1));
  expect(await term()).toBe(1);
  await page.goBack();
  await expect(card(page, 'Course Percentage')).toBeVisible();
  expect(await term()).toBeNull();
});

test('Edit goes to the first category, and Cancel puts everything back, with the cursor on Edit (U4 U5)', async ({
  page,
}) => {
  const percent = card(page, 'Course Percentage');
  const saved = () =>
    page.evaluate(() => JSON.stringify([window.getCategories('sci8'), window.getCourseConfig('sci8')]));
  const before = await saved();
  await percent.getByRole('button', { name: 'Edit' }).click();
  const name = percent.getByLabel('Category name').first();
  await expect(name).toBeFocused();
  const was = await name.inputValue();
  await name.fill('Changed');
  await percent.getByLabel('Weight percent').first().fill('30');
  await percent.getByLabel('Show the % As').selectOption({ index: 1 });
  await percent.getByRole('button', { name: 'Cancel' }).click();
  await expect(percent.getByRole('button', { name: 'Edit' })).toBeFocused();
  await percent.getByRole('button', { name: 'Edit' }).click();
  await expect(name).toHaveValue(was);
  await expect(percent.getByLabel('Weight percent').first()).toHaveValue('40');
  expect(await saved()).toBe(before);
});

test('weights must total 100, and leaving with changes asks (U6, U9, U11)', async ({ page }) => {
  const percent = card(page, 'Course Percentage');
  await percent.getByRole('button', { name: 'Edit' }).click();
  await percent.getByRole('slider').first().press('Shift+ArrowLeft');
  await expect(percent.getByLabel('Weight percent').first()).toHaveValue('35');
  await percent.getByLabel('Weight percent').first().fill('30');
  await expect(percent.getByRole('status')).toHaveText('Total: 95 / 100% (weights must total 100)');
  await expect(percent.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Details' }).click();
  await question(page).getByRole('button', { name: 'Keep Editing' }).click();
  await expect(percent.getByLabel('Weight percent').first()).toHaveValue('30');
  await page.getByRole('tab', { name: 'Details' }).click();
  await question(page).getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByLabel('Class Name')).toBeVisible();
  await page.getByRole('tab', { name: 'Grading' }).click();
  await expect(percent.getByText('40%').first()).toBeVisible();
});
