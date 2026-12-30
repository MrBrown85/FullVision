/**
 * Demo Mode starts a sample class with the student features on, however it
 * is entered: the front page's Try Demo Mode link or the sign-in address.
 * The class is read in the new web app, on Class Settings' Student Page tab.
 */
import { test, expect } from '@playwright/test';
import { demoOnAComputer, NEW_APP } from './in-the-new-app.js';

test.use({ viewport: { width: 1440, height: 900 } });

const TAB = NEW_APP + '/class-settings?manage=student-page';
const classMade = page =>
  page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
const isOn = (page, name) => expect(page.getByRole('switch', { name, exact: true })).toBeChecked({ timeout: 15000 });

test('Try Demo Mode on the front page shows the Student Page tab with Send Work on', async ({ page }) => {
  await page.goto('/index.html');
  const link = page.getByRole('link', { name: 'Try Demo Mode' }).first();
  await expect(link).toHaveAttribute('href', '/login.html?demo=1&student=1');
  // On the live site the front page and the app are one address; here they are two.
  await page.goto(NEW_APP + (await link.getAttribute('href')));
  await classMade(page);
  await page.goto(TAB);
  await isOn(page, 'Send Work');
  await isOn(page, 'Student Page');
  await isOn(page, 'Reflect on Feedback');
  await isOn(page, 'Show Overall Grade');
  // After a reload inside the session the tab is still offered.
  await page.reload();
  await isOn(page, 'Send Work');
});

test('Demo Mode from the sign-in address alone has the student features on too', async ({ page }) => {
  await demoOnAComputer(page);
  await page.goto(TAB);
  await isOn(page, 'Student Page');
  await isOn(page, 'Send Work');
});

test('Reset Demo Data gives the sample class its student features back', async ({ page }) => {
  await demoOnAComputer(page);
  await page.evaluate(async () => {
    setStudentPageSwitch(getActiveCourse(), false);
    await window.resetDemoData();
  });
  await page.goto(TAB);
  await isOn(page, 'Student Page');
});
