// The rebuilt Grader's keys, Undo and Redo, and work graded by group, in Demo Mode.
// Each test names the lines of grader-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  CHECKLISTS,
  GROUP,
  NOOR,
  POINTS,
  RUBRIC,
  card,
  cell,
  comment,
  grader,
  grid,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  scoreBox,
  status,
  step,
  withNoWork,
} from './new-grader.js';

const FIRST = 'Variable Identification';
const scores = async (page, who) => (await saved(page, who, RUBRIC)).scores;

test.beforeEach(({ page }) => openDemo(page));

test('⌘Z, ⇧⌘Z and Ctrl+Y take back and do again one change, wherever the keyboard is, and never one behind the Grader (U3, U5)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await level(page, FIRST, 'Emerging').click();
  await level(page, FIRST, 'Extending').click();
  await page.keyboard.press('Escape');
  await openGrader(page, NOOR, RUBRIC);
  await level(page, FIRST, 'Emerging').click();
  await level(page, FIRST, 'Developing').click();
  // Nothing in the Grader has the keyboard: the Gradebook behind must not answer too.
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => scores(page, NOOR)).toEqual([1, 4, 4]);
  expect(await scores(page, CECE)).toEqual([4, 3, 3]);
  await page.keyboard.press('Control+y');
  await expect.poll(() => scores(page, NOOR)).toEqual([2, 4, 4]);
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('ControlOrMeta+z');
  }
  await expect.poll(() => scores(page, NOOR)).toEqual([4, 4, 4]);
  expect(await scores(page, CECE)).toEqual([4, 3, 3]);
});

test('⌘Z in a comment changed again takes back only the new words, then nothing behind the Grader (U5)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await status(page, 'Late').click();
  await page.keyboard.press('Escape');
  await openGrader(page, CECE, RUBRIC);
  await comment(page).fill('First');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await openGrader(page, CECE, RUBRIC);
  await comment(page).fill('First and second');
  await card(page, FIRST).focus();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('ControlOrMeta+z');
    await expect(comment(page)).toHaveValue('First');
  }
  expect((await saved(page, CECE, RUBRIC)).note).toBe('First');
  expect((await saved(page, CECE, POINTS)).status).toBe('LATE');
});

test('after it closes, ⌘Z on the Gradebook reaches what was done in it and before it (U5)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await level(page, FIRST, 'Emerging').click();
  await page.keyboard.press('Escape');
  await openGrader(page, NOOR, RUBRIC);
  await level(page, FIRST, 'Developing').click();
  await page.keyboard.press('Escape');
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => scores(page, NOOR)).toEqual([4, 4, 4]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => scores(page, CECE)).toEqual([3, 3, 3]);
  await expect(await cell(page, CECE, RUBRIC)).toHaveAttribute('aria-selected', 'true');
});

test('⌘Z puts back points, a status and a comment, and shows whose it was (U5)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  const kept = async who => {
    const { scores: points, status: is, note } = await saved(page, who, POINTS);
    return [points[0], is, note];
  };
  await page.keyboard.type('5');
  await comment(page).fill('Check question 4');
  await status(page, 'Late').click();
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(NOOR);
  expect(await kept(CECE)).toEqual([5, 'LATE', 'Check question 4']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(nameShown(page)).toHaveText(CECE);
  await expect.poll(() => kept(CECE)).toEqual([5, null, 'Check question 4']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => kept(CECE)).toEqual([5, null, '']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => kept(CECE)).toEqual([8, null, '']);
});

