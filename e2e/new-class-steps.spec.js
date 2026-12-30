// New Class's two steps in the new web app, in Demo Mode: Choose Courses, and Name Your Class. Each test names the lines of
// docs/plans/class-settings-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP, tabKey } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { button, course, create, openWizard, setRow, toNameYourClass } from './new-class-steps.js';

test.use({ viewport: { width: 1440, height: 900 } });

const yours = page => page.getByRole('complementary', { name: 'Your Class' });
const courses = page => page.getByRole('main').getByRole('checkbox');
const find = page => page.getByLabel('Find a course');

test('the class picker lists only classes, with no New Class choice', async ({ page }) => {
  await openDemo(page);
  // Every page with a class picker: no choice in any picker opens New Class.
  let pickers = 0;
  for (const path of ['/dashboard', '/assignments', '/observations', '/gradebook', '/reports']) {
    await page.goto(NEW_APP + path);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('select:has(option[value="sci8"])').first()).toBeVisible();
    pickers += await page.locator('select:has(option[value="sci8"])').count();
    await expect(page.locator('select option', { hasText: 'New Class' })).toHaveCount(0);
  }
  expect(pickers).toBeGreaterThan(0);
});

test('Class Settings shows New Class as a button at the top of the class list', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/class-settings');
  const add = page.getByRole('button', { name: /New Class$/ });
  await expect(add).toHaveText('+ New Class');
  const { y, height } = await add.boundingBox();
  expect(y).toBeLessThan(200);
  expect(height).toBe(32);
  await add.click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Choose Courses' })).toHaveAttribute(
    'aria-current',
    'step',
  );
});

test('a keyboard user Tabs to a course and ticks it with Space or Enter (K9)', async ({ page, browserName }) => {
  await openWizard(page);
  await button(page, 'Grade 9').click();
  await button(page, 'Grade 9').focus();
  // Tab on from the grades until a course has the focus.
  const first = courses(page).first();
  for (let press = 0; press < 15; press++) {
    await page.keyboard.press(tabKey(browserName));
    if (await first.evaluate(each => each === document.activeElement)) break;
  }
  await expect(first).toBeFocused();
  await expect(first).not.toBeChecked();
  await page.keyboard.press('Space');
  await expect(first).toBeFocused();
  await expect(first).toBeChecked();
  await expect(button(page, 'Next')).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(first).not.toBeChecked();
});

test('every course of the grade is in one list, with a find box for a long grade and Your Class beside it (K5, K6, K12, K13, K32)', async ({
  page,
}) => {
  await openWizard(page);
  await expect(yours(page)).toContainText('Tick a course and it shows here.');
  await button(page, 'Grade 8').click();
  await expect(find(page)).toHaveCount(0);
  await page.getByRole('checkbox', { name: /^Humanities 8/ }).click();
  await expect(course(page, 'English Language Arts 8')).toBeChecked();
  await expect(course(page, 'Social Studies 8')).toBeChecked();
  await expect(yours(page)).toContainText('Humanities 8');
  await expect(yours(page)).toContainText(
    'English Language Arts 8 and Social Studies 8 each make up half of the overall.',
  );
  await button(page, 'Take Out Social Studies 8').click();
  await expect(course(page, 'Social Studies 8')).not.toBeChecked();
  await expect(yours(page).locator('strong').first()).toHaveText('English Language Arts 8');
  // Grade 12 holds 101 courses: a heading a subject, and a find box.
  await button(page, 'Grade 12').click();
  await expect(page.getByRole('heading', { name: 'Social Studies', exact: true })).toBeVisible();
  await find(page).fill('philo');
  await expect(courses(page)).toHaveCount(1);
  await course(page, 'Philosophy 12').click();
  // Ticking keeps what was typed and what it found.
  await expect(find(page)).toHaveValue('philo');
  await expect(courses(page)).toHaveCount(1);
  await find(page).fill('zzz');
  await expect(page.getByText('No course by that name in this grade.')).toBeVisible();
  // Ticking never moves Next.
  await find(page).fill('');
  const at = await button(page, 'Next').boundingBox();
  await course(page, 'Comparative Cultures 12').click();
  expect(await button(page, 'Next').boundingBox()).toEqual(at);
});

