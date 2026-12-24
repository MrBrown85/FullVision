// The calendar and Bulk Edit on the rebuilt Assignments page (features/assignments/), in Demo Mode. It names the lines of
// docs/plans/assignments-parity.md it covers. The rules of a move are features/assignments/tests/calendar*.test.ts.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';

test.use({ viewport: { width: 1440, height: 1000 } });

async function openView(page, view) {
  await openDemo(page);
  await page.goto(NEW_APP + '/assignments');
  await page.getByRole('tab', { name: view }).click();
}
const bar = page => page.getByRole('button', { name: /^Light Refraction Lab, / }).first();
const box = async (page, element) => {
  await element.scrollIntoViewIfNeeded();
  return element.boundingBox();
};

test('a bar moves by a drag, by a handle’s arrows and by its fields, and Undo steps back through them (Y9 Y11 Y12 Y21)', async ({
  page,
}) => {
  await openView(page, 'Calendar');
  await bar(page).click();
  const assigned = page.locator('input[aria-label="Assigned"]');
  const first = await assigned.inputValue();
  const at = await box(page, bar(page));
  const day = await page.locator('[data-day]').nth(3).boundingBox();
  const dragBack = async () => {
    await page.mouse.move(at.x + 20, at.y + 10);
    await page.mouse.down();
    await page.mouse.move(at.x + 20 - day.width, at.y + 12, { steps: 5 });
  };
  await dragBack();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(assigned).toHaveValue(first);
  await dragBack();
  await page.mouse.up();
  await expect(assigned).not.toHaveValue(first);
  const due = page.getByRole('button', { name: /^Due / });
  const was = await due.getAttribute('aria-label');
  await due.focus();
  await page.keyboard.press('ArrowRight');
  await expect(due).not.toHaveAccessibleName(was);
  await expect(due).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(due).toHaveAccessibleName(was);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(assigned).toHaveValue(first);
});

test('a day’s menu shades it for No School, and opens the form with that day (Z15 AA2)', async ({ page }) => {
  await openView(page, 'Calendar');
  // Only a school day's number is a button.
  const days = page.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri), [A-Z][a-z]+ \d+$/ });
  const off = await days.nth(6).getAttribute('aria-label');
  await days.nth(6).click();
  await page.getByRole('menuitem', { name: 'No School This Day' }).click();
  await expect(page.getByRole('button', { name: `${off}, No School` })).toBeVisible();
  await days.nth(8).click();
  await page.getByRole('menuitem', { name: 'New Assessment on This Day' }).click();
  await expect(page).toHaveURL(/assigned=(\d{4}-\d{2}-\d{2})&due=\1/);
});

test('Bulk Edit sorts without changing the class’s order until it is kept, and saves a title as it is left (I5 I14)', async ({
  page,
}) => {
  await openView(page, 'Bulk Edit');
  const titles = page.getByRole('textbox', { name: 'Title' });
  const first = await titles.first().inputValue();
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(page.getByText('Sorted by Title. The class’s order is unchanged.')).toBeVisible();
  const sorted = await titles.first().inputValue();
  expect(sorted).not.toBe(first);
  await page.getByRole('button', { name: 'Back to My Order' }).click();
  await expect(titles.first()).toHaveValue(first);
  await titles.first().fill('Renamed Here');
  await titles.first().press('Enter');
  await page.getByRole('tab', { name: 'Assess' }).click();
  await expect(page.getByText('Renamed Here')).toBeVisible();
});
