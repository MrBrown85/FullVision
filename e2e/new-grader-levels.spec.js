// Grading with levels in the rebuilt Grader: each kind of rubric, competencies, and Complete/Incomplete, in Demo Mode.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CHECKLISTS,
  COMPETENCIES,
  COMPLETE,
  HANNAH,
  NOOR,
  RUBRIC,
  SINGLE_POINT,
  card,
  comment,
  foot,
  grader,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  sign,
  withNoWork,
} from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

test.beforeEach(({ page }) => openDemo(page));

const FIRST = 'Variable Identification';
const NAMES = ['Emerging', 'Developing', 'Proficient', 'Extending'];
const words = page => grader(page).getByText('Correctly identifies independent, dependent, and controlled variables');
/** Where everything sits but this bar, and the words with Undo. Down is counted from the top of what scrolls, so a scroll
    is no move: on a slow computer the browser scrolls a level clear of the message with Undo before it is pointed at. */
const placesOutside = bar =>
  bar.evaluate(bar =>
    [...bar.closest('[role=dialog]').querySelectorAll('h2, h3, p, label, textarea, button')]
      // "Returned ▾" and Return for Revision are a returned grade's, and go when it is a Draft.
      .filter(each => !bar.contains(each) && !each.closest('[role=alert], button[aria-haspopup]:is([role=status] *)'))
      .filter(each => each.textContent !== 'Return for Revision')
      .map(each => {
        // A line of words is where its words are: the box around them may take more or less of the row.
        const words = document.createRange();
        words.selectNodeContents(each);
        const { x, y, height } = (each.tagName === 'P' ? words : each).getBoundingClientRect();
        let down = y;
        for (let over = each.parentElement; over; over = over.parentElement) down += over.scrollTop;
        return `${each.tagName} ${Math.round(x)} ${Math.round(down)} ${Math.round(height)}`;
      }),
  );

test('a level is picked, takes a − or +, and a second click clears it, with Undo (L6 L7 L27–L30 T5 T6 T16 U3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  const mark = async () => {
    const { scores, signs } = await saved(page, HANNAH, RUBRIC);
    return [scores, signs];
  };
  await expect(foot(page)).toContainText('Developing (2.0)');
  await level(page, FIRST, 'Extending').click();
  await expect(sign(page, FIRST, 'High Extending')).toHaveAttribute('aria-disabled', 'true');
  await sign(page, FIRST, 'High Extending').click({ force: true });
  expect(await mark()).toEqual([
    [4, 2, 2],
    [0, 0, 0],
  ]);
  await sign(page, FIRST, 'Low Extending').click();
  expect(await mark()).toEqual([
    [4, 2, 2],
    [-1, 0, 0],
  ]);
  await expect(level(page, FIRST, 'Extending')).toHaveText('Extending');
  await expect(level(page, FIRST, 'Extending')).toHaveAccessibleName('Extending −');
  // The keys go to the same card.
  await page.keyboard.press('-');
  expect(await mark()).toEqual([
    [4, 2, 2],
    [0, 0, 0],
  ]);
  await page.keyboard.press('-');
  await page.keyboard.press('3');
  expect(await mark()).toEqual([
    [3, 2, 2],
    [0, 0, 0],
  ]);
  await page.keyboard.press('+');
  await level(page, FIRST, 'Proficient').click();
  // A 0 is how a cleared level is kept.
  expect((await mark())[0]).toEqual([0, 2, 2]);
  await expect(foot(page)).toContainText('Developing (2.0)');
  const told = page.getByRole('alert');
  await expect(told).toContainText('Score cleared');
  await told.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(mark).toEqual([
    [3, 2, 2],
    [1, 0, 0],
  ]);
  await expect(told).toHaveCount(0);
});

