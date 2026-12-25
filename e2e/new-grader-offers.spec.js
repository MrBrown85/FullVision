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
const openLab = async (page, who = HANNAH, work = CHECKLISTS) => {
  await openGrader(page, who, work);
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
  // Said only after Add to Bank.
  await expect(bank(page)).not.toContainText('In the Bank');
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
  await page.keyboard.type(' More');
  await expect(bank(page)).not.toContainText('In the Bank');
  await labBox(page).fill('Hannah, write the units.');
  await step(page, 'Next').click();
  const first = (await nameShown(page).innerText()).split(' ')[0];
  await card(page, LAB_ROW)
    .getByRole('button', { name: `Comment on ${LAB_ROW}` })
    .click();
  await page.keyboard.type('the units');
  await expect(bank(page).getByRole('button', { name: `${first}, write the units. 1×` })).toBeVisible();
});

test('Add to Bank on another criterion keeps it there and nowhere else, and never with a name in it (N20)', async ({
  page,
}) => {
  const other = 'Data & Analysis';
  const its = card(page, other).getByRole('group', { name: 'Bank', exact: true });
  const openOther = () =>
    card(page, other)
      .getByRole('button', { name: `Comment on ${other}` })
      .click();
  await openGrader(page, HANNAH, CHECKLISTS);
  await openOther();
  await page.keyboard.type('Berg, draw the line of best fit.');
  await expect(its.getByRole('button', { name: 'Add to Bank' })).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Draw the line of best fit.');
  await press(its, 'Add to Bank');
  await step(page, 'Next').click();
  await openOther();
  await page.keyboard.type('best fit');
  await expect(its.getByRole('button', { name: 'Draw the line of best fit. 1×' })).toBeVisible();
  await card(page, LAB_ROW)
    .getByRole('button', { name: `Comment on ${LAB_ROW}` })
    .click();
  await page.keyboard.type('best fit');
  await expect(bank(page).getByRole('button')).toHaveText(['Bank', 'Add to Bank']);
});

const whole = page => page.getByRole('listbox', { name: 'Bank' });

test('Bank opens every kept comment in full, to search, and one pressed goes after what is written (N22)', async ({
  page,
}) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Extending').click();
  await labBox(page).fill('A good lab.');
  await press(bank(page), 'Bank');
  await expect(page.getByRole('combobox', { name: 'Search comments…' })).toBeFocused();
  const names = await whole(page)
    .getByRole('group')
    .evaluateAll(groups => groups.map(group => group.ariaLabel));
  expect(names).toEqual(['Extending', 'Developing', 'Proficient']);
  await page.keyboard.type('SAFETY steps');
  await expect(whole(page).getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(labBox(page)).toHaveValue(`A good lab. Hannah, ${SAFETY}`);
  await expect(labBox(page)).toBeFocused();
  await expect(whole(page)).toHaveCount(0);
  // Escape closes the list alone, and the comment has the keyboard again.
  await press(bank(page), 'Bank');
  await page.keyboard.press('Escape');
  await expect(whole(page)).toHaveCount(0);
  await expect(labBox(page)).toBeFocused();
});

test('the open Bank is in full view at any size and moves nothing, on a criterion and on the Overall Comment (N22 N23)', async ({
  page,
}) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Extending').click();
  const button = foot(page).getByRole('button', { name: 'Return & Next' });
  for (const size of [
    { width: 1280, height: 800 },
    { width: 700, height: 620 },
  ]) {
    await page.setViewportSize(size);
    for (const [box, inside] of [
      [labBox(page), card(page, LAB_ROW)],
      [comment(page), foot(page)],
    ]) {
      await box.click();
      const opens = inside.getByRole('button', { name: 'Bank', exact: true });
      // Beside the work, or under it in a small window, the rubric scrolls.
      await opens.evaluate(each => each.scrollIntoView({ block: 'center' }));
      await expect(opens).toBeInViewport({ ratio: 1 });
      const was = [await opens.boundingBox(), await button.boundingBox()];
      await opens.click();
      const search = page.getByRole('combobox', { name: 'Search comments…' });
      for (const each of [search, whole(page)]) await expect(each).toBeInViewport({ ratio: 1 });
      expect([await opens.boundingBox(), await button.boundingBox()]).toEqual(was);
      const [list, line] = [await search.locator('..').boundingBox(), was[0]];
      expect(list.y >= line.y + line.height || list.y + list.height <= line.y).toBe(true);
      await page.keyboard.press('Escape');
      await expect(whole(page)).toHaveCount(0);
      await expect(box).toBeFocused();
    }
  }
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
    // Its own edge, which gives way to the level names beside the work.
    const edge = await card(page, LAB_ROW).evaluate(each => parseFloat(getComputedStyle(each).paddingRight));
    expect(edge).toBeGreaterThanOrEqual(12);
    for (const each of [labBox(page), bank(page).getByRole('button').last()]) {
      const { x, width: wide } = await each.boundingBox();
      expect(x + wide).toBeLessThanOrEqual(around.x + around.width - edge);
    }
  }
});

test('a pick that would pass 500 characters is refused, and the words typed stay (N24)', async ({ page }) => {
  await openLab(page);
  const long = 'Say more about your method here. '.repeat(14).trim();
  await labBox(page).fill(long);
  await press(bank(page), 'Bank');
  await whole(page).getByRole('option', { name: TWO }).click();
  await expect(page.getByText('Not added. That is over 500 characters.')).toBeVisible();
  await expect(labBox(page)).toHaveValue(long);
});

