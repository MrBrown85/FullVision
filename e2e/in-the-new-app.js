/* The new web app, for a spec of something else: the phone's marks read on a computer, or the student's page seen as its
   teacher previews it. A spec that imports this one, and not ./new-app.js itself, stays out of the new app's nightly run in
   Safari and Firefox (playwright.config.js), which has no phone to be. */
import { expect } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';

export { NEW_APP };

/** Demo Mode in the new app, once its class is made, on a computer. */
export async function demoOnAComputer(page) {
  await openDemo(page);
}

/** Opens Preview as Student from Class Settings › Student Page, as that student, or as the one first in the list. */
export async function openPreview(page, studentId = null) {
  await page.goto(NEW_APP + '/class-settings?manage=student-page');
  if (studentId) await page.getByRole('combobox', { name: 'Student', exact: true }).selectOption(studentId);
  await page.getByRole('button', { name: 'Open Preview', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /^Previewing as/ });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Picks a line of the menu on a piece of work's card, on Assignments. */
async function fromItsMenu(page, title, line) {
  await page.goto(NEW_APP + '/assignments');
  const card = page.getByRole('article', { name: title, exact: true });
  await card.getByRole('button', { name: title, exact: true }).hover(); // a closed card's buttons show then
  await card.getByRole('button', { name: `More for ${title}` }).click();
  await page.getByRole('menuitem', { name: line, exact: true }).click();
}

/** Opens a piece of work's form. */
export async function editWork(page, title) {
  await fromItsMenu(page, title, 'Edit Assessment');
  await expect(page.getByLabel('Assignment Title')).toHaveValue(title);
}

/** Saves the form that is open, and waits until it has gone and leaving would lose nothing: each file is kept by then. */
export async function saveWork(page) {
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByLabel('Assignment Title')).toHaveCount(0);
  const mayLeave = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  await expect.poll(() => page.evaluate(mayLeave)).toBe(true);
  await page.waitForTimeout(300); // the last one's own write
}
