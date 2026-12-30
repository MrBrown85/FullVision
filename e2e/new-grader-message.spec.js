// Where the message with its Undo goes in the rebuilt Grader, in Demo Mode (docs/plans/grader-parity.md, U3): off the box being
// typed in and the levels just pressed, and still where it appeared until one of those is under it.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { CHECKLISTS, HANNAH, RUBRIC, card, grader, level, openGrader, openGradebook } from './new-grader.js';

const [FIRST, SECOND] = ['Variable Identification', 'Procedure & Safety'];
const message = page => page.getByRole('alert');
const bar = (page, row) => card(page, row).getByRole('group').first();
const rowBox = (page, row) => card(page, row).getByRole('textbox', { name: `Comment on ${row}` });
const place = part => part.evaluate(each => each.getBoundingClientRect().toJSON());
/** The part of the page that scrolls. */
const scroller = page =>
  grader(page)
    .locator('footer')
    .locator('..')
    .locator('> div')
    .filter({ has: page.getByRole('group', { name: FIRST, exact: true }) });

/** Scrolls the page until a part is this far under the top of what scrolls. */
async function putUnder(page, part, room) {
  const [{ top }, now] = [await place(scroller(page)), await place(part)];
  await scroller(page).evaluate((each, by) => each.scrollBy({ top: by, behavior: 'instant' }), now.top - top - room);
  const moved = await place(part);
  expect(Math.abs(moved.top - top - room)).toBeLessThan(2);
}

/** Whether all of a part is in view, and a press anywhere in it lands on it. */
async function isClear(page, part) {
  const [said, it, view] = [await place(message(page)), await place(part), await place(scroller(page))];
  const lands = await part.evaluate(each => {
    const { left, top, width, height } = each.getBoundingClientRect();
    return [0.1, 0.5, 0.9].every(at => each.contains(document.elementFromPoint(left + width * at, top + height / 2)));
  });
  return (said.bottom <= it.top || said.top >= it.bottom) && it.top >= view.top && it.bottom <= view.bottom && lands;
}

/** For `openGradebook`: a rubric of eight criteria, which scrolls in every window here. */
function withLongRubric() {
  const rubrics = JSON.parse(localStorage.getItem('gb-rubrics-sci8'));
  const { criteria } = rubrics.find(({ name }) => name === 'Experimental Design Rubric');
  const more = [1, 2, 3, 4, 5].map(n => ({
    ...criteria[2],
    id: `${criteria[2].id}_${n}`,
    name: `Reasoning, Part ${n}`,
  }));
  criteria.push(...more);
  localStorage.setItem('gb-rubrics-sci8', JSON.stringify(rubrics));
}

/** The chosen level comes off, and the message says so. A press from the page keeps the keyboard where it is. */
async function clear(page, row, { keepsKeyboard = false } = {}) {
  const chosen = bar(page, row).locator('button[aria-pressed="true"]:has([data-name])');
  await (keepsKeyboard ? chosen.dispatchEvent('click') : chosen.click());
  await expect(message(page)).toContainText('Score cleared');
}

/** Where the message is once it has faded in. Until then Safari's engine gives its place up to a quarter of a pixel off. */
async function restsAt(page) {
  await message(page).evaluate(each => Promise.all(each.getAnimations().map(({ finished }) => finished)));
  return place(message(page));
}

async function open(page, work, width, height) {
  // Where it comes to rest, at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDemo(page);
  await openGradebook(page, withLongRubric);
  await openGrader(page, HANNAH, work);
  await page.setViewportSize({ width, height });
}