test('a Grade 11 class says what a Letter is, has no terms, and counts by the BC Letter Bands (K17, K18, K21)', async ({
  page,
}) => {
  await openWizard(page);
  await toNameYourClass(page, 11, 'Explorations in Social Studies 11');
  const shows = page.getByRole('group', { name: 'Grades Show As' });
  await expect(shows.getByRole('button', { pressed: true })).toHaveText('Letter');
  await expect(
    page.getByText(
      'A letter grade and % on the BC scale: A, B, C+, C and C–. Under 50% shows IE (Insufficient Evidence) until the course ends, then F.',
    ),
  ).toBeVisible();
  await expect(setRow(page, 'Reporting Terms')).toContainText('None yet. Pick your school or add your own dates.');
  await button(page, 'Change: Reporting Terms').click();
  await expect(page.getByRole('combobox', { name: 'Dates From' })).toHaveValue('');
  await expect(button(page, 'Create New')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('once the class is made');
  await expect(setRow(page, 'Counts As')).toContainText('BC Letter Bands');
});

test('a Grade 9 Proficiency class has no Counts As (K17, K18)', async ({ page }) => {
  await openWizard(page);
  await toNameYourClass(page, 9, 'Science 9');
  const shows = page.getByRole('group', { name: 'Grades Show As' });
  await expect(shows.getByRole('button', { pressed: true })).toHaveText('Proficiency');
  await expect(setRow(page, 'Reporting Terms')).toBeVisible();
  await expect(page.getByText('BC Letter Bands')).toHaveCount(0);
});

test('Change opens a setting in place and keeps what was typed (K8, K18, K32)', async ({ page }) => {
  await openWizard(page);
  await toNameYourClass(page, 9, 'Science 9');
  const name = page.getByLabel('Class Name');
  await name.fill('Science 9 Block C');
  const block = page.getByRole('group', { name: 'Block', exact: true }).getByRole('button', { name: 'C', exact: true });
  await block.click();
  await expect(yours(page)).toContainText('Grade 9 · Block C · Full Year');
  await button(page, 'Change: Competencies').click();
  // The competencies are far taller than the window; Create Class stays in view.
  const tallest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map(e => e.scrollHeight)));
  expect(tallest).toBeGreaterThan(1800);
  await expect(create(page)).toBeInViewport();
  await expect(name).toHaveValue('Science 9 Block C');
  await expect(block).toHaveAttribute('aria-pressed', 'true');
  await courses(page).first().uncheck();
  await expect(setRow(page, 'Competencies')).toContainText(/\d+ of \d+ from the BC curriculum/);
  await button(page, 'Done: Competencies').click();
  await button(page, 'Change: Calculation').click();
  await expect(page.getByRole('combobox', { name: 'Calculation Method' })).toBeVisible();
  await button(page, 'Back').click();
  await expect(yours(page).locator('strong').first()).toHaveText('Science 9 Block C');
  await button(page, 'Cancel').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await expect(button(page, 'Next')).toHaveCount(0);
});

// Fails since the new wizard was built: Back leaves step one scrolled as far down as step two was, its grades out of sight.
// The old one opened it at 0. Take .fail off with the fix.
test.fail('each step opens at its top (K3)', async ({ page }) => {
  await openWizard(page);
  await toNameYourClass(page, 9, 'Science 9');
  await button(page, 'Change: Competencies').click();
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 9999);
  await expect(page.getByLabel('Class Name')).not.toBeInViewport();
  await button(page, 'Back').click();
  await expect(button(page, 'Next')).toBeVisible();
  await expect(button(page, 'Grade 9')).toBeInViewport();
});

test('a screen reader hears each field by its label, and which grade is chosen (K25, K28)', async ({ page }) => {
  await openWizard(page);
  await expect(button(page, 'Grade 9')).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Grade 9').click();
  await expect(button(page, 'Grade 9')).toHaveAttribute('aria-pressed', 'true');
  await course(page, 'Science 9').click();
  await button(page, 'Next').click();
  await expect(page.getByRole('textbox', { name: 'Class Name' })).toBeVisible();
  for (const name of ['Grades Show As', 'This Class Runs', 'Block'])
    await expect(page.getByRole('group', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveCount(0);
  await expect(button(page, 'Change: Calculation')).toHaveAttribute('aria-expanded', 'false');
});

test('a French Immersion course is in its grade and brings its competencies in, in English (K6, K7)', async ({
  page,
}) => {
  await openWizard(page);
  // Grade 9 holds 13 courses with it and stays one plain list.
  await button(page, 'Grade 9').click();
  await expect(find(page)).toHaveCount(0);
  await expect(courses(page)).toHaveCount(13);
  // In a long grade the find box finds its courses by "immersion" and without the accent.
  await button(page, 'Grade 11').click();
  for (const typed of ['Immersion', 'francais langue']) {
    await find(page).fill(typed);
    await expect(courses(page)).toHaveCount(4);
    await expect(page.getByRole('heading', { name: 'Français langue seconde - immersion' })).toBeVisible();
  }
  await expect(course(page, 'Communication orale 11')).toBeVisible();
  await find(page).fill('etudes du cinema');
  await expect(courses(page)).toHaveCount(1);
  await toNameYourClass(page, 9, 'Français langue seconde - immersion 9');
  await expect(yours(page).locator('strong').first()).toHaveText('Français langue seconde - immersion 9');
  await expect(setRow(page, 'Competencies')).toContainText('13');
  await button(page, 'Change: Competencies').click();
  await expect(page.getByRole('main')).toContainText('Exploring and Reflecting');
  await expect(page.getByRole('main')).toContainText('Creating and Communicating');
  await expect(courses(page)).toHaveCount(13);
  await button(page, 'Done: Competencies').click();
  await create(page).click();
  // The class's learning map: 13 competencies, codes ER and CR, I Can statements on each.
  const made = () =>
    page.evaluate(() => {
      const map = window.getLearningMap(window.getActiveCourse());
      const tags = (map.sections || []).flatMap(section => section.tags || []);
      return {
        tags: tags.length,
        codes: [...new Set(tags.map(tag => String(tag.code || tag.id).replace(/\d+$/, '')))].sort().join(','),
        ican: tags.every(tag => (tag.i_can_statements || []).length >= 2),
      };
    });
  await expect.poll(made).toEqual({ tags: 13, codes: 'CR,ER', ican: true });
});

// Fails since the new wizard was built: "french" finds nothing, as the subject's own name is in French. The old one found
// its four courses. Take .fail off with the fix.
test.fail('"french" finds the French Immersion courses of a long grade (K6, K7)', async ({ page }) => {
  await openWizard(page);
  await button(page, 'Grade 11').click();
  await find(page).fill('french');
  await expect(courses(page)).toHaveCount(4);
});
