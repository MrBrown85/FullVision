// What a comment box offers in the rebuilt Grader, in Demo Mode. What counts is what was saved, and for whom.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CHECKLISTS,
  HANNAH,
  NOOR,
  RUBRIC,
  card,
  comment,
  foot,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  step,
} from './new-grader.js';

const ROW = 'Variable Identification';
const box = page => card(page, ROW).getByRole('textbox', { name: `Comment on ${ROW}` });
const openBox = page =>
  card(page, ROW)
    .getByRole('button', { name: `Comment on ${ROW}` })
    .click();
const sameAs = page => card(page, ROW).getByRole('group', { name: 'Same As' });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await openGradebook(page);
});

test('an empty comment offers one given to another student, with the name changed, and a press saves it (N13 N19 in part)', async ({
  page,
}) => {
  await openGrader(page, NOOR, RUBRIC);
  await openBox(page);
  await expect(sameAs(page)).toHaveCount(0);
  await page.keyboard.type('Noor, name every variable.');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(HANNAH);

  await openBox(page);
  await page.keyboard.type(' ');
  const offer = sameAs(page).getByRole('button', { name: 'Noor: Hannah, name every variable.' });
  await expect(offer).toBeVisible();
  await page.keyboard.type('Mine');
  await expect(sameAs(page)).toHaveCount(0);
  await box(page).fill('');
  await offer.click();
  await expect(box(page)).toHaveValue('Hannah, name every variable.');
  await expect(sameAs(page)).toHaveCount(0);
  // Saved at once, and still in the box, at its end.
  await expect(box(page)).toBeFocused();
  await page.keyboard.type(' Then test one.');
  await level(page, ROW, 'Emerging').click();
  await step(page, 'Previous').click();
  await expect(card(page, ROW)).toContainText('Noor, name every variable.');
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await expect(card(page, ROW)).toContainText('Hannah, name every variable. Then test one.');
});

test('a long comment keeps to one line on a narrow window, whole on its tip (N13)', async ({ page }) => {
  const long = 'Name every variable you changed, and say which one you kept the same and why. '.repeat(3).trim();
  await openGrader(page, NOOR, RUBRIC);
  await openBox(page);
  await page.keyboard.type(long);
  await step(page, 'Next').click();
  await page.setViewportSize({ width: 700, height: 800 });
  await openBox(page);
  const offer = sameAs(page).getByRole('button');
  await expect(offer).toHaveAttribute('title', long);
  const [chip, around] = [await offer.boundingBox(), await card(page, ROW).boundingBox()];
  expect(chip.height).toBeLessThan(30);
  expect(chip.x + chip.width).toBeLessThanOrEqual(around.x + around.width - 16);
});

// The demo's lab rubric keeps comments on its first criterion.
const LAB_ROW = 'Scientific Inquiry';
const SAFETY = 'your safety steps were complete and you followed them without reminders.';
const TWO = 'You tested more than one variable and explained why your design was fair.';
const labBox = page => card(page, LAB_ROW).getByRole('textbox', { name: `Comment on ${LAB_ROW}` });
const bank = page => card(page, LAB_ROW).getByRole('group', { name: 'Bank', exact: true });
const openLab = async page => {
  await openGrader(page, HANNAH, CHECKLISTS);
  await card(page, LAB_ROW)
    .getByRole('button', { name: `Comment on ${LAB_ROW}` })
    .click();
};
const press = (inside, name) => inside.getByRole('button', { name, exact: true }).click();

test('the Bank follows the level, narrows to what is typed, and a pick is saved at once (N15 N16 N17 N19)', async ({
  page,
}) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Extending').click();
  await expect(bank(page).getByRole('button')).toHaveText(['Bank', TWO]);
  await level(page, LAB_ROW, 'Proficient').click();
  await expect(bank(page)).toContainText(`Hannah, ${SAFETY}`);
  await labBox(page).fill('Good start. two var');
  await expect(bank(page).getByRole('button')).toHaveText(['Bank', 'Add to Bank']);
  await labBox(page).fill('more than one var');
  await press(bank(page), TWO);
  await expect(labBox(page)).toHaveValue(TWO);
  await expect(labBox(page)).toBeFocused();
  await expect(bank(page)).toContainText('In the Bank');
  // Kept in the box, it is Hannah's and nobody else's.
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  await expect(card(page, LAB_ROW)).toContainText(TWO);
  await step(page, 'Next').click();
  await expect(card(page, LAB_ROW)).not.toContainText(TWO);
});

test('Add to Bank keeps new words with a blank for the name, and the next student is offered them (N20)', async ({
  page,
}) => {
  await openLab(page);
  await page.keyboard.type('Hannah, write the units.');
  await press(bank(page), 'Add to Bank');
  await expect(labBox(page)).toBeFocused();
  await expect(bank(page)).toContainText('In the Bank');
  await step(page, 'Next').click();
  const first = (await nameShown(page).innerText()).split(' ')[0];
  await card(page, LAB_ROW)
    .getByRole('button', { name: `Comment on ${LAB_ROW}` })
    .click();
  await page.keyboard.type('the units');
  await expect(bank(page).getByRole('button', { name: `${first}, write the units. 1×` })).toBeVisible();
});

test('Bank opens every kept comment in full, and one pressed goes after what is written (N22)', async ({ page }) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Extending').click();
  await labBox(page).fill('A good lab.');
  await press(bank(page), 'Bank');
  const levels = card(page, LAB_ROW).getByRole('heading', { level: 4 });
  await expect(levels).toHaveText(['Extending', 'Developing', 'Proficient']);
  await press(card(page, LAB_ROW), new RegExp(`^Hannah, ${SAFETY}`));
  await expect(labBox(page)).toHaveValue(`A good lab. Hannah, ${SAFETY}`);
  await expect(levels).toHaveCount(0);
});

test('the Overall Comment has the rubric’s own while the keyboard is in it (N23)', async ({ page }) => {
  await openGrader(page, HANNAH, CHECKLISTS);
  const kept = foot(page).getByRole('group', { name: 'Bank', exact: true });
  await expect(kept).toHaveCount(0);
  await comment(page).fill('careful');
  await press(kept, /^Hannah, your lab was complete/);
  await expect(comment(page)).toBeFocused();
  await expect(comment(page)).toHaveValue(/^Hannah, your lab was complete and careful\./);
  expect((await saved(page, HANNAH, CHECKLISTS)).note).toMatch(/^Hannah, your lab was complete/);
  await page.keyboard.press('Escape');
  await expect(kept).toHaveCount(0);
});

test('three long comments share the line inside the card, at any width (N15)', async ({ page }) => {
  await openLab(page);
  for (const width of [1280, 700]) {
    await page.setViewportSize({ width, height: 800 });
    const around = await card(page, LAB_ROW).boundingBox();
    for (const each of [labBox(page), bank(page).getByRole('button').last()]) {
      const { x, width: wide } = await each.boundingBox();
      expect(x + wide).toBeLessThanOrEqual(around.x + around.width - 16);
    }
  }
});

test('a pick that would pass 500 characters is refused, and the words typed stay (N24)', async ({ page }) => {
  await openLab(page);
  const long = 'Say more about your method here. '.repeat(14).trim();
  await labBox(page).fill(long);
  await press(bank(page), 'Bank');
  await press(card(page, LAB_ROW), TWO);
  await expect(page.getByText('Not added. A comment holds 500 characters.')).toBeVisible();
  await expect(labBox(page)).toHaveValue(long);
});