const greyIn = field => field.getAttribute('placeholder');

test('↓ shows each offer whole in grey, ↑ goes back, and Enter takes it or starts a new line (N18)', async ({
  page,
}) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Proficient').click();
  await labBox(page).focus();
  const was = await greyIn(labBox(page));
  await page.keyboard.press('ArrowDown');
  await expect(labBox(page)).toHaveAttribute('placeholder', /^Your question was testable/);
  await page.keyboard.press('ArrowDown');
  await expect(labBox(page)).toHaveAttribute('placeholder', `Hannah, ${SAFETY}`);
  // Only shown: nothing is in the box, and leaving it saves nothing.
  await expect(labBox(page)).toHaveValue('');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await greyIn(labBox(page))).toBe(was);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Two lines');
  await expect(labBox(page)).toHaveValue('\nTwo lines');
  await labBox(page).fill('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+Enter');
  await expect(labBox(page)).toHaveValue('\n');
  await labBox(page).fill('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(labBox(page)).toHaveValue(`Hannah, ${SAFETY}`);
  await expect(labBox(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type('More.');
  await expect(labBox(page)).toHaveValue(`Hannah, ${SAFETY}\nMore.`);
});

test('pointing at an offer shows it whole in grey and moves nothing, so a press takes that one (N18)', async ({
  page,
}) => {
  await openLab(page);
  await level(page, LAB_ROW, 'Developing').click();
  await page.setViewportSize({ width: 700, height: 900 });
  const offer = bank(page).getByRole('button', { name: /^You followed the steps/ });
  // The rubric is under the work in a window this narrow: pointing at an offer out of view would scroll to it.
  await offer.evaluate(each => each.scrollIntoView({ block: 'center' }));
  const height = async () => (await labBox(page).boundingBox()).height;
  const [was, line, place] = [await greyIn(labBox(page)), await height(), await offer.boundingBox()];
  await offer.hover();
  await expect(labBox(page)).toHaveAttribute('placeholder', /^You followed the steps/);
  await page.waitForTimeout(500);
  console.log(
    'LOOK offers',
    JSON.stringify(
      await labBox(page).evaluate(el => {
        const p = el.parentElement,
          s = getComputedStyle(p),
          a = getComputedStyle(p, '::after');
        const r = e => {
          const { width, height, top } = e.getBoundingClientRect();
          return [width, height, top];
        };
        return {
          box: r(el),
          grows: r(p),
          rows: s.gridTemplateRows,
          h: s.height,
          ac: s.alignContent,
          after: [a.height, a.maxHeight, a.width, a.content],
          grey: p.dataset,
          font: s.fontFamily,
        };
      }),
    ),
  );
  expect(await height()).toBeGreaterThan(line);
  expect(await offer.boundingBox()).toEqual(place);
  await page.mouse.move(5, 5);
  expect(await greyIn(labBox(page))).toBe(was);
  expect(await height()).toBe(line);
  await offer.click();
  await expect(labBox(page)).toHaveValue(/^You followed the steps/);
  // Emptied again, the box has its own placeholder.
  await page.mouse.move(5, 5);
  await labBox(page).fill('');
  expect(await greyIn(labBox(page))).toBe(was);
});

test('Last Time is the student’s own comment from earlier work, above the box (N14)', async ({ page }) => {
  const earlier = 'Cell Microscope Lab';
  await openLab(page, HANNAH, earlier);
  await page.keyboard.type('Name <b>one</b> variable.');
  await step(page, 'Next').click();
  await openGradebook(page);
  await openLab(page);
  await expect(card(page, LAB_ROW)).toContainText(`Last Time, ${earlier}: Name <b>one</b> variable.`);
  await expect(labBox(page)).toHaveValue('');
  await openGradebook(page);
  await openLab(page, NOOR);
  await expect(card(page, LAB_ROW)).not.toContainText('Last Time');
});

test('a press on Return & Next counts with all of the Overall Comment’s Bank open under it (N23)', async ({ page }) => {
  await openGrader(page, HANNAH, CHECKLISTS);
  await level(page, LAB_ROW, 'Extending').click();
  await comment(page).click();
  const kept = foot(page).getByRole('group', { name: 'Bank', exact: true });
  await press(kept, 'Bank');
  await expect(whole(page)).toBeVisible();
  await foot(page).getByRole('button', { name: 'Return & Next' }).click();
  await expect(nameShown(page)).not.toHaveText(HANNAH);
});

test('Edit Comments opens the rubric over the Grader, with what is typed saved, and comes back to the same student (N22)', async ({
  page,
}) => {
  await openGrader(page, HANNAH, RUBRIC);
  await openBox(page);
  await page.keyboard.type('Half a thought');
  await card(page, ROW).getByRole('button', { name: 'Bank', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Comments', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Edit Rubric' });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: '+ Comments' }).first().click();
  await editor.getByPlaceholder('Add a comment').first().fill('Say what stays the same.');
  await page.keyboard.press('Enter');
  await editor.getByRole('button', { name: 'Save Rubric' }).click();
  await expect(editor).toHaveCount(0);
  await expect(nameShown(page)).toHaveText(HANNAH);
  const isKept = () => JSON.stringify(window.getRubrics('sci8')).includes('Say what stays the same.');
  expect(await page.evaluate(isKept)).toBe(true);
  await expect(card(page, ROW)).toContainText('Half a thought');
});
