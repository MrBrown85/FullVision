// What Class Settings deletes, in the new web app: each asks first, and what is left is still there. What each takes from
// the data is held by tests/class-settings-deletes.test.js. Each test names the lines of docs/plans/class-settings-parity.md.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const question = page => page.getByRole('alertdialog');
const classes = page => page.getByRole('complementary', { name: 'Classes' });

test('an archived class goes after its question, and the open class is untouched (P15, P16, P18, B6)', async ({
  page,
}) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings`);
  const science = () => page.evaluate(() => JSON.stringify([window.getStudents('sci8'), window.getScores('sci8')]));
  const before = await science();
  await button(page, '+ New Class').click();
  await expect(classes(page).getByText('Setting up…')).toBeVisible();
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await page.getByLabel('Class Name').fill('Chess');
  await button(page, 'Create Class').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chess' })).toBeVisible();
  await expect(classes(page).getByText('Setting up…')).toHaveCount(0);
  const act = async name => {
    await button(page, 'Class Actions').click();
    await page.getByRole('menuitem', { name }).click();
  };
  await act('Archive Class');
  await act('Delete Class');
  await expect(question(page)).toContainText(
    'Permanently delete Chess with all its students, assessments, and scores?',
  );
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(classes(page).getByText('Chess')).toBeVisible();
  await act('Delete Class');
  await question(page).getByRole('button', { name: 'Delete Class' }).click();
  await expect(classes(page).getByText('Chess')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Science 8' })).toBeVisible();
  expect(await science()).toBe(before);
});

test('a withdrawn student goes for good after a copy is offered, and no one else does (E7-E10)', async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=students`);
  await button(page, 'More for Priya Kaur').click();
  await page.getByRole('menuitem', { name: 'Withdraw' }).click();
  await question(page).getByRole('button', { name: 'Withdraw' }).click();
  await button(page, 'Delete Permanently…').click();
  const box = page.getByRole('dialog', { name: 'Delete Priya Kaur Permanently?' });
  // The sample class takes work, and Priya sent photos.
  await expect(box).toContainText('photos of their work in this class are deleted. This cannot be undone.');
  const saving = page.waitForEvent('download');
  await box.getByRole('button', { name: 'Download Records' }).click();
  expect((await saving).suggestedFilename()).toMatch(/_records\.csv$/);
  await box.getByRole('button', { name: 'Delete Permanently' }).click();
  await expect(page.getByRole('heading', { name: /^Withdrawn/ })).toHaveCount(0);
  expect(await page.evaluate(() => window.getStudents('sci8').length)).toBe(26);
});

test('a subject goes with its competencies, whose scores stay, and Re-link names the class (Y17, A5)', async ({
  page,
}) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=competencies`);
  const scores = () => page.evaluate(() => JSON.stringify(window.getScores('sci8')));
  const before = await scores();
  await button(page, 'Delete Subject: Science 8').click();
  await expect(question(page)).toContainText('This deletes Science 8 and its 27 competencies.');
  await expect(question(page)).toContainText('grades would change');
  await question(page).getByRole('button', { name: 'Delete Subject' }).click();
  // The folders stay, empty, as they do today.
  const competencies = page.getByRole('button', { name: /^Move competency/ });
  await expect(competencies).toHaveCount(0);
  await expect(button(page, 'Delete Subject: Science 8')).toHaveCount(0);
  expect(await scores()).toBe(before);
  await button(page, 'Re-link Curriculum').click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Class Settings');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Science 8');
  await button(page, 'Next').click();
  await button(page, 'Apply Changes').click();
  await question(page).getByRole('button', { name: 'Apply Changes' }).click();
  await expect(button(page, 'Delete Subject: Science 8')).toBeVisible();
  await expect(competencies).toHaveCount(27);
  expect(await scores()).toBe(before);
});

test('Back goes from New Class’s second step to its first, with what was ticked (A2, K8)', async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=new`);
  await button(page, 'Grade 8').click();
  await page.getByRole('checkbox', { name: /^Social Studies 8/ }).check();
  await button(page, 'Next').click();
  await expect(page.getByLabel('Class Name')).toHaveValue('Social Studies 8');
  await page.reload();
  await expect(page.getByLabel('Class Name')).toHaveValue('Social Studies 8');
  await page.goBack();
  await expect(page.getByRole('checkbox', { name: /^Social Studies 8/ })).toBeChecked();
  await page.goForward();
  await expect(page.getByLabel('Class Name')).toHaveValue('Social Studies 8');
});
