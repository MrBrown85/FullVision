// Help in the rebuilt app (features/help/, app/useHelp.tsx), in Demo Mode, on the articles themselves. Each test names
// the lines of docs/plans/settings-parity.md it holds; "Class Results" lines are in class-results-parity.md.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const TODAY = 'https://fullvision.ca';

const helpButton = page => page.getByRole('button', { name: 'Help', exact: true });
const panel = page => page.getByRole('complementary', { name: 'Help', exact: true });
const button = (page, name) => panel(page).getByRole('button', { name, exact: true });
// An article in a list: its title, and Video after it where it has one.
const article = (page, title) => panel(page).getByRole('button', { name: new RegExp(`^${title}( Video)?$`) });
const heading = (page, name) => panel(page).getByRole('heading', { name, exact: true });
const search = page => panel(page).getByRole('textbox', { name: 'Search Help' });
const shortcuts = page => page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
const pageLink = (page, name) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true });

async function openGradebook(page) {
  await pageLink(page, 'Gradebook').click();
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
});

test('opens beside the page, which narrows, and over it in a small window (G1)', async ({ page }) => {
  const main = page.getByRole('main');
  const width = async part => Math.round((await part.boundingBox()).width);
  const before = await width(main);
  await helpButton(page).click();
  await expect.poll(() => width(panel(page))).toBe(400);
  expect(await width(main)).toBe(before - 400);
  await page.setViewportSize({ width: 800, height: 900 });
  await expect.poll(() => width(main)).toBe(800);
  expect(await panel(page).boundingBox()).toMatchObject({ x: 400, y: 52, width: 400 });
});

test('lists the page’s articles, then Getting Started, and searches them all (G2 G3)', async ({ page }) => {
  await openGradebook(page);
  await helpButton(page).click();
  await expect(search(page)).toBeFocused();
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(['Gradebook', 'Getting Started']);
  await expect(article(page, 'Read the Gradebook')).toBeVisible();
  await expect(panel(page).getByRole('button', { name: /^Create a Class/ })).toContainText('Video');

  await search(page).fill('class list');
  await expect(heading(page, 'Search Results')).toBeVisible();
  await expect(button(page, 'Get a Class List From MyEducation BC')).toBeVisible();
  await expect(article(page, 'Read the Gradebook')).toHaveCount(0);
  await expect(panel(page).getByRole('status')).toHaveText(/^\d+ articles found\.$/);
  await search(page).fill('zzzz');
  await expect(panel(page).getByRole('status')).toHaveText('No articles match the search.');
  await button(page, 'Clear Search').click();
  await pageLink(page, 'Observations').click();
  await expect(heading(page, 'Observations')).toBeVisible();
  await expect(article(page, 'Read the Gradebook')).toHaveCount(0);
});

test('an article opens in the panel and stays from page to page (G4)', async ({ page }) => {
  await openGradebook(page);
  await helpButton(page).click();
  await article(page, 'Read the Gradebook').click();
  await expect(button(page, 'Back')).toBeFocused();
  const site = panel(page).getByRole('link', { name: 'Open in Help Site' });
  await expect(site).toHaveAttribute('href', TODAY + '/help/read-the-gradebook');
  await expect(site).toHaveAttribute('target', '_blank');
  const picture = panel(page).getByRole('article').getByRole('img').first();
  await picture.scrollIntoViewIfNeeded();
  await expect.poll(() => picture.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);

  // A link to another article opens it here.
  await panel(page).getByRole('article').getByRole('link', { name: 'Print Grades' }).last().click();
  await expect(heading(page, 'Print Grades')).toBeInViewport();
  await pageLink(page, 'Reporting').click();
  // Reporting opens on Write Comments, whose heading is the student.
  await expect(page).toHaveURL(/\/reports/);
  await expect(page.getByRole('heading', { name: 'Teacher Comment' })).toBeVisible();
  await expect(heading(page, 'Print Grades')).toBeVisible();
  // Settings is outside the frame the other pages share.
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeFocused();
  await expect(heading(page, 'Print Grades')).toBeVisible();
  await button(page, 'Back').click();
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(['Getting Started']);
});