test('Undo goes once its score has changed again, and leaves that one alone (U4)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  const undo = page.getByRole('alert').getByRole('button', { name: 'Undo' });
  await level(page, FIRST, 'Developing').click();
  await expect(undo).toBeVisible();
  await page.keyboard.press('1');
  await expect(undo).toHaveCount(0);
  expect((await saved(page, HANNAH, RUBRIC)).scores).toEqual([1, 2, 2]);
});

/** Each level's own place in the bar, and whether its name is short. Its − and + come and go inside it. */
const levelsOf = bar =>
  bar.evaluate(bar =>
    [...bar.children].map(each => {
      const { x, y: top, width, height } = each.getBoundingClientRect();
      let y = top;
      for (let over = bar; over; over = over.parentElement) y += over.scrollTop;
      const isShort = each.querySelector('[data-name]').hasAttribute('data-short');
      return { place: [x, y, width, height].map(Math.round), isShort };
    }),
  );

for (const [work, criterion, isBeside] of [
  [CHECKLISTS, 'Scientific Inquiry', true],
  [RUBRIC, FIRST, false],
  [COMPETENCIES, 'Data Recording', false],
])
  test(`picking and pointing at a level moves nothing else on ${work}${isBeside ? ' beside the work' : ''} (L32)`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openGradebook(page, isBeside ? undefined : withNoWork);
    await openGrader(page, HANNAH, work);
    await expect(grader(page).getByRole('region', { name: 'Student Work' })).toHaveCount(isBeside ? 1 : 0);
    const bar = card(page, criterion).getByRole('group').first();
    const chosen = bar.locator('button[aria-pressed="true"]:has([data-name])');
    // Changed, a returned grade is a Draft, and says so in room the foot already had.
    const returned = await placesOutside(bar);
    await comment(page).fill('Drafted');
    const offered = foot(page).getByRole('group', { name: 'Bank', exact: true });
    // They are its rubric's own, and a piece marked on competencies has none.
    if (work !== COMPETENCIES) await expect(offered).toBeVisible();
    // Left with a press, as a teacher does. With blur() the keyboard goes nowhere, and an open Grader puts it back.
    await nameShown(page).click();
    await expect(foot(page)).toContainText('Draft');
    await expect(offered).toHaveCount(0);
    expect(await placesOutside(bar)).toEqual(expect.arrayContaining(returned));
    /** What isn't in this bar, then the bar. Which names are short may change, with their places the same (L31). */
    const all = async () => [await placesOutside(bar), (await levelsOf(bar)).map(({ place }) => place)];
    for (const width of [1440, 1024, 800, 400])
      for (const font of FONTS) {
        // Before the font, which waits a moment: a slow Mac was still laying the page out for its new width.
        await page.setViewportSize({ width, height: 900 });
        await useFont(page, font);
        await chosen.press('Enter');
        await expect(chosen).toHaveCount(0);
        // Whole in view, or pointing at it would scroll the page, and a scroll is no move.
        await bar.evaluate(each => each.scrollIntoView({ block: 'center' }));
        const before = await all();
        const isSame = async () => {
          const now = await all();
          // On a phone the chosen level takes a little from the others, for its − and +.
          if (width === 400) {
            for (const [at, place] of now[1].entries()) {
              const [x, , wide] = before[1][at];
              expect(Math.abs(place[0] - x), `${font}`).toBeLessThanOrEqual(24);
              expect(Math.abs(place[0] + place[2] - x - wide), `${font}`).toBeLessThanOrEqual(24);
              place.splice(0, 4, ...before[1][at]);
            }
          }
          expect(now, `${width} ${font}`).toEqual(before);
        };
        for (const name of [...NAMES, 'Developing']) {
          await level(page, criterion, name).hover();
          await isSame();
          await level(page, criterion, name).click();
          await expect(level(page, criterion, name)).toHaveAttribute('aria-pressed', 'true');
          await isSame();
        }
      }
  });

