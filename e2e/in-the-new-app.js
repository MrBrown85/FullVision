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

/** The new app on a computer of its own, at `path`, with everything `page` has saved in Demo Mode. The tests serve the two
    from two addresses, so the browser keeps their storage apart; on the live site it is one. Close its context after. */
export async function sameClassOnAComputer(page, path) {
  const saved = await page.evaluate(() => ({ ...localStorage }));
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: 'block' });
  const computer = await context.newPage();
  await computer.goto(NEW_APP + '/login.html');
  await computer.evaluate(all => {
    localStorage.clear();
    for (const [key, value] of Object.entries(all)) localStorage.setItem(key, value);
  }, saved);
  await computer.goto(NEW_APP + path);
  return computer;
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

/** Opens a piece of work's View as Student. Gives back the preview. */
export async function viewAsStudent(page, title) {
  await fromItsMenu(page, title, 'View as Student');
  return page.locator('#preview-student');
}

/** Opens a piece of work's form. */
export async function editWork(page, title) {
  await fromItsMenu(page, title, 'Edit Assessment');
  await expect(page.getByLabel('Assignment Title')).toHaveValue(title);
}

/** Saves the form that is open, and waits until it has gone. */
export async function saveWork(page) {
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByLabel('Assignment Title')).toHaveCount(0);
}
