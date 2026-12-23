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
  openGrader,
  openGradebook,
  saved,
  sign,
} from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

test.beforeEach(({ page }) => openDemo(page));

const FIRST = 'Variable Identification';
const words = page => grader(page).getByText('Correctly identifies independent, dependent, and controlled variables');
/** Where everything on the page sits, but what a pick draws: − and +, and the words with Undo. */
const places = page =>
  grader(page).evaluate(page =>
    [...page.querySelectorAll('h2, h3, p, label, textarea, button')]
      .filter(each => !/^(Low|High) /.test(each.ariaLabel ?? '') && !each.closest('[role=alert]'))
      .map(each => {
        const { x, y, height } = each.getBoundingClientRect();
        return `${each.tagName} ${Math.round(x)} ${Math.round(y)} ${Math.round(height)}`;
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

for (const [work, criterion] of [
  [RUBRIC, FIRST],
  [COMPETENCIES, 'Data Recording'],
])
  test(`picking and pointing at a level moves nothing else on ${work} (L32)`, async ({ page }) => {
    await openGradebook(page);
    await openGrader(page, HANNAH, work);
    // Changed, a returned grade is a Draft, and says so in room the foot already had.
    const returned = await places(page);
    await comment(page).fill('Drafted');
    await comment(page).blur();
    await expect(foot(page)).toContainText('Draft');
    expect(await places(page)).toEqual(expect.arrayContaining(returned));
    for (const font of FONTS) {
      await useFont(page, font);
      const before = await places(page);
      await level(page, criterion, 'Extending').click();
      await level(page, criterion, 'Emerging').hover();
      expect(await places(page)).toEqual(before);
      await level(page, criterion, 'Extending').click();
      expect(await places(page)).toEqual(before);
      await level(page, criterion, 'Proficient').click();
    }
  });

test('each level’s words show under it when there is room, and Level Words in ⋯ decides at any width (L8 L33 L34 T11)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  const more = grader(page).getByRole('button', { name: 'More' });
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
});

test('the words show on a rubric 560 px wide, and not on one a pixel narrower (L33)', async ({ page }) => {
  await openGradebook(page);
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

test('level names shorten together before one is cut, and boxes become rows on a narrow rubric (L11 L31 B23 B24)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, CHECKLISTS);
  const shown = () =>
    card(page, 'Scientific Inquiry').evaluate(card =>
      [...card.querySelectorAll('[data-name]')].map(each => each.hasAttribute('data-short')),
    );
  for (const [width, font, short] of [
    [1440, 'page', [false, false, false, false]],
    [1024, 'wide', [false, false, false, false]],
    [620, 'page', [false, true, false, false]],
    [400, 'wide', [true, true, true, true]],
  ]) {
    await useFont(page, font);
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(shown, `${width} ${font}`).toEqual(short);
    const cut = await grader(page).evaluate(page =>
      [...page.querySelectorAll('header button, header p, h2, h3, footer *, label, [data-name]:not([data-short])')]
        .filter(each => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).display !== 'inline')
        .filter(each => each.clientWidth > 1)
        .map(each => each.textContent),
    );
    expect(cut, `${width} ${font}`).toEqual([]);
    // The chosen level's name, short or whole, keeps clear of its − and +, and of its left edge.
    for (const name of ['Emerging', 'Proficient', 'Extending', 'Developing']) {
      const pick = level(page, 'Scientific Inquiry', name);
      if ((await pick.getAttribute('aria-pressed')) === 'false') await pick.click();
      const room = await pick.evaluate(button => {
        const name = button.querySelector('[data-name]');
        const { left, width } = name.getBoundingClientRect();
        const probe = name.cloneNode();
        probe.textContent = name.hasAttribute('data-short') ? name.dataset.name : name.textContent;
        probe.style.cssText = 'position:absolute;width:max-content;overflow:visible';
        probe.removeAttribute('data-short');
        button.append(probe);
        const half = probe.offsetWidth / 2;
        probe.remove();
        const signs = button.nextElementSibling.getBoundingClientRect();
        return [left + width / 2 - half - button.getBoundingClientRect().left, signs.left - left - width / 2 - half];
      });
      expect.soft(Math.min(...room), `${name} ${width} ${font} ${room}`).toBeGreaterThanOrEqual(0);
    }
  }
  const boxes = await card(page, 'Scientific Inquiry').getByRole('checkbox').all();
  const lefts = await Promise.all(boxes.map(async each => Math.round((await each.boundingBox()).x)));
  expect(new Set(lefts).size).toBe(1);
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
