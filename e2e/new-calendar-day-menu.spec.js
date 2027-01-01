// The menu of a day's number on the rebuilt Assignments page's calendar (features/assignments/web/calendar/DayMenu.tsx),
// in Demo Mode. Its lines are in new-assignments-calendar.spec.js; here, how it closes and what it asks.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { button, create, openWizard, toNameYourClass } from './new-class-steps.js';
import { onAClearDay, openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });
test.beforeEach(onAClearDay);

const openCalendar = async page => {
  await page.goto(NEW_APP + '/assignments');
  await page.getByRole('tab', { name: 'Calendar' }).click();
};
/** The number of a school day on the calendar: only those are buttons. */
const days = page => page.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri), [A-Z][a-z]+ \d+$/ });

test('Escape closes a day’s menu, and so does a press elsewhere; the page works again after', async ({ page }) => {
  await openDemo(page);
  await openCalendar(page);
  const menu = page.getByRole('menu');
  await days(page).nth(6).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await days(page).nth(6).click();
  await expect(menu).toBeVisible();
  await page.mouse.click(720, 20);
  await expect(menu).toHaveCount(0);
  await page.getByRole('tab', { name: 'Bulk Edit' }).click();
  await expect(page.getByRole('tab', { name: 'Bulk Edit' })).toHaveAttribute('aria-selected', 'true');
});

test('No School This Day asks about the teacher’s other class, and marks it there too', async ({ page }) => {
  await openWizard(page);
  await toNameYourClass(page, 9, 'Science 9');
  await create(page).click();
  await expect(page.getByRole('heading', { name: /^Science 9/, level: 1 })).toBeVisible();
  await openCalendar(page);
  const off = await days(page).nth(6).getAttribute('aria-label');
  await days(page).nth(6).click();
  await page.getByRole('menuitem', { name: 'No School This Day' }).click();
  const asks = page.getByRole('dialog', { name: `No School on ${off}` });
  await expect(asks).toContainText('No School for these classes too:');
  await asks.getByRole('checkbox', { name: /Science 8/ }).check();
  await button(asks, 'No School').click();
  await expect(asks).toHaveCount(0);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(button(page, `${off}, No School`)).toBeVisible();
  await page.getByRole('combobox', { name: 'Select course' }).selectOption({ label: 'A · Science 8' });
  await expect(page.getByText('Light Refraction Lab').first()).toBeVisible();
  await expect(button(page, `${off}, No School`)).toBeVisible();
});