test('each level’s words show under it when there is room, and Level Words in ⋯ decides at any width (L8 L33 L34 T11)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  const more = grader(page).getByRole('button', { name: 'More', exact: true });
  const line = page.getByRole('menuitemcheckbox', { name: 'Level Words' });
  await expect(words(page)).toBeVisible();
  // The chosen level's are darker.
  const colour = await words(page).evaluate(each => getComputedStyle(each).color);
  await level(page, FIRST, 'Proficient').click();
  await expect(words(page)).not.toHaveCSS('color', colour);
  await expect(level(page, FIRST, 'Proficient')).toHaveAttribute('title', /^Proficient: Correctly identifies/);
  await page.setViewportSize({ width: 560, height: 900 });
  await expect(words(page)).toHaveCount(0);
  await more.click();
  await line.click();
  await expect(words(page)).toBeVisible();
  // Escape puts the menu away first, and the Grader stays.
  await page.keyboard.press('Escape');
  await expect(line).toHaveCount(0);
  await expect(more).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await more.click();
  await line.click();
  await expect(words(page)).toHaveCount(0);
  // Kept on this device, under the name the Assignments page reads (teacher/rubric-words.ts).
  expect(await page.evaluate(() => localStorage.getItem('rsg-words'))).toBe('hide');
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await expect(card(page, FIRST)).toBeVisible();
  await expect(words(page)).toHaveCount(0);
});

test('ticks set the highest level whose boxes are all ticked, and never move one picked by hand (L9–L14)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  const inquiry = card(page, 'Scientific Inquiry');
  const fold = inquiry.getByRole('button', { name: /^Checklist for/ });
  const chosen = inquiry.locator('button[aria-pressed="true"]').first();
  await expect(fold).toHaveText('3');
  await expect(chosen).toHaveText('Developing');
  const { ticked } = await saved(page, HANNAH, CHECKLISTS);
  // A click on its words.
  for (const box of ['Writes a testable question', 'Keeps other variables the same', 'Follows the safety steps'])
    await inquiry.getByText(box).click();
  await expect(chosen).toHaveText('Proficient');
  await expect(fold).toHaveText('6');
  const now = await saved(page, HANNAH, CHECKLISTS);
  expect(now.ticked).toHaveLength(ticked.length + 3);
  expect(now.scores[0]).toBe(3);
  await inquiry.getByRole('checkbox', { name: 'Follows the safety steps' }).uncheck();
  await expect(inquiry.getByRole('checkbox', { name: 'Follows the safety steps' })).toBeFocused();
  await expect(chosen).toHaveText('Developing');
  await level(page, 'Scientific Inquiry', 'Extending').click();
  await inquiry.getByText('Follows the safety steps').click();
  await expect(chosen).toHaveText('Extending');
  expect((await saved(page, HANNAH, CHECKLISTS)).scores[0]).toBe(4);
  for (const box of await inquiry.getByRole('checkbox').all()) {
    await box.setChecked(!(await box.isChecked()));
    await expect(chosen).toHaveText('Extending');
  }
  expect((await saved(page, HANNAH, CHECKLISTS)).scores[0]).toBe(4);
  await expect(grader(page)).not.toContainText('Suggested');
  await fold.click();
  await expect(inquiry.getByRole('checkbox')).toHaveCount(0);
});

/** Gives each of the class's rubrics six levels of its own. */
function withOwnLevels() {
  const rubrics = JSON.parse(localStorage.getItem('gb-rubrics-sci8'));
  const scale = [
    ['Unacceptable', 1, 0],
    ['Inadequate', 1, 1],
    ['Barely Adequate', 2, 0],
    ['Competent', 3, 0],
    ['Proficient', 3, 1],
    ['Superior', 4, 0],
  ].map(([name, level, mod], i) => ({ k: i + 1, name, level, mod }));
  rubrics.forEach(each => (each.scale = scale));
  localStorage.setItem('gb-rubrics-sci8', JSON.stringify(rubrics));
}

