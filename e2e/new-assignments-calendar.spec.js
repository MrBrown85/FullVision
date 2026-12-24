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

const LAB = 'Light Refraction Lab';
const fields = page => page.getByRole('group', { name: 'Selected Assessment' });
const late = page => fields(page).getByRole('button', { name: /^Late Work: / });
const stored = async page => {
  const [work, sent] = await page.evaluate(() =>
    ['assessments', 'student-work'].map(part => JSON.parse(localStorage.getItem(`gb-${part}-sci8`))),
  );
  const { id, dueDate, date } = work.find(({ title }) => title === 'Light Refraction Lab');
  const { after_due: after, accept_until: until } = sent.assessments.find(each => each.id === id);
  return { date, due: dueDate ?? '', after, until: until ?? '' };
};
const plus = (day, by) => new Date(Date.parse(day) + by * 864e5).toISOString().slice(0, 10);

test('Late Work’s choice is ticked, and Until a Day… saves nothing until a day after Due is given (Y7 Y8)', async ({
  page,
}) => {
  await openView(page, 'Calendar');
  await bar(page).click();
  const first = await stored(page);
  const choose = async name => {
    await late(page).click();
    await page.getByRole('menuitemradio', { name }).click();
  };
  await late(page).click();
  await expect(page.getByRole('menuitemradio', { checked: true })).toHaveText('Yes, Marked Late');
  await page.keyboard.press('Escape');
  await choose('Until a Day…');
  const last = fields(page).getByLabel('Last Day');
  await expect(last).toBeFocused();
  expect(await stored(page)).toEqual(first);
  await last.fill(plus(first.due, -3));
  await last.press('Enter');
  expect(await stored(page)).toEqual(first);
  await last.fill(plus(first.due, 3));
  await last.press('Enter');
  await expect.poll(() => stored(page)).toEqual({ ...first, after: 'until', until: plus(first.due, 3) });
  await last.fill(first.due);
  await last.press('Enter');
  await expect.poll(() => stored(page)).toMatchObject({ after: 'stop', until: '' });
  await expect(last).toHaveCount(0);
});

test('a bar’s menu is headed by its colour, title and dates; it gives an Until day, moves a week, and reopens (Z1 Z3 Z5 Z6 Z7)', async ({
  page,
}) => {
  await openView(page, 'Calendar');
  const first = await stored(page);
  const menu = page.getByRole('menu', { name: `Actions for ${LAB}` });
  const open = () => bar(page).click({ button: 'right' });
  await open();
  await expect(page.getByText(new RegExp(`^${LAB}: .* to .*, late work marked late$`)).locator('span')).toHaveCSS(
    'background-color',
    /^rgb\((?!0, 0, 0)/,
  );
  await expect(menu.getByRole('menuitem').first()).toHaveText('Open');
  await menu.getByRole('menuitem', { name: /^Late Work/ }).press('ArrowRight');
  await page.getByRole('menuitem', { name: 'Until a Day…' }).click();
  await expect(fields(page).getByLabel('Last Day')).toBeFocused();
  await page.keyboard.press('Escape');
  await open();
  const week = menu.getByRole('menuitem', { name: /^1 Week Earlier/ });
  const words = new Date(plus(first.due, -7)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  await expect(week).toContainText(words);
  await week.click();
  const ask = page.getByRole('alertdialog');
  if (await ask.isVisible()) await ask.getByRole('button', { name: 'Move It' }).click();
  await expect.poll(() => stored(page)).toMatchObject({ date: plus(first.date, -7), due: plus(first.due, -7) });
  await late(page).click();
  await page.getByRole('menuitemradio', { name: 'No', exact: true }).click();
  await open();
  await expect(menu.getByRole('menuitem').first()).toHaveText('Reopen, Marked Late');
  await menu.getByRole('menuitem').first().click();
  await expect.poll(() => stored(page)).toMatchObject({ after: 'keep' });
  await open();
  await menu.getByRole('menuitem', { name: 'Remove Due Date' }).click();
  await expect.poll(() => stored(page)).toMatchObject({ due: '', after: 'keep' });
});

test('a bar the fields would cover comes out from under them (Y3)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 420 });
  await openView(page, 'Calendar');
  await page.getByRole('main').evaluate(main => {
    const scrolls = [main, ...main.querySelectorAll('*')].find(
      each => each.scrollHeight > each.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(each).overflowY),
    );
    const top = scrolls.getBoundingClientRect().top;
    const under = [...document.querySelectorAll('[data-bar]')].at(-1);
    scrolls.scrollBy(0, under.getBoundingClientRect().top - top - 2);
    under.click();
  });
  const picked = page.locator('[data-bar][aria-pressed="true"]').first();
  await expect(fields(page)).toBeVisible();
  const gap = async () =>
    (await picked.boundingBox()).y - (await fields(page).boundingBox()).y - (await fields(page).boundingBox()).height;
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
});
