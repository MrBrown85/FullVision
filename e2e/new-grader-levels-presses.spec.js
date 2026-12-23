// A second press on a level in the rebuilt Grader clears it, though its − and + have come up by the pointer. In Demo Mode.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CHECKLISTS,
  HANNAH,
  card,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  sign,
  step,
} from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

test.beforeEach(({ page }) => openDemo(page));

const NAMES = ['Emerging', 'Developing', 'Proficient', 'Extending'];
const INQUIRY = 'Scientific Inquiry';
const chosenIn = page => card(page, INQUIRY).locator('button[aria-pressed="true"]:has([data-name])');
/** The level and the − or + kept for it. */
const markOf = async (page, who = HANNAH) => {
  const { scores, signs } = await saved(page, who, CHECKLISTS);
  return [scores[0] ?? 0, signs[0] ?? 0];
};
const press = (page, [x, y], isTouch) => (isTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
/** A place on a level: the middle, or 3 px in from an edge. */
async function placeOn(page, name, where) {
  const button = level(page, INQUIRY, name);
  await button.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await button.locator('..').boundingBox();
  return [{ middle: x + width / 2, left: x + 3, right: x + width - 3 }[where], y + height / 2];
}
/** Starts with only `from` chosen, or with no level. */
async function startFrom(page, from) {
  if (await chosenIn(page).count()) await chosenIn(page).press('Enter');
  await expect(chosenIn(page)).toHaveCount(0);
  if (from) await level(page, INQUIRY, from).press('Enter');
}
async function openAt(page, width, font) {
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  await useFont(page, font);
  await page.setViewportSize({ width, height: 900 });
}

for (const width of [400, 1024, 1440])
  for (const where of ['middle', 'left', 'right'])
    test(`a second press in the same place clears the level, at its ${where}, ${width} px wide (L27)`, async ({
      page,
    }) => {
      await openAt(page, width, 'page');
      const wrong = [];
      for (const font of FONTS) {
        await useFont(page, font);
        for (const from of ['', ...NAMES])
          for (const to of NAMES.filter(name => name !== from)) {
            await startFrom(page, from);
            const at = await placeOn(page, to, where);
            await press(page, at);
            await expect(level(page, INQUIRY, to)).toHaveAttribute('aria-pressed', 'true');
            await press(page, at);
            const [score, sign] = await markOf(page);
            if (score || sign) wrong.push(`${font}: ${from || 'none'} to ${to}: ${score}, ${sign}`);
          }
      }
      expect(wrong).toEqual([]);
    });

for (const isTouch of [false, true])
  test.describe(`a second press, by ${isTouch ? 'finger' : 'mouse'}`, () => {
    test.use({ hasTouch: isTouch });

    test('is on the level for a second and 4 px, and on − or + after that or further off (L27 L28)', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-12-22T12:00:00-08:00') });
      await openAt(page, 400, 'page');
      await page.clock.pauseAt(new Date('2026-12-22T12:30:00-08:00'));
      const pressTwice = async (where, ms, off) => {
        await startFrom(page, '');
        const [x, y] = await placeOn(page, 'Developing', where);
        await press(page, [x, y], isTouch);
        await expect(level(page, INQUIRY, 'Developing')).toHaveAttribute('aria-pressed', 'true');
        await page.clock.runFor(ms);
        await press(page, [x + off, y], isTouch);
        return markOf(page);
      };
      expect(await pressTwice('left', 900, 0)).toEqual([0, 0]);
      expect(await pressTwice('right', 900, -4)).toEqual([0, 0]);
      expect(await pressTwice('left', 1000, 0)).toEqual([2, -1]);
      expect(await pressTwice('right', 1000, 0)).toEqual([2, 1]);
      expect(await pressTwice('left', 0, 5)).toEqual([2, -1]);
      expect(await pressTwice('right', 0, -5)).toEqual([2, 1]);
    });
  });

test('from the keyboard − and + are always − and +, at once after a pick (L28 L29)', async ({ page }) => {
  await openAt(page, 400, 'page');
  for (const [name, score] of [
    ['Developing', 2],
    ['Proficient', 3],
  ])
    for (const [label, key, mod] of [
      ['Low', '-', -1],
      ['High', '+', 1],
    ]) {
      await startFrom(page, '');
      await level(page, INQUIRY, name).press('Enter');
      await sign(page, INQUIRY, `${label} ${name}`).press('Enter');
      expect(await markOf(page)).toEqual([score, mod]);
      // Picked with the mouse, then the button and the key straight after.
      for (const then of [
        () => sign(page, INQUIRY, `${label} ${name}`).press('Enter'),
        () => page.keyboard.press(key),
      ]) {
        await startFrom(page, '');
        await level(page, INQUIRY, name).click();
        await then();
        expect(await markOf(page)).toEqual([score, mod]);
      }
    }
});

test('a press on the next student’s − is a −, however soon after a pick for the last one (L27 L28)', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-22T12:00:00-08:00') });
  await openAt(page, 400, 'page');
  // The next student has the level already, so their − is where the pick was pressed.
  await step(page, 'Next').click();
  const next = await nameShown(page).textContent();
  expect(next).not.toBe(HANNAH);
  await startFrom(page, 'Developing');
  await step(page, 'Previous').click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await page.clock.pauseAt(new Date('2026-12-22T12:30:00-08:00'));
  await startFrom(page, '');
  const at = await placeOn(page, 'Developing', 'left');
  await press(page, at);
  await expect(level(page, INQUIRY, 'Developing')).toHaveAttribute('aria-pressed', 'true');
  await step(page, 'Next').press('Enter');
  await expect(nameShown(page)).toHaveText(next);
  await press(page, at);
  expect(await markOf(page, next)).toEqual([2, -1]);
  expect(await markOf(page)).toEqual([2, 0]);
});