/** The same with the last one left out. */
function withFiveLevels() {
  const rubrics = JSON.parse(localStorage.getItem('gb-rubrics-sci8'));
  rubrics.forEach(each => each.scale.pop());
  localStorage.setItem('gb-rubrics-sci8', JSON.stringify(rubrics));
}

for (const count of [5, 6])
  test(`a rubric’s own ${count} levels keep equal columns before and after a pick, at every width`, async ({
    page,
  }) => {
    await page.evaluate(withOwnLevels);
    if (count === 5) await page.evaluate(withFiveLevels);
    await openGradebook(page);
    await openGrader(page, NOOR, RUBRIC);
    const bar = card(page, FIRST).getByRole('group').first();
    const levels = bar.getByRole('button');
    await expect(levels).toHaveCount(count);
    for (const width of [1440, 1024, 800, 400])
      for (const font of FONTS) {
        await useFont(page, font);
        await page.setViewportSize({ width, height: 900 });
        const chosen = levels.and(page.locator('[aria-pressed="true"]'));
        if (await chosen.count()) await chosen.press('Enter');
        const before = await levelsOf(bar);
        const wide = before.map(({ place }) => place[2]);
        expect(Math.max(...wide) - Math.min(...wide), `${width} ${font}`).toBeLessThanOrEqual(1);
        for (let at = 0; at < count; at += 1) {
          await levels.nth(at).click();
          await expect(levels.nth(at)).toHaveAttribute('aria-pressed', 'true');
          expect(await levelsOf(bar), `${width} ${font}, ${at + 1}`).toEqual(before);
        }
      }
  });

test('with Hide Checklists picked they start folded, and Checklist opens them (L9)', async ({ page }) => {
  await openGradebook(page, () => localStorage.setItem('rsg-checklists', 'hide'));
  await openGrader(page, HANNAH, CHECKLISTS);
  const inquiry = card(page, 'Scientific Inquiry');
  await expect(level(page, 'Scientific Inquiry', 'Developing')).toBeVisible();
  await expect(inquiry.getByRole('checkbox')).toHaveCount(0);
  await inquiry.getByRole('button', { name: /^Checklist for/ }).click();
  await expect(inquiry.getByRole('checkbox').first()).toBeVisible();
});

test('a rubric’s own six levels are numbered, say what they count as, and take no − or + (L15 L16 T5)', async ({
  page,
}) => {
  await openGradebook(page, withOwnLevels);
  await openGrader(page, NOOR, RUBRIC);
  const levels = card(page, FIRST).getByRole('group').getByRole('button');
  await expect(levels).toHaveCount(6);
  await card(page, FIRST).focus();
  await page.keyboard.press('5');
  await expect(levels.filter({ hasText: 'Proficient' })).toHaveAttribute('aria-pressed', 'true');
  await expect(levels.filter({ hasText: 'Proficient' })).toHaveAttribute('title', /counts as Proficient \+/);
  await expect(levels).toHaveCount(6);
  const { scores, signs } = await saved(page, NOOR, RUBRIC);
  expect([scores[0], signs[0]]).toEqual([3, 1]);
  // On a phone's width too, nothing runs out of its button. By where each part is: Firefox's scrollWidth has the button's
  // padding in it as well.
  await page.setViewportSize({ width: 400, height: 900 });
  for (const font of FONTS) {
    await useFont(page, font);
    const out = () =>
      levels.evaluateAll(all => {
        const isOut = each => {
          const { left, right } = each.getBoundingClientRect();
          const parts = [...each.children].map(part => part.getBoundingClientRect());
          return parts.some(part => part.left < left - 1 || part.right > right + 1);
        };
        return all.filter(isOut).length;
      });
    await expect.poll(out, font).toBe(0);
  }
});

