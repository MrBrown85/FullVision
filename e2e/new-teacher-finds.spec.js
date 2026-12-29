// Faults found by clicking through the new app as teachers do, in Demo Mode (Dec 25, 2026). Each test is the job that broke.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });

/** A new class, left on its empty Students tab. */
async function makeClass(page) {
  await openDemo(page);
  await page.goto(NEW_APP + '/class-settings');
  await button(page, '+ New Class').click();
  await button(page, 'Grade 8').click();
  await page.getByRole('checkbox', { name: /^English Language Arts 8/ }).check();
  await button(page, 'Next').click();
  await button(page, 'Create Class').click();
  await expect(page.getByRole('heading', { name: 'Add Your Students' })).toBeVisible();
}

test('Add Student stays open for the next student as the first one ends the empty class', async ({ page }) => {
  await makeClass(page);
  await button(page, 'Add Student').click();
  const form = page.getByRole('form', { name: 'Add Student' });
  for (const [first, last] of [
    ['Amrit', 'Sandhu'],
    ['Ben', 'Okafor'],
  ]) {
    await form.getByLabel('First name', { exact: true }).fill(first);
    await form.getByLabel('Last name').fill(last);
    await form.getByLabel('Last name').press('Enter');
    await expect(form.getByRole('status')).toContainText(`Added ${first} ${last}.`);
    await expect(form.getByLabel('First name', { exact: true })).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
  await expect(button(page, 'Add Student')).toBeFocused();
});

test('Undo This Import says so when it empties the class again', async ({ page }) => {
  await makeClass(page);
  const buffer = Buffer.from('Legal Surname,Legal First Name\nMarsh,Kit\nLee,Rowan\n');
  const file = page.getByRole('tabpanel').locator('input[type=file]');
  await file.setInputFiles({ name: 'class-list.csv', mimeType: 'text/csv', buffer });
  await button(page, 'Add 2 Students').click();
  await button(page, 'Undo This Import').click();
  await expect(page.getByRole('heading', { name: /Import Undone/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /2 Students Added/ })).toHaveCount(0);
});

test('a double click on Approve and Next approves only the comment on screen', async ({ page }) => {
  await openDemo(page);
  await link(page, 'Reporting').click();
  await expect(page.getByText('0 of 27 Ready')).toBeVisible();
  await button(page, 'Approve and Next ›').dblclick();
  await expect(page.getByRole('heading', { name: 'Cece Adeyemi', level: 1 })).toHaveCount(0); // it went on
  await expect(page.getByText(/^\d+ of 27 Ready$/)).toHaveText('1 of 27 Ready');
});

test('Mark Blank Cells Missing passes over a student left out of the work', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/assignments/new');
  await page.getByRole('textbox', { name: 'Assignment Title' }).fill('Ramp Check');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Quizzes & Checks');
  await button(page, 'All 27 Students').click();
  await button(page, 'Cece Adeyemi').click();
  await button(page, 'Done').click();
  await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'Points' }).click();
  await page.getByRole('textbox', { name: 'Max Points' }).fill('10');
  await button(page, 'Create Assessment').click();
  await expect(page).not.toHaveURL(/assignments\/new/);
  await link(page, 'Gradebook').click();
  const title = page.getByRole('grid', { name: 'Scores' }).getByRole('button', { name: /^Ramp Check/ });
  await title.click({ force: true }); // slanted
  await page.getByRole('menuitem', { name: 'Mark Blank Cells Missing' }).click();
  const cell = who => page.getByRole('gridcell', { name: new RegExp(`^${who}, Ramp Check: `) });
  await expect(cell('Noor Al-Rashid')).toHaveAccessibleName(/Missing/);
  await expect(cell('Cece Adeyemi')).not.toHaveAccessibleName(/Missing/);
  await cell('Cece Adeyemi').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Mark Missing' })).toBeDisabled();
});

test('Demo Mode has the sample quiz’s picture', async ({ request }) => {
  const picture = await request.get(NEW_APP + '/assets/sample-quiz/bean-trial.svg');
  expect(picture.headers()['content-type']).toContain('image/svg');
});
