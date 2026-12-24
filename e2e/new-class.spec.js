// New Class in the new web app. Each test names the lines of docs/plans/class-settings-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const yours = page => page.getByRole('complementary', { name: 'Your Class' });
const button = (page, name) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings`);
  await button(page, '+ New Class').click();
});

test('with no classes in Demo Mode, Demo Mode isn’t offered again (K1)', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('gb-courses', '{}');
    localStorage.setItem('gb-data-wiped', '1'); // or Demo Mode puts its class back
  });
  await page.goto(`${NEW_APP}/class-settings`);
  await expect(page.getByRole('heading', { name: 'No Classes Yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create a Class' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Getting Started Guide' })).toBeVisible();
  await expect(button(page, 'Open Demo Mode')).toHaveCount(0);
});

test('the path names New Class, under Class Settings (A5)', async ({ page }) => {
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText('Dashboard›Class SettingsNew Class');
});

test('Next, and the class as it will be, stay where they are as courses are ticked (K32)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await button(page, 'Grade 11').click();
  const courses = page.getByRole('main').getByRole('checkbox');
  await expect(courses.nth(20)).toBeAttached();
  const at = () => button(page, 'Next').boundingBox();
  const before = await at();
  for (const place of [0, 1, 12, 20]) {
    await courses.nth(place).check();
    expect(await at()).toEqual(before);
  }
  for (const each of [button(page, 'Next'), button(page, 'Cancel'), yours(page).getByRole('heading').first()])
    await expect(each).toBeInViewport({ ratio: 1 });
});

test('two courses make one class, kept through a reload, and it opens on Students (K3-K5, K12-K19, K23, K26)', async ({
  page,
}) => {
  await button(page, 'Grade 8').click();
  await page.getByRole('checkbox', { name: /^Humanities 8/ }).check();
  await expect(page.getByRole('checkbox', { name: /^Social Studies 8/ })).toBeChecked();
  await expect(yours(page)).toContainText('each make up half of the overall.');
  await page.reload();
  await expect(yours(page)).toContainText('Humanities 8');
  await button(page, 'Next').click();
  const name = page.getByLabel('Class Name');
  await expect(name).toHaveValue('Humanities 8');
  await name.fill('');
  await expect(button(page, 'Create Class')).toBeDisabled();
  await name.fill('Humanities 8');
  await button(page, 'Change: Competencies').click();
  const [first] = await page.getByRole('main').getByRole('checkbox').all();
  await first.uncheck();
  await expect(yours(page)).toContainText(/\d+ of \d+ Competencies/);
  await page.getByRole('group', { name: 'Block', exact: true }).getByRole('button', { name: 'C' }).click();
  await button(page, 'Create Class').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Humanities 8' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Students' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Grading' }).click();
  await expect(page.getByRole('radio', { name: /^Proficiency/ })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Each Course Counts Equally' })).toBeChecked();
  await button(page, '+ New Class').click();
  await expect(yours(page)).toContainText('Tick a course and it shows here.');
});

test('a class of the teacher’s own takes a typed grade and terms, and Cancel asks (K10, K17, K21, K29)', async ({
  page,
}) => {
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await page.getByLabel('Class Name').fill('Chess');
  await page.getByLabel('Grade Level').fill('11');
  await expect(button(page, 'Letter')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Change: Reporting Terms').click();
  await button(page, 'Create New').click();
  await expect(page.getByLabel('Term name')).toHaveCount(4);
  await button(page, 'Cancel').last().click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep Editing' }).click();
  await button(page, 'Create Class').click();
  await page.getByRole('tab', { name: 'Reporting Terms' }).click();
  await expect(button(page, 'Edit Dates')).toBeVisible();
  await page.getByRole('tab', { name: 'Grading' }).click();
  await expect(page.getByRole('img', { name: '3 counts as 80%' })).toBeVisible();
});