test('the words show on a rubric 560 px wide, and not on one a pixel narrower (L33)', async ({ page }) => {
  await openGradebook(page, withNoWork);
  await openGrader(page, HANNAH, RUBRIC);
  const wide = async () => (await card(page, FIRST).boundingBox()).width;
  await page.setViewportSize({ width: 700, height: 900 });
  const around = 700 - (await wide());
  await page.setViewportSize({ width: 560 + around, height: 900 });
  await expect.poll(wide).toBe(560);
  await expect(words(page)).toBeVisible();
  await page.setViewportSize({ width: 559 + around, height: 900 });
  await expect(words(page)).toHaveCount(0);
  expect(await wide()).toBe(559);
});

test('a competency and a single-point standard say Not Scored until a level is picked (L1 L21 L23, L18 in part)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, COMPETENCIES);
  await expect(grader(page).getByRole('heading', { name: 'Competencies' })).toBeVisible();
  const recording = card(page, 'Data Recording');
  await expect(recording.getByLabel('Comment on Data Recording')).toBeEditable();
  await expect(recording).toContainText('Comment (Optional)');
  await expect(recording).toContainText('PC3');
  await expect(recording).toContainText('Observe, measure, and record data');
  const none = recording.getByText('Not Scored');
  await expect(none).toBeHidden();
  await level(page, 'Data Recording', 'Proficient').click();
  await expect(none).toBeVisible();
  await page.keyboard.press('2');
  await expect(none).toBeHidden();
  expect((await saved(page, HANNAH, COMPETENCIES)).scores).toContain(2);
  await page.keyboard.press('Escape');
  await openGrader(page, HANNAH, SINGLE_POINT);
  await expect(card(page, 'Hypothesis & Method')).toContainText(/Proficient Standard.*States a testable hypothesis/);
});

/** Every label with a part that can't be seen. */
const cutIn = page =>
  grader(page).evaluate(page =>
    [...page.querySelectorAll('header button, header p, h2, h3, footer *, label, [data-name]:not([data-short])')]
      .filter(each => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).display !== 'inline')
      .filter(each => each.clientWidth > 1)
      .map(each => each.textContent),
  );

/** Which names aren't clear of their button's edges and of − and +. */
const namesOut = page =>
  grader(page).evaluate(page =>
    [...page.querySelectorAll('[data-name]')].flatMap(name => {
      const [words, button] = [name.getBoundingClientRect(), name.parentElement.getBoundingClientRect()];
      const isIn = words.width > 0 && words.left >= button.left && words.right <= button.right;
      return isIn && name.scrollWidth <= name.clientWidth + 1 ? [] : [name.textContent];
    }),
  );

test('the levels not chosen shorten together before one is cut, and boxes become rows on a narrow rubric (L11 L31 B23 B24)', async ({
  page,
}) => {
  await openGradebook(page, withNoWork);
  await openGrader(page, HANNAH, CHECKLISTS);
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toHaveCount(0);
  const shown = () =>
    card(page, 'Scientific Inquiry').evaluate(card =>
      [...card.querySelectorAll('[data-name]')].map(each => each.hasAttribute('data-short')),
    );
  for (const [width, font, short] of [
    [1440, 'page', [false, false, false, false]],
    [1024, 'wide', [false, false, false, false]],
    // Only the chosen one, Developing: it has − and + beside it.
    [620, 'page', [false, true, false, false]],
    [400, 'wide', [true, true, true, true]],
  ]) {
    await useFont(page, font);
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(shown, `${width} ${font}`).toEqual(short);
    expect(await cutIn(page), `${width} ${font}`).toEqual([]);
    // Whichever is chosen: its name keeps clear of its − and +, and of its button's edges.
    for (const name of NAMES.toReversed()) {
      const pick = level(page, 'Scientific Inquiry', name);
      if ((await pick.getAttribute('aria-pressed')) === 'false') await pick.click();
      await expect.poll(() => namesOut(page), `${name} ${width} ${font}`).toEqual([]);
    }
    await level(page, 'Scientific Inquiry', 'Developing').click();
  }
  const boxes = await card(page, 'Scientific Inquiry').getByRole('checkbox').all();
  const lefts = await Promise.all(boxes.map(async each => Math.round((await each.boundingBox()).x)));
  expect(new Set(lefts).size).toBe(1);
});

