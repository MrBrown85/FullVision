// Add Observation in the rebuilt Gradebook (features/observations/), opened from the menu on a score and the menu on a
// student's name, in Demo Mode. Each test names the line of docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const WHO = 'Mateo Cruz';
const WORK = 'Growth Journal Check-In';

const grid = page => page.getByRole('grid', { name: 'Scores' });
const dialog = page => page.getByRole('dialog', { name: 'Add Observation' });
const button = (page, name) => dialog(page).getByRole('button', { name, exact: true });
const note = page => dialog(page).getByRole('textbox', { name: 'Observation note' });
const list = (page, name) => dialog(page).getByRole('listbox', { name, exact: true });
const option = (page, name) => dialog(page).getByRole('option', { name });
const nameOf = (page, who) => page.getByRole('rowheader').getByRole('link', { name: who });

async function fromScore(page, who, work) {
  const title = page.getByRole('button', { name: new RegExp(`^${work}`) });
  const column = await title.getAttribute('data-title');
  const row = page.getByRole('row').filter({ has: nameOf(page, who) });
  await row.locator(`[data-column="${column}"]`).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add Observation' }).click();
  await expect(note(page)).toBeFocused();
}
async function fromName(page, who) {
  await nameOf(page, who).click();
  await page.getByRole('menuitem', { name: 'Add Observation' }).click();
  await expect(note(page)).toBeFocused();
}
/** The observations of those words in the class's saved copy. */
const saved = (page, text) =>
  page.evaluate(words => {
    const all = JSON.parse(localStorage.getItem('gb-quick-obs-sci8') || '{}');
    return Object.values(all)
      .flat()
      .filter(each => each.text === words);
  }, text);

test.beforeEach(async ({ page }) => {
  // Wide enough to draw every column.
  await page.setViewportSize({ width: 3200, height: 900 });
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
});

test('from a score, Return adds a note about that student and work (F4, Observations Bulletins C3)', async ({
  page,
}) => {
  await fromScore(page, WHO, WORK);
  await expect(dialog(page)).toContainText(`${WHO} · ${WORK}`);
  await expect(dialog(page).getByText(`Assessment: ${WORK}`)).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await expect(button(page, 'Add observation')).toBeDisabled();
  await page.keyboard.type('   ');
  await expect(button(page, 'Add observation')).toBeDisabled();

  const words = 'Explained the method to the group';
  await note(page).fill(words);
  await expect(button(page, 'Add observation')).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  const kept = await saved(page, words);
  expect(kept).toHaveLength(1);
  expect(kept[0].assignmentContext.assessmentTitle).toBe(WORK);
  await expect(grid(page)).toBeFocused();

  await fromScore(page, WHO, WORK);
  await expect(note(page)).toHaveValue('');
});

test('Shift and Return add a line, and unsent words wait on their own score (F4)', async ({ page }) => {
  await fromScore(page, WHO, WORK);
  await page.keyboard.type('Half a thought');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('and the rest');
  await expect(note(page)).toHaveValue('Half a thought\nand the rest');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  await fromScore(page, 'Ethan Dubois', WORK);
  await expect(note(page)).toHaveValue('');
  await button(page, 'Close').click();
  await fromScore(page, WHO, 'Light Refraction Lab');
  await expect(note(page)).toHaveValue('');
  await button(page, 'Close').click();
  await fromScore(page, WHO, WORK);
  await expect(note(page)).toHaveValue('Half a thought\nand the rest');
  expect(await saved(page, 'Half a thought\nand the rest')).toHaveLength(0);
});

