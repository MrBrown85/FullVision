// The rebuilt Student page's tabs in a browser: what they save, and what they keep off the screen. Each test names the
// lines of docs/plans/student-parity.md it holds. What they say is held by features/student/tests/.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const panel = page => page.getByRole('tabpanel');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const openTab = (page, tab, id = 'st2') =>
  page.goto(`${NEW_APP}/student?${new URLSearchParams({ id, course: 'sci8', tab })}`);

test.beforeEach(({ page }) => openDemo(page));

test('a level set by hand needs a reason, counts at once, and Undo brings it back once cleared (P1 P5 P6 P11)', async ({
  page,
}) => {
  await openTab(page, 'comps', 'st7');
  const row = panel(page).getByRole('button', { name: /^Sustained Inquiry/ });
  await row.click();
  await button(page, 'Override Proficiency').click();
  await button(page, '4 Extending').click();
  await button(page, 'Save Override').click();
  await expect(page.getByLabel('Reason (required)')).toBeFocused();
  await expect(page.getByText('Reason is required')).toBeVisible();
  await page.keyboard.type('Seen in class');
  await button(page, 'Save Override').click();
  await expect(row).toContainText('Overridden');
  await expect(row).toContainText('4.0 Extending');
  await expect(page.getByText('Overridden to Extending: Seen in class.')).toBeVisible();

  await button(page, 'Edit Override').click();
  await button(page, 'Clear Override').click();
  await expect(row).not.toContainText('Overridden');
  await button(page, 'Undo').click();
  await expect(row).toContainText('4.0 Extending');
  await page.reload();
  await expect(row).toContainText('Overridden');
});

test('a goal is saved with Enter, and Undo brings back one taken off (W4 W6 W7)', async ({ page }) => {
  await openTab(page, 'profile');
  await button(page, 'Add Goal').click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ask one question a class');
  await page.keyboard.press('Enter');
  const goal = panel(page).getByText('Ask one question a class');
  await expect(goal).toBeVisible();
  await button(page, 'Edit Goal: Sustained Inquiry').click();
  await button(page, 'Remove Goal').click();
  await expect(goal).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(goal).toBeVisible();
  await page.reload();
  await expect(goal).toBeVisible();
});

test('a private note is covered on every tab until Show, and again for the next student (N4 T10 U6)', async ({
  page,
}) => {
  await openTab(page, 'evidence');
  await panel(page).getByRole('textbox', { name: 'Observation', exact: false }).first().fill('Tired all week');
  await button(page, 'Concern').click();
  await button(page, 'Add observation').click();
  await expect(page.getByRole('tab', { name: /^Observations/ })).toContainText('7 Notes');
  await expect(panel(page).getByText('Tired all week')).toHaveCount(0);
  await panel(page)
    .getByRole('article')
    .first()
    .getByRole('button', { name: /^Show Note/ })
    .click();
  await expect(panel(page).getByText('Tired all week')).toBeVisible();
  for (const step of [/^Next Student/, /^Previous Student/]) await page.getByRole('button', { name: step }).click();
  await expect(panel(page).getByRole('article').first()).toBeVisible();
  await expect(panel(page).getByText('Tired all week')).toHaveCount(0);
});

test('Edit Student saves the name everywhere, and Undo reopens what Escape put away (Z4 Z5 Z6)', async ({ page }) => {
  await openTab(page, 'overview');
  await button(page, 'Edit Student').click();
  await expect(page.getByLabel('First Name (Required)')).toBeFocused();
  await page.getByLabel('Preferred Name').fill('Nora');
  await page.keyboard.press('Escape');
  await button(page, 'Undo').click();
  await expect(page.getByLabel('Preferred Name')).toHaveValue('Nora');
  await page.getByLabel('First Name (Required)').fill(' ');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Enter a first name.')).toBeVisible();
  await page.getByLabel('First Name (Required)').fill('Noor');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nora Al-Rashid');
  await expect(page.getByRole('complementary').getByRole('link', { name: /Nora Al-Rashid/ })).toBeVisible();
});

test('Full Screen has the Overview alone, and stays through a press (E1 K1)', async ({ page }) => {
  await openTab(page, 'overview');
  await button(page, 'Full Screen').click();
  const isFull = () => page.evaluate(() => document.fullscreenElement?.querySelector('h1, [role=tab]') === null);
  await expect.poll(isFull).toBe(true);
  await button(page, 'Missing').click();
  await expect(panel(page).getByText('Nothing here.')).toBeVisible();
  expect(await isFull()).toBe(true);
  await button(page, 'Full Screen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('View as Student draws the student’s own page, and Escape gives the keyboard back (AA1 AA6 AA7)', async ({
  page,
}) => {
  await openTab(page, 'overview');
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(preview).toContainText('Noor Al-Rashid');
  await expect(preview.getByRole('button', { name: /My Learning/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(button(page, 'View as Student')).toBeFocused();
});

test('View as Student closes when the Student Page goes off, or another class is opened (AA9)', async ({ page }) => {
  await openTab(page, 'overview');
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(button(page, 'View as Student')).toBeVisible();
  const other = { id: 'other', name: 'Math 9', gradingSystem: 'proficiency' };
  await page.evaluate(math => window.saveCourses({ ...window.COURSES, other: math }), other);
  await button(page, 'View as Student').click();
  await page.evaluate(() => window.setStudentPageSwitch('sci8', true));
  await expect(preview).toContainText('Noor Al-Rashid');
  await page.evaluate(() => window.switchActiveCourse('other'));
  await expect(preview).toHaveCount(0);
  await openTab(page, 'overview');
  await button(page, 'View as Student').click();
  await expect(preview).toContainText('Noor Al-Rashid');
  await page.evaluate(() => window.setStudentPageSwitch('sci8', false));
  await expect(preview).toHaveCount(0);
});