for (const [width, says, short] of [
  // At 1440 the longest has under a pixel to spare.
  [1600, 'every name is whole', () => false],
  [1024, 'only the chosen name is short', isChosen => isChosen],
  [400, 'every name is short', () => true],
])
  test(`beside the work at ${width} px, ${says}, whichever level is chosen (L31)`, async ({ page }) => {
    await openGradebook(page);
    await openGrader(page, HANNAH, CHECKLISTS);
    await page.setViewportSize({ width, height: 900 });
    await expect(grader(page).getByRole('region', { name: 'Student Work' })).toBeVisible();
    const inquiry = card(page, 'Scientific Inquiry');
    for (const name of NAMES) {
      const button = level(page, 'Scientific Inquiry', name);
      if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      const areShort = () =>
        inquiry
          .locator('[data-name]')
          .evaluateAll(all => all.map(each => [each.textContent, each.hasAttribute('data-short')]));
      await expect.poll(areShort, `${name} chosen`).toEqual(NAMES.map(each => [each, short(each === name)]));
      expect(await cutIn(page), `${name} chosen`).toEqual([]);
    }
  });

test('beside the work at 960 px, the others are short only when one of their own names doesn’t fit (L31)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  await page.setViewportSize({ width: 960, height: 900 });
  const names = card(page, 'Scientific Inquiry').locator('[data-name]');
  const areShort = () => names.evaluateAll(all => all.map(each => each.hasAttribute('data-short')));
  // Developing is the longest: chosen, the rest fit whole.
  for (const [name, short] of [
    ['Emerging', [true, true, true, true]],
    ['Developing', [false, true, false, false]],
  ]) {
    await level(page, 'Scientific Inquiry', name).click();
    await expect(level(page, 'Scientific Inquiry', name)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(areShort, `${name} chosen`).toEqual(short);
    expect(await cutIn(page), `${name} chosen`).toEqual([]);
  }
});

test('at 400 px every name is inside its own button, whichever level is chosen (L31 L32)', async ({ page }) => {
  await openGradebook(page, withNoWork);
  await openGrader(page, HANNAH, CHECKLISTS);
  await page.setViewportSize({ width: 400, height: 900 });
  const first = card(page, 'Scientific Inquiry');
  for (const font of FONTS) {
    await useFont(page, font);
    const { height } = await first.boundingBox();
    for (const name of NAMES) {
      const button = level(page, 'Scientific Inquiry', name);
      if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => namesOut(page), `${name}, ${font}`).toEqual([]);
      expect((await first.boundingBox()).height).toBe(height);
      const isShort = await first
        .locator('[data-name]')
        .evaluateAll(all => all.map(each => each.hasAttribute('data-short')));
      expect(isShort, `${name}, ${font}`).toEqual([true, true, true, true]);
    }
  }
});

test('nothing is cut beside the student’s work, in either font (E5 in part)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toBeVisible();
  for (const font of ['page', 'wide']) {
    await useFont(page, font);
    for (const width of [744, 820, 1024, 1194, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => cutIn(page), `${width} ${font}`).toEqual([]);
    }
  }
});

