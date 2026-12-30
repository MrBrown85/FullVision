/* New Class's two steps in the new web app, in Demo Mode, for new-class-steps.spec.js and new-class-terms.spec.js. */
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

export const button = (page, name) => page.getByRole('button', { name, exact: true });
/** A course's checkbox, by the start of its name. */
export const course = (page, name) => page.getByRole('checkbox', { name: new RegExp('^' + name + '(?![\\w])') });
export const create = page => button(page, 'Create Class');

export async function openWizard(page) {
  await openDemo(page);
  await page.goto(NEW_APP + '/class-settings');
  await button(page, '+ New Class').click();
  await expect(button(page, 'Grade 9')).toBeVisible();
}

/** Opens step two, on one course of that grade. */
export async function toNameYourClass(page, grade, name) {
  await button(page, 'Grade ' + grade).click();
  await course(page, name).click();
  await button(page, 'Next').click();
  await expect(page.getByLabel('Class Name')).toBeVisible();
}

/** One line of Already Set for You: its name, what it is set to, and what Change opens. */
export const setRow = (page, name) =>
  page
    .locator('div')
    .filter({ has: page.getByText(name, { exact: true }), hasNot: page.getByRole('heading') })
    .last();