test('a video opens large over the page (G5)', async ({ page }) => {
  await helpButton(page).click();
  await panel(page)
    .getByRole('button', { name: /^Create a Class/ })
    .click();
  const poster = panel(page).getByRole('button', { name: /Watch the Video/ });
  const viewer = page.getByRole('dialog', { name: 'Create a Class' });
  const closers = [
    () => page.keyboard.press('Escape'),
    () => viewer.getByRole('button', { name: 'Close' }).click(),
    () => page.mouse.click(10, 450),
  ];
  for (const close of closers) {
    await poster.click();
    const video = viewer.locator('video');
    await expect(video).toHaveAttribute('src', /\/create-a-class\.[0-9a-f]{8}\.mp4$/);
    expect(await video.boundingBox()).toMatchObject({ width: 1280, height: 720 });
    // A frame after a press in it, the panel looks for a lost focus. No hand closes the video before that.
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await close();
    await expect(viewer).toHaveCount(0);
    await expect(poster).toBeFocused();
  }
});

test('the foot leads to the rest of Help, and one article says where data lives (G6 G10)', async ({ page }) => {
  await helpButton(page).click();
  await expect(panel(page).getByRole('link', { name: 'All Help Articles' })).toHaveAttribute('href', TODAY + '/help');
  for (const name of ['Glossary', 'What’s New']) {
    await button(page, name).last().click();
    await expect(heading(page, name.replace('’', "'"))).toBeVisible();
    await button(page, 'Back').click();
  }
  await button(page, 'Where Your Data Lives').click();
  await expect(panel(page).getByRole('article')).toContainText('Canada');
  await expect(panel(page).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
    'href',
    TODAY + '/privacy.html',
  );
});

test('? opens Keyboard Shortcuts on any page, but not where it is typed (G7)', async ({ page }) => {
  await page.keyboard.press('?');
  await expect(shortcuts(page)).toContainText('Show Keyboard Shortcuts');
  await page.keyboard.press('Escape');
  await expect(shortcuts(page)).toHaveCount(0);

  await openGradebook(page);
  await page.getByRole('grid').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('?');
  const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
  await expect(shortcuts(page).getByText('Undo').locator('..')).toHaveText(isMac ? 'Undo⌘Z' : 'UndoCtrlZ');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('grid')).toBeFocused();

  await helpButton(page).click();
  await search(page).press('?');
  await expect(search(page)).toHaveValue('?');
  await expect(shortcuts(page)).toHaveCount(0);
  await search(page).fill('');
  // Both of its names here open the rebuilt app's own list.
  await expect(button(page, 'Keyboard Shortcuts')).toHaveCount(2);
  for (const which of [0, 1]) {
    await button(page, 'Keyboard Shortcuts').nth(which).click();
    await expect(shortcuts(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(shortcuts(page)).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
  }
});

test('is still open after a reload, and × and Escape close it (G8)', async ({ page }) => {
  await openGradebook(page);
  await helpButton(page).click();
  await article(page, 'Print Grades').click();
  await page.reload();
  await expect(heading(page, 'Print Grades')).toBeVisible();
  await expect(helpButton(page)).toHaveAttribute('aria-expanded', 'true');
  await button(page, 'Close Help').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(helpButton(page)).toBeFocused();
  await helpButton(page).click();
  await expect(search(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(helpButton(page)).toBeFocused();
  await page.reload();
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test.describe('with the articles gone', () => {
  test.use({ serviceWorkers: 'block' });
  test('says they can’t be loaded (G9)', async ({ page }) => {
    await page.route('**/assets/*help-articles*.js', route => route.abort());
    await helpButton(page).click();
    await expect(panel(page)).toContainText('Help Articles Didn’t Load');
    await expect(search(page)).toHaveCount(0);
  });
});

test('in a very narrow window Help is in the account menu (A5)', async ({ page }) => {
  const line = page.getByRole('menuitem', { name: 'Help' });
  const menu = page.getByRole('button', { name: 'Account menu' });
  await menu.click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  await expect(line).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Down to there the button is in the bar, and the tabs leave it room.
  await page.setViewportSize({ width: 601, height: 900 });
  await helpButton(page).click();
  await button(page, 'Close Help').click();
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(helpButton(page)).toBeHidden();
  await menu.click();
  await line.click();
  await expect(search(page)).toBeFocused();
});

test('Help and Class Results have the side one at a time (Class Results B10)', async ({ page }) => {
  await openGradebook(page);
  const average = page.getByRole('button', { name: /^Class Results for / }).first();
  const results = page.getByRole('button', { name: 'Close Class Results' });
  await average.click();
  await expect(results).toBeVisible();
  await helpButton(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(results).toHaveCount(0);
  await expect(average).toHaveAttribute('aria-expanded', 'false');
  // Pressed again, the average takes the side back.
  await average.click();
  await expect(panel(page)).toHaveCount(0);
  await expect(results).toBeVisible();
  await expect(average).toHaveAttribute('aria-expanded', 'true');
});
