// What every page of the rebuilt app gets from its frame: the way past the bar and the list, the sync dot's words, and
// the message with Undo, which waits for whoever is on it. In Demo Mode.
import { expect, test } from '@playwright/test';
import { NEW_APP, tabKey } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { chooseCell } from './new-grader.js';

const main = page => page.locator('main');
const tabs = page => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link');
const lit = page => page.getByRole('navigation', { name: 'Main navigation' }).locator('[aria-current]');
/** Fonts on a teacher's own computer are wider than a Mac's (docs/testing.md). */
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const message = page => page.getByRole('alert');
const undo = page => message(page).getByRole('button', { name: 'Undo' });
const score = page => page.getByRole('gridcell', { name: /^Cece Adeyemi, Data Reading Quiz/ });

for (const path of ['/dashboard', '/gradebook'])
  test(`Skip to main content is the first stop on ${path}, and goes past the bar and the list`, async ({
    page,
    browserName,
  }) => {
    await openDemo(page);
    await page.goto(NEW_APP + path);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    await expect(main(page).getByRole('heading').first()).toBeAttached();
    const at = () => page.evaluate(() => [location.href, history.length]);
    const was = await at();
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).not.toBeInViewport();
    await page.keyboard.press(tabKey(browserName));
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Enter');
    await expect(main(page)).toBeFocused();
    await expect(skip).not.toBeInViewport();
    expect(await at()).toEqual(was);
    await page.keyboard.press(tabKey(browserName));
    await expect(main(page)).not.toHaveAttribute('tabindex');
  });

test('the sync dot’s words are its button’s name, read once, and it is 24 px to click', async ({ page }) => {
  await openDemo(page);
  const dot = page.getByRole('button', { name: 'All changes saved' });
  await expect(dot).toHaveAccessibleDescription('');
  await dot.hover({ force: true });
  await expect(dot.locator('[title]:hover')).toHaveAttribute('title', 'All changes saved');
  const { width, height } = await dot.boundingBox();
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(24);
});

for (const [address, tab] of [
  ['/dashboard', 'Dashboard'],
  ['/class-settings', 'Dashboard'],
  ['/observations', 'Observations'],
  ['/gradebook', 'Gradebook'],
  ['/reports', 'Reporting'],
  ['/settings', null],
])
  test(`${tab ?? 'no tab'} is lit on ${address}`, async ({ page }) => {
    await openDemo(page);
    await page.goto(NEW_APP + address);
    await expect(tabs(page)).toHaveCount(6);
    await expect(lit(page)).toHaveText(tab ? [tab] : []);
  });

for (const font of ['its own font', 'a wider one'])
  test(`all six tabs fit at 800 beside the student list’s button, in ${font}`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 });
    await page.goto(NEW_APP + '/login.html?demo=1');
    await expect(lit(page)).toHaveText('Dashboard');
    if (font === 'a wider one') await page.addStyleTag({ content: WIDE });
    await expect(page.getByRole('button', { name: 'Toggle Sidebar' })).toBeVisible();
    for (const tab of await tabs(page).all()) await expect(tab).toBeInViewport({ ratio: 1 });
  });

test('at 400 the lit tab is scrolled fully into view', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(lit(page)).toHaveText('Dashboard');
  for (const [path, tab] of [
    ['/dashboard', 'Dashboard'],
    ['/reports', 'Reporting'],
    ['/gradebook', 'Gradebook'],
  ]) {
    await page.goto(NEW_APP + path);
    await expect(lit(page)).toHaveText(tab);
    await expect(lit(page)).toBeInViewport({ ratio: 1 });
  }
});

test.describe('the message with Undo', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await openDemo(page);
    await page.goto(NEW_APP + '/gradebook');
    await score(page).click({ button: 'right' });
  });
  const clear = async page => {
    await page.getByRole('menuitem', { name: 'Clear Score' }).click();
    await expect(message(page)).toContainText('Score cleared');
  };
  /** Longer than it lasts. */
  const wait = page => page.clock.runFor(11_000);

  test('stays under the pointer, still undoes, and goes once the pointer has left', async ({ page }) => {
    await clear(page);
    await message(page).hover();
    await wait(page);
    await undo(page).click();
    await expect(score(page)).toHaveText(/\d/);
    await expect(message(page)).toHaveCount(0);

    await score(page).click({ button: 'right' });
    await clear(page);
    await message(page).hover();
    await wait(page);
    await expect(message(page)).toBeVisible();
    await page.mouse.move(5, 300);
    await wait(page);
    await expect(message(page)).toHaveCount(0);
  });

  test('stays while the keyboard is on it, and goes once both have left', async ({ page }) => {
    await clear(page);
    await undo(page).focus();
    await message(page).hover();
    await page.mouse.move(5, 300);
    await wait(page);
    await expect(undo(page)).toBeFocused();
    await page.getByLabel('Search students').focus();
    await wait(page);
    await expect(message(page)).toHaveCount(0);
  });

  test('gives the keyboard back when it goes, or to the page when what had it is gone', async ({ page }) => {
    /** The window is left, so nothing holds it, but Undo is still what has the keyboard. */
    const leaveWindow = () => undo(page).dispatchEvent('focusout');
    const search = page.getByLabel('Search students');
    await clear(page);
    await search.focus();
    await undo(page).focus();
    await leaveWindow();
    await wait(page);
    await expect(message(page)).toHaveCount(0);
    await expect(search).toBeFocused();

    await undoAgain(page);
    await search.focus();
    await undo(page).focus();
    await search.evaluate(box => box.setAttribute('disabled', ''));
    await leaveWindow();
    await wait(page);
    await expect(message(page)).toHaveCount(0);
    await expect(main(page)).toBeFocused();
  });

  // A grade on its way back can be kept only until it goes, whoever is on the message.
  test('goes though it is held once there is nothing left to undo, and gives the keyboard back', async ({ page }) => {
    await page.keyboard.press('Escape');
    const title = page.getByRole('button', { name: /^Light Refraction Lab/ });
    const column = await title.getAttribute('data-title');
    await title.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Return 2 Graded' }).click();
    const search = page.getByLabel('Search students');
    await search.fill('maya');
    await page.locator(`[data-row="0"][data-column="${column}"]`).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Take Back' }).click();
    await search.focus();
    await undo(page).focus();
    await message(page).hover();
    await page.clock.runFor(6500);
    await expect(message(page)).toHaveCount(0);
    await expect(search).toBeFocused();
  });

  /** ⌘Z, then Clear Score once more. */
  async function undoAgain(page) {
    await chooseCell(score(page)); // a click opens a box or a page a moment later, and ⌘Z would go to that
    await page.keyboard.press('ControlOrMeta+z');
    await expect(score(page)).toHaveText(/\d/);
    await score(page).click({ button: 'right' });
    await clear(page);
  }
});
