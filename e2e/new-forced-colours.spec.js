// The rebuilt app with Windows' High Contrast on, which takes away every fill and shadow: what is chosen, and what is a
// button or a card, still shows. In Demo Mode.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const styleOf = (part, name) => part.evaluate((element, asked) => getComputedStyle(element)[asked], name);
const lineOf = part => styleOf(part, 'textDecorationLine');

/** Only the chosen one of these has a line under it. */
async function onlyChosen(parts, chosen) {
  await expect(parts.first()).toBeVisible();
  for (const part of await parts.all())
    expect(await lineOf(part), await part.innerText()).toBe((await part.innerText()) === chosen ? 'underline' : 'none');
}

test.describe('with forced colours', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ forcedColors: 'active' }));

  test('the chosen tab has a line, in the top bar, on a switch, in Class Settings and at sign-in', async ({ page }) => {
    await page.goto(NEW_APP + '/login.html');
    await onlyChosen(page.getByRole('tab'), 'Sign In');
    await openDemo(page);
    await page.goto(NEW_APP + '/gradebook');
    await onlyChosen(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link'), 'Gradebook');
    await onlyChosen(page.getByRole('tab'), 'Scores');
    await page.goto(NEW_APP + '/class-settings');
    await page.getByRole('tab').nth(1).click();
    await onlyChosen(page.getByRole('tab'), await page.getByRole('tab').nth(1).innerText());
    expect(await styleOf(page.getByRole('tab').first(), 'borderBottomWidth')).toBe('0px');
    expect(await lineOf(page.locator('span[aria-current="page"]')), 'the path').toBe('none');
    expect(
      await lineOf(page.locator('button[aria-current]').getByText('Science 8', { exact: true })),
      'the chosen class',
    ).toBe('underline');
  });

  test('a switch that can be let go has a line under its choice', async ({ page }) => {
    await openDemo(page);
    await page.goto(NEW_APP + '/gradebook');
    const pressed = page.locator('[aria-pressed="true"]:has([data-name="All"])');
    await expect(pressed).toBeVisible();
    expect(await lineOf(pressed)).toBe('underline');
    expect(await lineOf(page.locator('[aria-pressed="false"]:has([data-name="To Grade"])'))).toBe('none');
  });

  test('a main button and a card have an edge', async ({ page }) => {
    await page.goto(NEW_APP + '/login.html');
    const signIn = page.locator('form').getByRole('button', { name: 'Sign In', exact: true });
    await expect(signIn).toBeVisible();
    expect(await styleOf(signIn, 'borderTopWidth')).toBe('1px');
    await openDemo(page);
    await page.goto(NEW_APP + '/gradebook');
    const button = page.getByText('New Assessment');
    await expect(button).toBeVisible();
    expect(await styleOf(button, 'borderTopWidth')).toBe('1px');
    await page.goto(NEW_APP + '/observations');
    const card = page.locator('main').getByRole('article').first();
    await expect(card).toBeVisible();
    expect(await styleOf(card, 'borderTopWidth')).toBe('1px');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Reset Demo Data' }).click();
    const box = page.locator('[role=dialog], [role=alertdialog]').locator('..');
    expect(await styleOf(box, 'borderTopWidth'), 'the question box').toBe('1px');
    for (const answer of ['Reset', 'Cancel'])
      expect(await styleOf(page.getByRole('button', { name: answer, exact: true }), 'borderTopWidth')).toBe('1px');
  });
});

test('with none forced, there is no line and no edge', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await onlyChosen(page.getByRole('tab'), null);
  expect(await styleOf(page.getByText('New Assessment'), 'borderTopWidth')).toBe('0px');
  await page.goto(NEW_APP + '/observations');
  const card = page.locator('main').getByRole('article').first();
  await expect(card).toBeVisible();
  expect(await styleOf(card, 'borderTopWidth')).toBe('0px');
  expect(await styleOf(card, 'boxShadow')).not.toBe('none');
});