test('all of a half-written note waits, so a concern stays private (F4)', async ({ page }) => {
  await fromScore(page, WHO, WORK);
  await page.keyboard.type('Shoved a classmate !concern #respect ');
  await button(page, 'Context').click();
  await option(page, 'Small group').click();
  await page.mouse.click(5, 5);
  await expect(dialog(page)).toBeHidden();

  await fromScore(page, WHO, WORK);
  await expect(button(page, 'Concern')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Context: Small group')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('status')).toContainText('Concern added.');
  expect(await saved(page, 'Shoved a classmate')).toMatchObject([
    { sentiment: 'concern', dims: ['respect'], context: 'small-group' },
  ]);
  await page.keyboard.press('Escape');
  await fromScore(page, WHO, WORK);
  await expect(button(page, 'Concern')).toHaveAttribute('aria-pressed', 'false');
});

test('from a name, links work and a competency, and sets a context (D7)', async ({ page }) => {
  const link = dialog(page).getByRole('button', { name: /^\+ Link/ });
  const context = dialog(page).getByRole('button', { name: /^Context/ });
  await fromName(page, WHO);
  await expect(dialog(page)).toContainText(WHO);
  await link.click();
  await option(page, '+ Assessment').click();
  await page.keyboard.type('growth j');
  await option(page, WORK).click();
  await expect(note(page)).toBeFocused();
  await expect(button(page, `Assessment: ${WORK}`)).toBeVisible();

  await link.click();
  await expect(option(page, '+ Assessment')).toHaveCount(0);
  await option(page, '+ Competency').click();
  const first = list(page, 'Competencies').getByRole('option').first();
  await first.click();
  await expect(button(page, /^Competency: ./)).toBeVisible();
  await expect(link).toHaveCount(0);
  await dialog(page)
    .getByRole('button', { name: /^Remove Competency/ })
    .click();
  await expect(button(page, /^Competency: ./)).toHaveCount(0);
  await expect(link).toBeVisible();

  await context.click();
  await option(page, 'Small group').click();
  await expect(context).toHaveAccessibleName('Context: Small group');
  await expect(context).toBeFocused();
  await context.click();
  await option(page, 'None').click();
  await expect(context).toHaveAccessibleName('Context');

  await note(page).fill('Kept at it all week');
  await button(page, 'Add observation').click();
  await expect(dialog(page)).toBeHidden();
  const [kept] = await saved(page, 'Kept at it all week');
  expect(kept.assignmentContext.assessmentTitle).toBe(WORK);
  expect(kept.competencyId).toBeUndefined();
  expect(kept.context).toBeUndefined();
  await expect(grid(page)).toBeFocused();
});

test('shorthand puts in a starter and a tag, and Return never makes a new tag (D7)', async ({ page }) => {
  await fromName(page, WHO);
  await page.keyboard.type('/');
  await expect(list(page, 'Suggestions').getByRole('group', { name: 'Most Used' })).toBeVisible();
  await expect(list(page, 'Suggestions').getByRole('option').first()).toContainText('Strong collaboration with peers');
  await page.keyboard.press('Enter');
  await expect(note(page)).toHaveValue('Strong collaboration with peers');
  await expect(button(page, 'Strength')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Remove Collaboration')).toBeVisible();

  await page.keyboard.type(' #respect');
  await expect(button(page, 'Remove Respect')).toHaveCount(0);
  await page.keyboard.type(' ');
  await expect(button(page, 'Remove Respect')).toBeVisible();
  await expect(note(page)).toHaveValue('Strong collaboration with peers ');

  await page.keyboard.type('#zebra');
  await expect(option(page, '+ New Tag “zebra”')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  const [kept] = await saved(page, 'Strong collaboration with peers #zebra');
  expect(kept).toMatchObject({ sentiment: 'strength', dims: ['collaboration', 'respect'] });

  await fromName(page, WHO);
  await button(page, '+ Add Tag').click();
  await page.keyboard.type('zebra');
  await expect(dialog(page).getByText('Nothing matches “zebra”.')).toBeVisible();
});

test('+ Add Tag takes one tag, or several with Shift, and Escape closes one thing at a time (D7)', async ({ page }) => {
  const tags = list(page, 'Tags');
  await fromName(page, WHO);
  await button(page, '+ Add Tag').click();
  const all = await tags.getByRole('option').count();
  await page.keyboard.type('curio');
  await expect(tags.getByRole('option')).toHaveText([/Curiosity/]);
  expect(all).toBeGreaterThan(1);
  await option(page, 'Curiosity & Exploration').click();
  await expect(tags).toBeHidden();
  await expect(note(page)).toBeFocused();
  await expect(button(page, 'Remove Curiosity & Exploration')).toBeVisible();

  await button(page, '+ Add Tag').click();
  await option(page, 'Resilience').click({ modifiers: ['Shift'] });
  await option(page, 'Belonging & Connection').click({ modifiers: ['Shift'] });
  await expect(tags).toBeVisible();
  await expect(button(page, 'Remove Resilience')).toBeVisible();
  await expect(button(page, 'Remove Belonging & Connection')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tags).toBeHidden();
  await expect(button(page, '+ Add Tag')).toBeFocused();

  // The class's own new tag, from the box under the list.
  const own = dialog(page).getByRole('textbox', { name: 'New custom tag' });
  await button(page, '+ Add Tag').click();
  await own.press('Escape');
  await expect(tags).toBeHidden();
  await button(page, '+ Add Tag').click();
  await own.fill('Leadership');
  await own.press('Enter');
  await expect(button(page, 'Remove Leadership')).toBeVisible();
  await expect(note(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
});

test('a concern offers to flag the student, and Undo takes the flag off (D7)', async ({ page }) => {
  const offer = button(page, 'Flag Mateo');
  const message = page.getByRole('alert');
  const addConcern = async words => {
    await fromName(page, WHO);
    await page.keyboard.type(`${words} !concern `);
    await expect(button(page, 'Concern')).toHaveAttribute('aria-pressed', 'true');
    await expect(note(page)).toHaveValue(`${words} `);
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('status')).toContainText('Concern added.');
    await expect(note(page)).toHaveValue('');
    expect(await saved(page, words)).toMatchObject([{ sentiment: 'concern' }]);
    // Return again, with nothing written, leaves the offer up and finds nothing wrong.
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('status')).toContainText('Concern added.');
    await expect(note(page)).not.toHaveAttribute('aria-invalid');
  };
  await addConcern('Did not start the task');
  await offer.click();
  await expect(dialog(page)).toBeHidden();
  await expect(message).toContainText('Mateo flagged');
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(message).toBeHidden();
  await expect(grid(page)).toBeFocused();

  // It is offered again only because the flag is off.
  await addConcern('Left early again');
  await offer.click();
  await expect(message).toContainText('Mateo flagged');
  // The Gradebook has no student list beside it. The other pages do.
  await page.getByRole('link', { name: 'Dashboard' }).click();
  const inList = page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');
  await expect(inList.filter({ hasText: WHO }).getByRole('img', { name: 'Flagged' })).toBeVisible();
});

test('Save as Starter leaves out the name, and keeps the sentence for next time (F4)', async ({ page }) => {
  const words = 'Mateo checked every unit in the lab';
  const sentence = 'Checked every unit in the lab';
  const saving = page.getByRole('dialog', { name: 'Save as Starter' });
  await fromScore(page, WHO, WORK);
  await expect(button(page, 'Save as Starter')).toBeDisabled();
  await page.keyboard.type(words);
  await button(page, 'Save as Starter').click();
  await expect(saving.getByRole('textbox', { name: 'Starter' })).toHaveValue(sentence);
  await expect(saving.getByRole('textbox', { name: 'Starter' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(saving).toBeHidden();
  await expect(note(page)).toHaveValue(words);

  await button(page, 'Save as Starter').click();
  await saving.getByRole('button', { name: 'Save Starter' }).click();
  await expect(saving).toBeHidden();
  await expect(note(page)).toHaveValue(words);
  expect(await saved(page, words)).toHaveLength(0);
  await button(page, '+ Starter').click();
  await page.keyboard.type('every unit');
  await expect(list(page, 'Sentence starters').getByRole('option')).toHaveText([new RegExp(sentence)]);
});
