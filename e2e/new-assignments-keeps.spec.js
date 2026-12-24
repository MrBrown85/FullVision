// What the rebuilt Assignments page keeps, and its keys, in Demo Mode. Each test names the lines of
// docs/plans/assignments-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const RUBRIC = 'Cell Microscope Lab';
const LAB = 'Light Refraction Lab';
const card = (page, title) => page.getByRole('article', { name: title, exact: true });
const opener = (page, title) => card(page, title).getByRole('button', { name: title, exact: true });
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const pick = (page, name) => roster(page).getByRole('listitem').filter({ hasText: name }).click();
const view = (page, name) => page.getByRole('tab', { name, exact: true });
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const held = (page, part) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), `gb-${part}-sci8`);

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Assignments').click();
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('the student list waits, closed, behind Calendar and Bulk Edit, and comes back searched as it was (C8 X2)', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: 'Toggle Sidebar' });
  const search = roster(page).getByRole('textbox');
  const list = roster(page).getByRole('list');
  const away = async () => {
    for (const name of ['Calendar', 'Bulk Edit']) {
      await view(page, name).click();
      await expect(roster(page)).toBeHidden();
      await expect(button).toBeDisabled();
    }
    await view(page, 'Assess').click();
    await expect(button).toBeEnabled();
  };
  await list.evaluate(each => each.scrollTo(0, 40));
  await away();
  expect(await list.evaluate(each => each.scrollTop)).toBe(40);
  await search.fill('an');
  const found = await roster(page).getByRole('listitem').count();
  await away();
  await expect(search).toHaveValue('an');
  await expect(roster(page).getByRole('listitem')).toHaveCount(found);
});

test('Left and Right go through the class as it is searched, and a score still typed goes to its own student (G4 G5)', async ({
  page,
}) => {
  const QUIZ = 'Cell Structure Quiz';
  await roster(page).getByRole('textbox').fill('an');
  const names = await roster(page).getByRole('listitem').allInnerTexts();
  const short = at => names[at].split('\n').find(line => line.includes(' '));
  await roster(page).getByRole('listitem').first().click();
  const score = card(page, QUIZ).getByRole('textbox', { name: /^Score for/ });
  await expect(score).toHaveAccessibleName(`Score for ${short(0)}`);
  await score.fill('6.5');
  await score.press('ArrowRight');
  await expect(score).toHaveAccessibleName(`Score for ${short(1)}`);
  await expect(score).not.toHaveValue('6.5');
  await score.press('ArrowLeft');
  await expect(score).toHaveValue('6.5');
});

