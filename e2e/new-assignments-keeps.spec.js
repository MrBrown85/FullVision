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
  const before = await held(page, 'scores');
  await score.fill('6.5');
  await score.press('ArrowRight');
  await expect(score).toHaveAccessibleName(`Score for ${short(1)}`);
  await expect(score).not.toHaveValue('6.5');
  // As stored: the first student has it, and the second has what they had.
  const { id } = (await held(page, 'assessments')).find(({ title }) => title === QUIZ);
  const students = await held(page, 'students');
  const of = scores => at => {
    const who = students.find(each => `${each.preferred || each.firstName} ${each.lastName}` === short(at)).id;
    return scores[who].find(({ assessmentId }) => assessmentId === id)?.score;
  };
  await expect.poll(async () => of(await held(page, 'scores'))(0)).toBe(6.5);
  expect(of(await held(page, 'scores'))(1)).toBe(of(before)(1));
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

test('a comment still being typed goes to the student with the grade as it is returned (H15)', async ({ page }) => {
  await pick(page, 'Maya');
  const lab = card(page, LAB);
  await lab.getByRole('textbox', { name: /^Overall comment/ }).fill('Label each ray.');
  await lab.getByRole('button', { name: 'Return', exact: true }).click();
  const { id: work } = (await held(page, 'assessments')).find(({ title }) => title === LAB);
  const { id: maya } = (await held(page, 'students')).find(each => each.firstName === 'Maya');
  // What she is given, as stored (shared/grade-state.ts): the grade as it stands once it is returned, and while a draft
  // waits only the copy returned before it.
  const given = async () => {
    const row = (await held(page, 'grade-returns'))?.[work]?.[maya];
    if (!row?.returned_at) return 'nothing returned';
    if (row.is_draft) return row.returned_copy?.comment ?? 'no comment';
    return (await held(page, 'scores'))[maya].find(({ assessmentId }) => assessmentId === work)?.note;
  };
  await expect.poll(given).toBe('Label each ray.');
  await page.reload();
  expect(await given()).toBe('Label each ray.');
});
