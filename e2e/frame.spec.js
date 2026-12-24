// The new web app's frame (app/, docs/data-api.md): the top bar and the student list, in Demo Mode, on its own server
// (playwright.config.js). Every student's grade here is the door's.
import { expect, test } from '@playwright/test';
import { OTHER_PAGES, PAGES, WITHOUT_LIST } from '../app/pages.ts';
import { NEW_APP } from './new-app.js';

const rows = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');

test.beforeEach(async ({ page }) => {
  const failures = [];
  // Firefox reports this one though Supabase's code catches it: another tab, or this one, is checking the sign-in.
  page.on('pageerror', e => /LockManager lock .* immediately failed/.test(e.message) || failures.push(e.message));
  page.failures = failures;
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(rows(page)).toHaveCount(27);
});

test.afterEach(({ page }) => expect(page.failures).toEqual([]));

test('opens Demo Mode with its class, and finds a student', async ({ page }) => {
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
  await expect(rows(page).first()).toContainText('Cece Adeyemi');
  // The Dashboard's Students has a search of its own.
  await page.getByRole('complementary', { name: 'Student roster' }).getByLabel('Search students').fill('kaur');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('EXT');
});

test('keeps the order, what shows and a closed list through a reload', async ({ page }) => {
  await page.getByRole('button', { name: /Sort: Last Name/ }).click();
  await page.getByRole('menuitemradio', { name: 'First Name' }).click();
  await expect(rows(page).first()).toContainText('Aiden');
  await page.getByRole('button', { name: 'Grades beside each name: Proficiency' }).click();
  await page.getByRole('menuitemradio', { name: 'None' }).click();
  await expect(rows(page).first()).not.toContainText(/EXT|PRF|DEV|EMG/);
  await page.reload();
  await expect(rows(page).first()).toContainText('Aiden');
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await expect(rows(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Gradebook', exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('moves between pages, and Reset Demo Data puts the class back', async ({ page }) => {
  await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
  await expect(page).toHaveURL(/\/gradebook/);
  await expect(page.getByRole('heading', { name: 'Gradebook' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Demo Mode' }).click();
  await page.getByRole('button', { name: 'Reset Demo Data' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(rows(page)).toHaveCount(27);
});

test('every page has its own address, and the student list where it belongs', async ({ page }) => {
  for (const { path } of [...PAGES, ...OTHER_PAGES]) {
    await page.goto(NEW_APP + path);
    await expect(page.getByRole('main').or(page.locator('h1, section')).first()).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(path); // an address with no page goes to the Dashboard
  }
  for (const { path } of PAGES) {
    await page.goto(NEW_APP + path);
    await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toHaveCount(
      WITHOUT_LIST.includes(path) ? 0 : 1,
    );
  }
});

test('Reset Demo Data removes every class and undoes what was done, and nothing is sent (H8 H9)', async ({ page }) => {
  const asked = [];
  page.on('request', request => request.url().includes('supabase.co') && asked.push(request.url()));
  await page.evaluate(() => {
    const course = { gradingSystem: 'proficiency', gradeLevel: '8', levelOrder: 'asc' };
    const sci8 = { ...course, id: 'sci8', name: 'Science 8', block: 'A' };
    localStorage.setItem('gb-courses', JSON.stringify({ sci8, sci9: { ...sci8, id: 'sci9', name: 'Science 9' } }));
  });
  await page.goto(NEW_APP + '/gradebook');
  const classes = page.getByRole('combobox', { name: 'Select course' }).getByRole('option');
  await expect(classes).toHaveText([/Science 8/, /Science 9/]);
  await page.setViewportSize({ width: 3200, height: 800 }); // wide enough to draw every column
  const score = page.getByRole('gridcell', { name: /^Cece Adeyemi, Data Reading Quiz/ });
  await expect(score).toHaveText(/\d/);
  const was = await score.innerText();
  await score.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Clear Score' }).click();
  await expect(score).not.toHaveText(/\d/);

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Reset Demo Data' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(classes).toHaveText([/Science 8/]);
  await expect(score).toHaveText(was);
  expect(asked).toEqual([]);
});

test('opens the list over the page in a narrow window, and closes it again', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(rows(page)).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'Toggle Sidebar' });
  await toggle.click();
  await expect(rows(page)).toHaveCount(27);
  await page.keyboard.press('Escape');
  await expect(rows(page)).toHaveCount(0);
  await toggle.click();
  await page.mouse.click(700, 500);
  await expect(rows(page)).toHaveCount(0);
  await toggle.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  // It stands beside the page now, so it doesn't open by itself when the window is narrow again.
  await expect.poll(async () => (await page.locator('main').boundingBox()).x).toBeGreaterThan(200);
  // The layout changes first; the app hears of the new width as the next frame is drawn.
  await page.evaluate(() => new Promise(drawn => requestAnimationFrame(() => requestAnimationFrame(drawn))));
  await expect(rows(page)).toHaveCount(27);
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(rows(page)).toHaveCount(0);
});