test('Bulk Edit keeps its ticks between views and lets them go with the page, and its bar has Undo (I18 I24)', async ({
  page,
}) => {
  await view(page, 'Bulk Edit').click();
  const ticks = page.getByRole('row').getByRole('checkbox');
  const bar = page.getByRole('group', { name: 'Change the ticked assessments' });
  for (const name of [LAB, 'Data Patterns Quick Check'])
    await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await expect(bar.getByRole('button')).toHaveText([
    'Assign',
    'Set Category',
    'Set Module',
    'Late Work…',
    'Dates…',
    'Set Factor',
    'Students Send',
    'Clear',
  ]);
  const factors = async () => (await held(page, 'assessments')).map(({ id, weight }) => [id, weight ?? 1]);
  const before = await factors();
  await bar.getByRole('button', { name: 'Set Factor' }).click();
  await page.getByRole('menuitem', { name: '× 3' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Set Factor' }).click();
  await expect.poll(factors).not.toEqual(before);
  await bar.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(factors).toEqual(before);
  await expect(bar.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await view(page, 'Calendar').click();
  await view(page, 'Bulk Edit').click();
  await expect(bar).toContainText('2 Selected');
  await nav(page, 'Dashboard').click();
  await nav(page, 'Assignments').click();
  await expect(ticks.first()).toBeVisible();
  await expect(bar).toHaveCount(0);
});

test('a criterion’s comment takes one from the Bank, and Enter goes on, to the Overall Comment last (G1 G30)', async ({
  page,
}) => {
  await opener(page, RUBRIC).click();
  const block = card(page, RUBRIC).locator('section').first();
  const rows = block.locator('[data-row]');
  await rows
    .first()
    .getByRole('button', { name: /^Comment/ })
    .click();
  const box = rows.first().getByRole('textbox');
  await expect(box).toBeFocused();
  const offer = rows.first().getByRole('group', { name: 'Bank' }).getByRole('button').nth(1);
  const words = await offer.getAttribute('title');
  await offer.click();
  await expect(box).toHaveValue(words);
  await expect(box).toBeFocused();
  await box.press('Enter');
  await expect(rows.nth(1)).toBeFocused();
  await rows
    .last()
    .getByRole('button', { name: /^Comment/ })
    .click();
  await rows.last().getByRole('textbox').fill('Say why.');
  await rows.last().getByRole('textbox').press('Enter');
  await expect(block.getByRole('textbox', { name: /^Overall comment/ })).toBeFocused();
  await page.reload();
  await opener(page, RUBRIC).click();
  await expect(rows.first()).toContainText(words);
  await expect(rows.last()).toContainText('Say why.');
});

test('C and I mark Complete and Incomplete and go down, and L sets Late (G16)', async ({ page }) => {
  const all = await held(page, 'assessments');
  const { title } = all.find(({ scoreMode, isDraft }) => scoreMode === 'complete' && !isDraft);
  await opener(page, title).click();
  const rows = card(page, title).locator('[data-row=open]');
  const on = (at, name) => rows.nth(at).getByRole('button', { name, exact: true, pressed: true });
  await expect(on(0, 'Complete')).toBeVisible();
  await rows.nth(0).focus();
  await page.keyboard.press('i');
  await expect(on(0, 'Incomplete')).toBeVisible();
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('c');
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('l');
  await page.reload();
  await opener(page, title).click();
  await expect(on(0, 'Complete')).toBeVisible();
  await expect(on(1, 'Late')).toBeVisible();
});

test('a comment still being typed goes with the grade as it is returned (H15)', async ({ page }) => {
  await pick(page, 'Maya');
  const lab = card(page, LAB);
  await lab.getByRole('textbox', { name: /^Overall comment/ }).fill('Label each ray.');
  await lab.getByRole('button', { name: 'Return', exact: true }).click();
  await expect(lab).not.toContainText('Not returned yet.');
  await page.reload();
  await pick(page, 'Maya');
  await expect(lab.getByRole('textbox', { name: /^Overall comment/ })).toHaveValue('Label each ray.');
  await expect(lab).toContainText('Returned');
});

test('the search box shows each letter at once, and the list follows when typing rests (B3)', async ({ page }) => {
  const all = await page.getByRole('article').count();
  await page.clock.install();
  const search = page.getByRole('main').getByRole('textbox', { name: 'Search assessments' });
  await search.fill('quiz');
  await page.clock.runFor(150);
  await expect(search).toHaveValue('quiz');
  expect(await page.getByRole('article').count()).toBe(all);
  await page.clock.runFor(100);
  await expect.poll(() => page.getByRole('article').count()).toBeLessThan(all);
  await expect(search).toBeFocused();
});

test('every line of the toolbar’s menus has its icon, and the view’s is alone where there is no room (B14 C2 C3)', async ({
  page,
}) => {
  const lines = async button => {
    await button.click();
    const found = page.getByRole('menuitem').or(page.getByRole('menuitemradio'));
    await expect(found.first()).toBeVisible();
    for (const line of await found.all()) await expect(line.locator('svg').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(found).toHaveCount(0);
  };
  const main = page.getByRole('main');
  await lines(main.getByRole('button', { name: 'More', exact: true }));
  await lines(main.getByRole('button', { name: 'More Ways to Add' }));
  await page.setViewportSize({ width: 1300, height: 900 });
  const button = main.getByRole('button', { name: 'View: Assess' });
  await expect(button).toHaveText('Assess');
  await lines(button);
  await button.click();
  await expect(page.getByRole('menuitemradio', { checked: true })).toHaveText('Assess');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 480, height: 900 });
  await expect(button.getByText('Assess')).toBeHidden();
  await expect(button.locator('svg').first()).toBeVisible();
});

test('nothing on the page, in Bulk Edit or in the calendar scrolls sideways at a laptop’s width or a wide screen’s (B19 I34 X21)', async ({
  page,
}) => {
  for (const name of ['Assess', 'Calendar', 'Bulk Edit']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await view(page, name).click();
    for (const width of [1366, 1440, 1536, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const over = () =>
        page
          .getByRole('main')
          .evaluate(main =>
            [main, ...main.querySelectorAll('*')]
              .filter(
                each => each.scrollWidth > each.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(each).overflowX),
              )
              .map(each => each.className),
          );
      await expect.poll(over, `${name} at ${width}`).toEqual([]);
    }
  }
});

test('Escape leaves the form, and the keyboard is on the ⋯ of the card it was opened from (M10)', async ({ page }) => {
  const more = card(page, RUBRIC).getByRole('button', { name: `More for ${RUBRIC}` });
  await opener(page, RUBRIC).click();
  await more.click();
  await page.getByRole('menuitem', { name: /^Edit/ }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(RUBRIC);
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});

test('Escape shuts a rubric’s competency picker, back on its button, and the only criterion can’t go (Q6 Q11 Q20)', async ({
  page,
}) => {
  await page.getByRole('main').getByRole('link', { name: 'New Assessment' }).click();
  for (const name of ['+ Competency', '+ From Competency']) {
    const button = page.getByRole('button', { name, exact: true }).first();
    await button.click();
    const search = page.getByRole('combobox', { name: 'Type a code or words' });
    await search.fill('zzz');
    await expect(page.getByText('No competency matches.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
    await expect(button).toBeFocused();
  }
  await page.getByRole('button', { name: 'Weight and Points' }).click();
  await expect(page.getByRole('button', { name: 'Remove Criterion' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '+ Add Criterion' }).click();
  await page.getByRole('button', { name: 'Weight and Points' }).first().click();
  await expect(page.getByRole('button', { name: 'Remove Criterion' })).toBeEnabled();
});