for (const [width, height] of [
  [1280, 640],
  [400, 720],
]) {
  test(`the levels just cleared are never under it, at the top of a scrolled page or the bottom, ${width} wide`, async ({
    page,
  }) => {
    await open(page, RUBRIC, width, height);
    for (const row of [SECOND, 'Reasoning, Part 2']) {
      const levels = bar(page, row);
      if (row !== SECOND) await level(page, row, 'Developing').click();
      // A Draft's foot is taller than a returned grade's, so the bottom is measured once it is one.
      const [view, { height: tall }] = [await place(scroller(page)), await place(levels)];
      await putUnder(page, levels, row === SECOND ? 20 : view.height - tall - 30);
      const at = await place(levels);
      await clear(page, row);
      expect(await isClear(page, levels)).toBe(true);
      expect(await place(levels)).toEqual(at);
      expect((await place(message(page))).bottom).toBeLessThan((await place(grader(page).locator('footer'))).top);
      await level(page, row, 'Developing').click();
      await expect(level(page, row, 'Developing')).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test(`it stays as the page scrolls, and leaves a box once that is typed in, with its Undo and its time, ${width} wide`, async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, RUBRIC, width, height);
    await card(page, SECOND)
      .getByRole('button', { name: `Comment on ${SECOND}` })
      .click();
    const box = rowBox(page, SECOND);
    await scroller(page).evaluate(each => each.scrollTo(0, 0));
    // The page's own time stands still but for what `runFor` gives it: on a slow computer the message was gone before the
    // test had looked.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await clear(page, FIRST);
    const first = await restsAt(page);
    await putUnder(page, box, 20);
    await box.focus();
    await page.clock.runFor(2500);
    expect(await place(message(page))).toEqual(first);
    expect(await isClear(page, box)).toBe(false);
    const at = await place(box);
    await page.keyboard.type('a');
    expect(await isClear(page, box)).toBe(true);
    expect(await place(box)).toEqual(at);
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('a');
    // Its five seconds are from when it came.
    await page.clock.runFor(2400);
    await expect(message(page)).toHaveCount(1);
    await page.clock.runFor(200);
    await expect(message(page)).toHaveCount(0);
    await page.clock.resume();

    await scroller(page).evaluate(each => each.scrollTo(0, 0));
    await level(page, FIRST, 'Developing').click();
    await clear(page, FIRST);
    await putUnder(page, box, 20);
    await box.focus();
    await page.keyboard.type('b');
    await message(page).getByRole('button', { name: 'Undo' }).click();
    await expect(level(page, FIRST, 'Developing')).toHaveAttribute('aria-pressed', 'true');
  });

  test(`one that comes while a box at the top is typed in goes to the bottom, ${width} wide`, async ({ page }) => {
    await open(page, RUBRIC, width, height);
    await card(page, SECOND)
      .getByRole('button', { name: `Comment on ${SECOND}` })
      .click();
    const box = rowBox(page, SECOND);
    await page.keyboard.type('Add the ');
    await putUnder(page, box, 20);
    await clear(page, FIRST, { keepsKeyboard: true });
    expect(await isClear(page, box)).toBe(true);
    await page.keyboard.type('steps');
    await expect(box).toHaveValue('Add the steps');
    expect(await isClear(page, box)).toBe(true);
  });

  test(`in a window too low for both, the box being typed in comes before the levels, ${width} wide`, async ({
    page,
  }) => {
    await open(page, RUBRIC, width, height);
    // A Draft whatever the levels, so the foot is as tall throughout.
    await grader(page).getByLabel('Overall Comment').fill('Drafted');
    await page.keyboard.press('Tab');
    await expect(grader(page).locator('footer')).toContainText('Not returned yet.');
    await card(page, SECOND)
      .getByRole('button', { name: `Comment on ${SECOND}` })
      .click();
    const [levels, box] = [bar(page, SECOND), rowBox(page, SECOND)];
    // Far enough down that the place at the top is on the levels and clear of the box under them.
    await putUnder(page, levels, 24);
    // Just low enough that the place over the foot is on the box.
    const [view, under] = [await place(scroller(page)), await place(box)];
    await page.setViewportSize({ width, height: Math.round(height - (view.bottom - under.bottom - 34)) });
    await putUnder(page, levels, 24);
    await clear(page, SECOND);
    expect(await isClear(page, levels)).toBe(true);
    await box.focus();
    expect(await isClear(page, box)).toBe(false);
    await page.keyboard.type('a');
    expect(await isClear(page, box)).toBe(true);
    expect(await isClear(page, levels)).toBe(false);
  });
}

test('over work too low to hold it, it goes on the grading instead', async ({ page }) => {
  await open(page, CHECKLISTS, 400, 720);
  const work = grader(page).getByRole('region', { name: 'Student Work' });
  const row = 'Scientific Inquiry';
  await clear(page, row, { keepsKeyboard: true });
  expect((await place(message(page))).bottom).toBeLessThanOrEqual((await place(work)).bottom);
  await level(page, row, 'Developing').click();
  await page.setViewportSize({ width: 400, height: 300 });
  await clear(page, row, { keepsKeyboard: true });
  expect((await place(message(page))).top).toBeGreaterThanOrEqual((await place(work)).bottom);
});
