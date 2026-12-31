// Class Settings' Reflect tab in the new web app. Each test names the lines of class-settings-parity.md (git tag
// before-lean) it
// holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const card = (page, name) => page.getByRole('article', { name, exact: true });
const box = (page, name) => page.getByRole('textbox', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=questionnaires`);
  await expect(button(page, 'New Reflection')).toBeVisible();
});

test('a report’s reflection turns on with its Goal Check-In, and its words change here (L5, L7, L9, L12, L13)', async ({
  page,
}) => {
  const about = card(page, 'About Me');
  await about.getByRole('button', { name: 'On', exact: true }).click();
  await expect(about).toContainText('3 of 27');
  await about.getByRole('button', { name: 'Set a Closing Date' }).click();
  await about.getByLabel('Closes').fill('2020-01-01');
  await about.getByRole('button', { name: 'Save Closing Date' }).click();
  await expect(about).toContainText('That day has passed.');
  await about.getByRole('button', { name: 'Cancel' }).click();
  const report = page.getByRole('article').nth(1);
  await report.getByRole('button', { name: 'On', exact: true }).click();
  await expect(report).toContainText('with Goal Check-In');
  await report.getByRole('button', { name: 'Show Questions' }).click();
  await expect(report.getByRole('switch', { name: 'Goal Check-In' })).toBeChecked();
  const first = report.getByRole('textbox', { name: 'Question 1' });
  await first.fill('What are you proud of?');
  await first.blur();
  await report.getByRole('button', { name: 'Remove question 1' }).click();
  await expect(first).not.toHaveValue('What are you proud of?');
  await button(page, 'Undo').click();
  await expect(first).toHaveValue('What are you proud of?');
  await page.reload();
  await report.getByRole('button', { name: 'Show Questions' }).click();
  await expect(first).toHaveValue('What are you proud of?');
});

test('Preview as a Student is answered as a student would, and sends and saves nothing (M14)', async ({ page }) => {
  const kept = () => page.evaluate(() => localStorage.getItem('gb-questionnaires-sci8'));
  await button(page, 'New Reflection').click();
  await box(page, 'Title').fill('Project Check');
  await box(page, 'Question 1').fill('Which part went well?');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Planning');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Building');
  await page
    .getByRole('switch', { name: 'Required' })
    .or(page.getByRole('checkbox', { name: 'Required' }))
    .first()
    .click();
  const before = await kept();
  await button(page, 'Preview as a Student').click();
  const preview = page.getByRole('dialog', { name: 'Project Check' });
  await preview.getByRole('button', { name: 'Submit Reflection' }).click();
  await expect(preview.getByRole('alert')).toHaveText('Answer the questions marked with a star first.');
  await preview.getByLabel('Building').check();
  await preview.getByRole('button', { name: 'Submit Reflection' }).click();
  await expect(preview).toContainText('This is a preview. Nothing was sent.');
  expect(await kept()).toBe(before);
  await preview.getByRole('button', { name: 'Close' }).click();
  await expect(box(page, 'Title')).toHaveValue('Project Check');
});

test('See Answers counts the class, says who, and follows one student (N1, N2, N4, N11)', async ({ page }) => {
  await page.getByRole('article').last().getByRole('button', { name: 'See Answers' }).click();
  // Not the copy for the printer.
  const tab = page.getByRole('tabpanel');
  await expect(tab.getByText(/^19 of 27 answered/)).toBeVisible();
  await expect(tab.getByText('Not Answered (8):')).toBeVisible();
  const [bar] = await page.getByRole('button', { name: /: [1-9]\d* students$/ }).all();
  const said = await bar.getAttribute('aria-label');
  await bar.click();
  await expect(page.getByRole('status').filter({ hasText: `(${/(\d+) students$/.exec(said)[1]}):` })).toBeVisible();
  await page.getByRole('tab', { name: 'By Student' }).click();
  await expect(tab.getByText(/^Sent /).first()).toBeVisible();
  await button(page, '‹ Reflections').click();
  await expect(button(page, 'New Reflection')).toBeVisible();
});

test('a reflection is built by keyboard, kept through a reload, undone, and saved off (M1, M7, M11, M12, M15, M16, M21)', async ({
  page,
}) => {
  await button(page, 'New Reflection').click();
  await box(page, 'Title').fill('Project Check');
  await box(page, 'Question 1').fill('Which part went well?');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Planning');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Planning');
  await button(page, 'Save, Keep Off').click();
  await expect(page.getByText('Two options say the same thing.')).toBeVisible();
  await box(page, 'Option 2').fill('Building');
  await page.keyboard.press('Enter');
  // The last option, left empty, goes, and a new question opens.
  await page.keyboard.press('Enter');
  await expect(box(page, 'Question 2')).toBeFocused();
  await page.keyboard.type('What next?');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.getByText('Moved to question 1.')).toBeAttached();
  await page.reload();
  await expect(button(page, 'Edit question 1')).toContainText('What next?');
  await button(page, 'More options for question 1').click();
  await page.getByRole('menuitem', { name: 'Remove Question' }).click();
  await expect(button(page, 'Edit question 2')).toHaveCount(0);
  await page.locator('main').press('ControlOrMeta+z');
  await expect(button(page, 'Edit question 2')).toBeVisible();
  await button(page, 'More options for question 1').click();
  await page.getByRole('menuitem', { name: 'Remove Question' }).click();
  await button(page, 'Save, Keep Off').click();
  await expect(card(page, 'Project Check')).toContainText('Students do not see this while it is off');
  await card(page, 'Project Check').getByRole('button', { name: 'Edit Questions' }).click();
  await button(page, 'Edit question 1').click();
  await expect(box(page, 'Option 2')).toHaveValue('Building');
  await expect(box(page, 'Option 3')).toHaveCount(0);
  await button(page, 'Cancel').click();
  await card(page, 'Project Check').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(card(page, 'Project Check')).toHaveCount(0);
});