test('beside the work, a level’s name is whole wherever today’s is (L11)', async ({ page, context }) => {
  // Today's Grader on the same class: which names are whole, for each level chosen in turn.
  const today = await context.newPage();
  await today.goto('/login.html?demo=1');
  await today.waitForFunction(() => window.PageAssignments && getStudents('sci8').length > 0);
  await today.evaluate(who => {
    const { id } = getStudents('sci8').find(each => `${each.firstName} ${each.lastName}` === who);
    PageAssignments.openGrader('sci8', 'sci8a4', id);
  }, HANNAH);
  const todays = today.locator('#grader-overlay .grdl-seg').first();
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toBeVisible();
  // In the wide font today's are whole and these are short: with its − and + Developing needs 155 px, and a level has 138.
  for (const one of [page, today]) await one.setViewportSize({ width: 1440, height: 900 });
  for (const [at, name] of NAMES.entries()) {
    await todays.locator('button[data-level]').nth(at).click();
    await level(page, 'Scientific Inquiry', name).click();
    const whole = async () => (await todays.innerText()).split(/\s+/).filter(word => NAMES.includes(word));
    const ours = () =>
      card(page, 'Scientific Inquiry')
        .locator('[data-name]:not([data-short])')
        .evaluateAll(all => all.filter(each => each.scrollWidth <= each.clientWidth + 1).map(each => each.textContent));
    await expect.poll(whole, 'today’s').not.toEqual([]);
    const wanted = await whole();
    await expect.poll(ours, `${name} chosen`).toEqual(expect.arrayContaining(wanted));
  }
});

test('Complete and Incomplete save 1 and 0, and a second click clears it (L25 L26)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, COMPLETE);
  const mark = async () => (await saved(page, HANNAH, COMPLETE)).scores;
  const button = name => grader(page).getByRole('button', { name, exact: true });
  await button('Incomplete').click();
  await expect(foot(page)).toContainText('Incomplete');
  expect(await mark()).toEqual([0]);
  await button('Complete').click();
  expect(await mark()).toEqual([1]);
  await button('Complete').click();
  await expect(foot(page)).toContainText('Not Graded');
  expect((await mark()).filter(each => each !== null)).toEqual([]);
});

test('ticks on a rubric with its own levels give the column they fill, and save what it counts as (L17)', async ({
  page,
}) => {
  await openGradebook(page, withOwnLevels);
  await openGrader(page, HANNAH, CHECKLISTS);
  const inquiry = card(page, 'Scientific Inquiry');
  for (const words of ['Writes a testable question', 'Keeps other variables the same', 'Follows the safety steps'])
    await inquiry.getByRole('checkbox', { name: words }).check();
  await expect(inquiry.getByRole('button', { name: 'Barely Adequate' })).toHaveAttribute('aria-pressed', 'true');
  const { scores, signs } = await saved(page, HANNAH, CHECKLISTS);
  expect([scores[0], signs[0]]).toEqual([2, 0]);
});

test('work with no competency has one card, Overall, and no comment but the Overall Comment (L22)', async ({
  page,
}) => {
  await openGradebook(page, () => {
    const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    Object.assign(
      works.find(each => each.title === 'Mid-Year Lab Skills Check'),
      { tagIds: [] },
    );
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
    // Nothing given to a competency before it lost them.
    localStorage.setItem('gb-scores-sci8', '{}');
  });
  await openGrader(page, HANNAH, COMPETENCIES);
  await expect(grader(page).locator('[data-keys="card"]')).toHaveCount(1);
  await expect(card(page, 'Overall')).toBeFocused();
  await expect(grader(page).getByRole('textbox')).toHaveCount(1);
  await page.keyboard.press('4');
  await expect(foot(page)).toContainText('Extending (4.0)');
});

test('a standard’s levels stay in their own half, clear of its words, from 1024 px (L20)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, SINGLE_POINT);
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const font of ['usual', 'wide']) {
    if (font === 'wide') await useFont(page, font);
    for (const each of await grader(page).locator('[data-keys="card"]').all()) {
      const box = await each.boundingBox();
      const levels = await each.getByRole('group', { name: 'Level' }).boundingBox();
      const words = await each.locator('p').last().boundingBox();
      expect(levels.x, font).toBeGreaterThanOrEqual(words.x + words.width);
      expect(levels.x + levels.width, font).toBeLessThanOrEqual(box.x + box.width);
    }
  }
});