test('the arrows go to the next student and the next criterion, but not from a checklist box (T1 T7 C13)', async ({
  page,
}) => {
  await openGradebook(page, withNoWork);
  await openGrader(page, CECE, CHECKLISTS);
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(card(page, 'Scientific Inquiry')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(card(page, 'Communication')).toBeFocused();
  await expect(card(page, 'Communication')).toBeInViewport({ ratio: 0.9 });
  await page.evaluate(() => {
    const { animate } = Element.prototype;
    Element.prototype.animate = function (frames, options) {
      window.__faded = [frames[0].opacity, frames[1].opacity, options.duration, this.contains(document.activeElement)];
      return animate.call(this, frames, options);
    };
  });
  await page.keyboard.press('ArrowRight');
  await expect(nameShown(page)).toHaveText(NOOR);
  expect(await page.evaluate(() => window.__faded)).toEqual([0, 1, 150, true]);
  // The next student opens at the top, and the same criterion keeps the keyboard.
  await expect(card(page, 'Scientific Inquiry')).toBeInViewport({ ratio: 0.9 });
  await expect(card(page, 'Communication')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(card(page, 'Data & Analysis')).toBeFocused();
  await card(page, 'Data & Analysis').getByRole('checkbox').first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(nameShown(page)).toHaveText(NOOR);
});

test('a student still with a group opens the group, and a level goes to every member (P1 P2 P3 C16)', async ({
  page,
}) => {
  await openGradebook(page);
  await (await cell(page, NOOR, GROUP)).click();
  await expect(nameShown(page)).toHaveText(/Group|Noor/);
  await expect(nameShown(page)).not.toHaveText(NOOR);
  await expect(grader(page).getByRole('button', { name: /^(Previous|Next)$/ })).toHaveCount(2);
  await expect(grader(page).getByRole('group', { name: 'Status', exact: true })).toHaveCount(0);
  await card(page, 'Research Quality').focus();
  await page.keyboard.press('2');
  await comment(page).fill('Shared the reading well');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  for (const who of [NOOR, 'Mateo Cruz']) {
    const { scores: levels, note } = await saved(page, who, GROUP);
    expect([levels[0], note]).toEqual([2, 'Shared the reading well']);
  }
  await expect(await cell(page, NOOR, GROUP)).toHaveAttribute('aria-selected', 'true');
});

test('a pair stays open when the one it was opened on keeps their own grade, which no press changes (P1 P2 A16)', async ({
  page,
}) => {
  const [SAM, LIAM, PAIR] = ['Sam Blackwood', 'Liam Chen', 'Plate Tectonics Presentation'];
  await openGradebook(page, () => {
    const [works, students, scores] = ['assessments', 'students', 'scores'].map(key =>
      JSON.parse(localStorage.getItem(`gb-${key}-sci8`)),
    );
    const pair = ['Sam', 'Liam'].map(name => students.find(each => each.firstName === name).id);
    const work = works.find(each => each.title === 'Plate Tectonics Presentation');
    Object.assign(work, { collaboration: 'pair', pairs: [pair] });
    scores[pair[0]] = scores[pair[0]].filter(each => each.assessmentId !== work.id);
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  const own = await saved(page, LIAM, PAIR);
  expect((await saved(page, SAM, PAIR)).scores).toEqual([]);
  await (await cell(page, LIAM, PAIR)).click();
  await expect(nameShown(page)).toHaveText('Pair 1');
  const cards = grader(page).locator('[data-keys="card"]');
  for (const at of [0, 1]) {
    await cards
      .nth(at)
      .getByRole('button', { name: /^Emerging/ })
      .click();
    await expect(nameShown(page)).toHaveText('Pair 1');
  }
  expect((await saved(page, SAM, PAIR)).scores).toEqual([1, 1]);
  expect(await saved(page, LIAM, PAIR)).toEqual(own);
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(await cell(page, SAM, PAIR)).toHaveAttribute('aria-selected', 'true');
});

for (const [what, work] of [
  ['ticks', CHECKLISTS],
  ['points', POINTS],
])
  test(`a group’s ${what} go to every member (P2)`, async ({ page }) => {
    await openGradebook(page);
    // The group's work, graded as `work` is.
    await page.evaluate(
      ([group, like]) => {
        const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
        const { rubricId, scoreMode, maxPoints } = works.find(each => each.title === like);
        Object.assign(
          works.find(each => each.title === group),
          { rubricId, scoreMode, maxPoints },
        );
        localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
      },
      [GROUP, work],
    );
    await openGradebook(page);
    await (await cell(page, NOOR, GROUP)).click();
    if (what === 'ticks') await grader(page).getByRole('checkbox').first().check();
    else await scoreBox(page).fill('7');
    await grader(page).getByRole('button', { name: 'Done' }).click();
    await expect(grader(page)).toHaveCount(0);
    const [noor, mateo] = [await saved(page, NOOR, GROUP), await saved(page, 'Mateo Cruz', GROUP)];
    if (what === 'ticks') expect(noor.ticked).toHaveLength(1);
    else expect(new Set(noor.scores)).toEqual(new Set([7]));
    expect(mateo).toEqual(noor);
  });

test('Escape from a box and Undo on the message both go back to the card, so a level can be given at once (T10 U3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  await comment(page).fill('Clear plan');
  await page.keyboard.press('Escape');
  await expect(card(page, FIRST)).toBeFocused();
  await card(page, 'Procedure & Safety').focus();
  await comment(page).focus();
  await page.keyboard.press('Escape');
  await expect(card(page, 'Procedure & Safety')).toBeFocused();
  const was = await scores(page, CECE);
  await page.keyboard.press(`${was[1]}`);
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(card(page, 'Procedure & Safety')).toBeFocused();
  expect(await scores(page, CECE)).toEqual(was);
});

test('a key held down gives no grade, no − or +, no status and no next student (T3 T5 T6)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, RUBRIC);
  const was = await saved(page, CECE, RUBRIC);
  /** Down once elsewhere, so what the part hears is only the key repeating. */
  const hold = async (key, part) => {
    await grader(page).evaluate(dialog => dialog.focus());
    await page.keyboard.down(key);
    await part.focus();
    await page.keyboard.down(key);
    await page.keyboard.up(key);
  };
  for (const key of ['1', '+', '-']) await hold(key, card(page, FIRST));
  await hold('Enter', level(page, FIRST, 'Emerging'));
  await hold('Enter', status(page, 'Missing'));
  expect(await saved(page, CECE, RUBRIC)).toEqual(was);
  await hold('Enter', step(page, 'Next'));
  await expect(nameShown(page)).toHaveText(CECE);
});
