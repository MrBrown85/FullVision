// What belongs to the whole of the new web app and not to a page (docs/plans/settings-parity.md, "The Whole App"). Each
// test names its line there.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, seedAssessments, seedCourse, seedStudents } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const LINE = 'Offline. Changes will be saved when you reconnect.';
const names = page => page.getByRole('separator', { name: 'Names Column Width' });
const newest = page => page.getByRole('button', { name: 'Newest First' });
const firstStudent = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first();

test('view choices come back after signing out, from what the server was sent (J2)', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page);
  await page.goto(NEW_APP + '/gradebook');
  await newest(page).click();
  await names(page).press('ArrowRight');
  const width = await names(page).getAttribute('aria-valuenow');
  await page.getByRole('link', { name: 'Reporting' }).click();
  await expect(firstStudent(page)).toContainText('Alice');
  await page.getByRole('button', { name: /Sort: Last Name/ }).click();
  await page.getByRole('menuitemradio', { name: 'First Name' }).click();

  // The stand-in server keeps what it was sent in this tab, which signing out empties as it empties the device.
  const KEPT = 'e2e-server-dashboard-prefs';
  const held = () => page.evaluate(key => sessionStorage.getItem(key), KEPT);
  await expect.poll(held).toContain('gb-roster-sort');
  const sent = await held();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(NEW_APP + '/login.html');
  expect(await page.evaluate(() => localStorage.getItem('gb-config') ?? '')).not.toContain('gb_newestFirst');
  await page.evaluate(([key, prefs]) => sessionStorage.setItem(key, prefs), [KEPT, sent]);

  await page.goto(NEW_APP + '/gradebook');
  await expect(newest(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(names(page)).toHaveAttribute('aria-valuenow', width);
  await page.getByRole('link', { name: 'Reporting' }).click();
  await expect(page.getByRole('button', { name: /Sort: First Name/ })).toBeVisible();
});

for (const colorScheme of ['light', 'dark'])
  test(`no internet: a line across the top, covering nothing, until it is back, ${colorScheme} (J4)`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openDemo(page);
    await page.setViewportSize({ width: 320, height: 640 });
    const line = page.getByText(LINE);
    for (const go of ['Settings', null]) {
      if (go) {
        await page.getByRole('button', { name: 'Account menu' }).click();
        await page.getByRole('menuitem', { name: go }).click();
      } else await page.goBack();
      const top = async () => (await page.getByRole('main').boundingBox()).y;
      const before = await top();
      await context.setOffline(true);
      await expect(line).toBeVisible();
      const { y, height } = await line.boundingBox();
      expect(y).toBe(0);
      expect(await top()).toBe(before + height);
      expect((await page.getByRole('button', { name: 'Account menu' }).boundingBox()).y).toBeGreaterThan(height);
      expect(await line.evaluate(each => each.scrollWidth <= each.clientWidth)).toBe(true);
      const { violations } = await new AxeBuilder({ page }).include('nav').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(violations).toEqual([]);
      await context.setOffline(false);
      await expect(line).toHaveCount(0);
      expect(await top()).toBe(before);
    }
  });

test('a link opens the same class and student whichever way it spells the class', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() =>
    window.saveCourses({ ...window.COURSES, art: { ...window.COURSES.sci8, id: 'art', name: 'Art 9' } }),
  );
  const picker = page.getByRole('complementary', { name: 'Student roster' }).getByLabel('Select course');
  for (const spelling of ['course', 'class']) {
    // From another class, by this spelling too.
    await page.goto(`${NEW_APP}/dashboard?${spelling}=art`);
    await expect(picker).toHaveValue('art');
    await page.goto(`${NEW_APP}/student?id=st1&${spelling}=sci8`);
    await expect(picker).toHaveValue('sci8');
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Cece Adeyemi');
  }
});
