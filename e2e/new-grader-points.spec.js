// The Score box and a reading benchmark's numbers in the rebuilt Grader, in Demo Mode. What counts is what was saved, and
// for whom. Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  BENCHMARK,
  CECE,
  COMPLETE,
  HANNAH,
  NOOR,
  POINTS,
  RUBRIC,
  cell,
  comment,
  foot,
  grader,
  nameShown,
  openGrader,
  openGradebook,
  saved,
  scoreBox,
  status,
  step,
  withBenchmark,
  withNoWork,
} from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true });

test.beforeEach(({ page }) => openDemo(page));

const WHO = [CECE, NOOR, HANNAH];
const scores = page => Promise.all(WHO.map(async who => (await saved(page, who, POINTS)).scores[0] ?? null));
/** What is selected in the Score box, which is where the next key goes. */
const selected = page =>
  scoreBox(page).evaluate(
    box => box === document.activeElement && box.value.slice(box.selectionStart, box.selectionEnd),
  );

test('it opens with the score selected, and Return saves and goes to the next student’s (C11 C12 C14 L35 L37 L42 T3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  expect(await scores(page)).toEqual([8, 10, 8]);
  await expect.poll(() => selected(page)).toBe('8');
  await expect(grader(page)).toContainText('/ 10');
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect.poll(() => selected(page)).toBe('10');
  expect(await scores(page)).toEqual([5, 10, 8]);
  // Stepping saves what was typed for the student it was typed for, by mouse too.
  await page.keyboard.type('6,55');
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await expect(scoreBox(page)).toHaveValue('8');
  expect(await scores(page)).toEqual([5, 6.55, 8]);
  await page.keyboard.press('ArrowLeft');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect(foot(page)).toContainText('6.55 of 10');
  // Blank clears it, and 0 is a score.
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(HANNAH);
  await page.keyboard.type('0');
  await page.keyboard.press('Tab');
  await expect(comment(page)).toBeFocused();
  await expect(grader(page)).toContainText('0%');
  expect(await scores(page)).toEqual([5, null, 0]);
});

test('a slip saves nothing, extra credit stops at twice the total, and the words name the student (L39 L40 L41 T2 T4)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(NOOR);
  await expect(page.getByRole('alert')).toContainText('Cece: 45 was not saved');
  await page.keyboard.type('abc');
  // Typed in, the arrows move the cursor.
  await page.keyboard.press('ArrowLeft');
  await expect(nameShown(page)).toHaveText(NOOR);
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(HANNAH);
  expect(await scores(page)).toEqual([8, 10, 8]);
  await page.keyboard.type('3');
  await page.keyboard.press('Escape');
  await expect(scoreBox(page)).toHaveValue('8');
  expect(await scores(page)).toEqual([8, 10, 8]);
  await scoreBox(page).fill('20');
  await scoreBox(page).press('Tab');
  await expect(foot(page)).toContainText('20 of 10');
  expect(await scores(page)).toEqual([8, 10, 20]);
});

test('a score refused as the Grader closes is still said, over the Gradebook (A14 L39)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Cece: 45 was not saved');
  expect(await scores(page)).toEqual([8, 10, 8]);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('4');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(await cell(page, CECE, POINTS)).toHaveText('4');
  expect(await scores(page)).toEqual([4, 10, 8]);
});

test('a message is said once, whether the Grader is open or not, and the Gradebook’s next one takes its place (L39 U3)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('45');
  await step(page, 'Next').click();
  const message = page.getByRole('alert');
  await expect(message).toContainText('45 was not saved');
  await step(page, 'Previous').click();
  const first = await message.elementHandle();
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  // The same one: not read again, and its time not started again.
  expect(await message.evaluate((now, was) => now === was, first)).toBe(true);
  await (await cell(page, CECE, POINTS)).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Clear Score' }).click();
  await expect(message).toHaveText(/Score cleared for/);
});

test('a click on Late straight after typing saves both, and Missing off gives the box back (M2 M3 M4 M7 M8)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('7');
  await status(page, 'Late').click();
  await expect(status(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: 'LATE' });
  await expect(scoreBox(page)).toBeEnabled();
  await status(page, 'Missing').click();
  await expect(scoreBox(page)).toBeDisabled();
  await expect(foot(page)).toContainText('Missing · 7 of 10');
  await expect(comment(page)).toBeEditable();
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: 'NS' });
  // A double press would count once, so not at once.
  await page.waitForTimeout(400);
  await status(page, 'Missing').click();
  await expect(scoreBox(page)).toBeEnabled();
  expect(await saved(page, CECE, POINTS)).toMatchObject({ scores: [7], status: null });
});

test('a reading benchmark keeps each window’s own numbers, and has no comment (L2 L44–L49)', async ({ page }) => {
  await openGradebook(page, withBenchmark);
  await openGrader(page, CECE, BENCHMARK);
  const box = name => grader(page).getByRole('textbox', { name, exact: true });
  const window = name => grader(page).getByRole('button', { name });
  await expect(box('Words correct')).toBeFocused();
  await expect(grader(page)).toContainText('Doesn’t count toward grades');
  await expect(status(page, 'Late')).toHaveCount(0);
  await expect(comment(page)).toHaveCount(0);
  await window('Beginning of Year').click();
  await box('Words correct').fill('140.7');
  await box('Words correct').press('Tab');
  await expect(box('Errors')).toBeFocused();
  await page.keyboard.type('4');
  await window('End of Year').click();
  await expect(box('Words correct')).toHaveValue('');
  await box('Words correct').fill('90');
  await step(page, 'Next').click();
  await expect(box('Words correct')).toHaveValue('');
  await step(page, 'Previous').click();
  // The window picked by hand stays.
  await expect(box('Words correct')).toHaveValue('90');
  await window('Beginning of Year').click();
  await expect(box('Words correct')).toHaveValue('140');
  await expect(box('Errors')).toHaveValue('4');
  await expect(grader(page).getByRole('region', { name: 'Oral Reading Fluency' })).toContainText('Accuracy97.2%');
  await expect(foot(page)).toContainText('ORF');
  await expect(foot(page)).not.toContainText('Grade');
});

test('Tab from a new score saves it and goes to the Overall Comment (T17)', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, CECE, POINTS);
  await page.keyboard.type('6');
  await page.keyboard.press('Tab');
  await expect(comment(page)).toBeFocused();
  expect((await saved(page, CECE, POINTS)).scores).toEqual([6]);
});

/** The window's height, and the page's. */
const heights = page =>
  grader(page).evaluate(each => ({ window: innerHeight - 24, page: each.getBoundingClientRect().height }));
/** Nothing in it scrolls, and none of it stands empty. */
const fitsItsWork = page =>
  foot(page).evaluate(each => {
    const work = [...each.parentElement.children].find(part => getComputedStyle(part).overflowY === 'auto');
    const under = work.getBoundingClientRect().bottom - work.lastElementChild.getBoundingClientRect().bottom;
    return work.scrollHeight === work.clientHeight && under <= 17;
  });

/** For `openGradebook`: Hannah's work is in for POINTS and COMPLETE, and nobody else's. */
function withWorkFor() {
  const work = JSON.parse(localStorage.getItem('gb-student-work-sci8'));
  const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
  const { id: hers } = students.find(({ lastName }) => lastName === 'Berg');
  for (const id of ['sci8q12', 'sci8a13'])
    work.submissions.push({
      ...work.submissions[0],
      id: `demo-sub-${id}`,
      assessment_id: id,
      enrollment_id: hers,
      demo_added: true,
    });
  localStorage.setItem('gb-student-work-sci8', JSON.stringify(work));
}

for (const [work, change] of [
  [BENCHMARK, withBenchmark],
  [POINTS, undefined],
  [COMPLETE, undefined],
])
  test(`with no work beside it the page is as tall as what is in it, and no taller than the window, on ${work}`, async ({
    page,
  }) => {
    await openGradebook(page, change);
    await openGrader(page, CECE, work);
    await page.setViewportSize({ width: 1280, height: 900 });
    const tall = await heights(page);
    expect(tall.page).toBeLessThan(tall.window);
    expect(await fitsItsWork(page)).toBe(true);
    await page.setViewportSize({ width: 1280, height: 280 });
    const low = await heights(page);
    expect(low.page).toBe(low.window);
  });

for (const work of [POINTS, COMPLETE])
  test(`with work to show it fills the window, for students with nothing in too, on ${work}`, async ({ page }) => {
    await openGradebook(page, withWorkFor);
    await openGrader(page, CECE, work);
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const who of [CECE, NOOR]) {
      await expect(nameShown(page)).toHaveText(who);
      const side = grader(page).getByRole('region', { name: 'Student Work' });
      await expect(side).toBeVisible();
      await expect(side.getByRole('figure')).toHaveCount(0);
      const { window, page: tall } = await heights(page);
      expect(tall).toBe(window);
      await step(page, 'Next').click();
    }
  });

/** For `openGradebook`: POINTS counts twice, with a total that makes the longest words. */
function withLargeTotal() {
  const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
  Object.assign(
    works.find(({ title }) => title === 'Data Reading Quiz'),
    { weight: 2, maxPoints: 500 },
  );
  localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
}

// 924 is the narrowest window where the score is beside its hint.
for (const [width, change] of [
  ...[400, 768, 924, 961, 1280].map(width => [width, undefined]),
  ...[1440, 1700].map(width => [width, withWorkFor]),
])
  test(`the Score card is as tall whatever the score comes to, ${width} wide${change ? ' beside the work' : ''}`, async ({
    page,
  }) => {
    if (change) await page.evaluate(change);
    await openGradebook(page, withLargeTotal);
    await openGrader(page, CECE, POINTS);
    await expect(grader(page).getByRole('region', { name: 'Student Work' })).toHaveCount(change ? 1 : 0);
    await page.setViewportSize({ width, height: 900 });
    const height = () =>
      grader(page)
        .getByRole('heading', { name: 'Score', exact: true })
        .evaluate(each => each.parentElement.parentElement.getBoundingClientRect().height);
    const show = async score => {
      await scoreBox(page).fill(score);
      await scoreBox(page).press('Tab');
    };
    for (const font of FONTS) {
      await useFont(page, font);
      await show('');
      await expect(grader(page)).not.toContainText('%');
      const none = await height();
      await show('5');
      await expect(grader(page)).toContainText('= 10 / 1000');
      expect(await height(), `5, ${font}`).toBe(none);
      await show('387.75');
      await expect(grader(page)).toContainText('= 775.5 / 1000');
      expect(await height(), `387.75, ${font}`).toBe(none);
    }
  });

test('levels with no work to show fill the window', async ({ page }) => {
  await openGradebook(page, withNoWork);
  await openGrader(page, CECE, RUBRIC);
  await page.setViewportSize({ width: 1280, height: 1400 });
  const { window, page: tall } = await heights(page);
  expect(tall).toBe(window);
});

/** For `openGradebook`: on POINTS, which counts twice, and on COMPLETE, Noor and Mateo are a group. Hannah's name is long everywhere. */
function withLongAndGroup() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const students = read('gb-students-sci8');
  const idOf = last => students.find(each => each.lastName === last).id;
  Object.assign(
    students.find(each => each.lastName === 'Berg'),
    { firstName: 'Hannah-Alexandrina', preferred: '' },
  );
  localStorage.setItem('gb-students-sci8', JSON.stringify(students));
  const works = read('gb-assessments-sci8');
  for (const title of ['Data Reading Quiz', 'Periodic Table Scavenger Hunt'])
    Object.assign(
      works.find(each => each.title === title),
      { weight: 2, collaboration: 'group', groups: [[idOf('Al-Rashid'), idOf('Cruz')]] },
    );
  works.find(each => each.title === 'Scientific Method Quiz').scoreMode = 'dibels';
  localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
}
const LONG = 'Hannah-Alexandrina Berg';
const SIZES = [[1280, 'page'], [768, 'page'], ...FONTS.map(font => [400, font])];

/** Each grades the student on the page, with something new. '' is no grade. */
const GRADES = {
  [POINTS]: async (page, score) => {
    await scoreBox(page).fill(score);
    await scoreBox(page).press('Tab');
  },
  [COMPLETE]: (page, score) =>
    grader(page).getByRole('group', { name: 'Mark' }).getByRole('button', { pressed: !score }).first().click(),
};

for (const [width, font] of SIZES) {
  for (const [work, grade] of Object.entries(GRADES))
    test(`the page and its Return stay where they are from student to student, on ${work}, ${width} wide, ${font} font`, async ({
      page,
    }) => {
      // The message comes to rest at once.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openGradebook(page, withLongAndGroup);
      await openGrader(page, CECE, work);
      await page.setViewportSize({ width, height: 900 });
      await useFont(page, font);
      const height = async () => (await heights(page)).page;
      /** The right and bottom edges of Return, and of the ▾ on it. */
      const returns = () =>
        foot(page)
          .getByRole('button')
          .last()
          .evaluate(each => [each.getBoundingClientRect().right, each.getBoundingClientRect().bottom]);
      const waits = () => expect(foot(page)).toContainText('Saved. Not returned yet.');
      // From a group it is only "Next".
      const next = () =>
        grader(page)
          .getByRole('button', { name: /^Next( Student)?$/ })
          .click();

      // Scored, with a long comment.
      await grade(page, '7.5');
      await comment(page).fill('A comment of several lines. '.repeat(20));
      await comment(page).press('Tab');
      await waits();
      const [tall, at] = [await height(), await returns()];
      expect(tall).toBeLessThan(876);
      // Missing, which has no Return.
      await status(page, 'Missing').click();
      await expect(foot(page)).toContainText('Missing');
      expect(await height()).toBe(tall);
      // A group, with no comment and no statuses.
      await next();
      await expect(nameShown(page)).toHaveText('Group 1');
      await expect(status(page, 'Late')).toHaveCount(0);
      await grade(page, '9');
      await waits();
      expect(await height()).toBe(tall);
      expect(await returns()).toEqual(at);
      // A long name, returned and changed since.
      await next();
      await expect(nameShown(page)).toHaveText(LONG);
      expect(await height()).toBe(tall);
      await grade(page, '8.25');
      await expect(foot(page)).toContainText('Hannah-Alexandrina still sees the grade you returned');
      expect(await height()).toBe(tall);
      expect(await returns()).toEqual(at);
      // No grade.
      await grade(page, '');
      await expect(foot(page)).toContainText('Not Graded');
      expect(await height()).toBe(tall);

      // What is said is under the bar, and off what the next student is graded in, the comment and Return.
      const message = page.getByRole('alert');
      const isClear = async () => {
        const graded = work === POINTS ? scoreBox(page) : grader(page).getByRole('group', { name: 'Mark' });
        const bar = grader(page).locator('header');
        // A grade from before the class returned any has no button.
        const button = await foot(page).getByRole('button').all();
        const parts = [message, bar, graded, comment(page), ...button.slice(-1)];
        const [said, top, ...others] = await Promise.all(parts.map(part => part.boundingBox()));
        return others.every(
          ({ x, y, width: wide, height: high }) =>
            said.y >= top.y + top.height &&
            (said.y + said.height <= y || said.y >= y + high || said.x >= x + wide || said.x + said.width <= x),
        );
      };
      if (work === POINTS) {
        await scoreBox(page).fill('45');
        await scoreBox(page).press('Enter');
        await expect(message).toContainText('Hannah-Alexandrina: 45 was not saved');
        expect(await isClear()).toBe(true);
        await expect(scoreBox(page)).toBeInViewport({ ratio: 1 });
        // A press on it lands on it.
        await scoreBox(page).click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type('6');
        await expect(message).toBeVisible();
        await expect(scoreBox(page)).toHaveValue('6');
        await page.keyboard.press('Tab');
      } else {
        await next();
        await grade(page, '6');
      }
      await expect(nameShown(page)).toHaveText('Sam Blackwood');
      await waits();
      expect(await height()).toBe(tall);
      expect(await returns()).toEqual(at);
      const more = name => foot(page).getByRole('button', { name }).click();
      await more(/^Return$/);
      await page.getByRole('menuitem', { name: 'Return', exact: true }).click();
      await more(/^Returned/);
      expect(await height()).toBe(tall);
      await page.getByRole('menuitem', { name: 'Take Back' }).click();
      await expect(message.getByRole('button', { name: 'Undo' })).toBeVisible();
      expect(await height()).toBe(tall);
      expect(await isClear()).toBe(true);
    });

  test(`a benchmark’s page stays as tall from student to student, ${width} wide, ${font} font`, async ({ page }) => {
    await openGradebook(page, withLongAndGroup);
    await openGrader(page, LONG, BENCHMARK);
    await page.setViewportSize({ width, height: 1100 });
    await useFont(page, font);
    const box = name => grader(page).getByRole('textbox', { name, exact: true });
    const empty = (await heights(page)).page;
    expect(empty).toBeLessThan(1076);
    for (const [name, number] of [
      ['Words correct', '140'],
      ['Errors', '4'],
      ['Maze correct', '30'],
      ['Maze incorrect', '3'],
    ]) {
      await box(name).fill(number);
      await box(name).press('Tab');
    }
    await expect(foot(page)).not.toContainText('—');
    expect((await heights(page)).page).toBe(empty);
    await step(page, 'Next').click();
    await expect(nameShown(page)).not.toHaveText(LONG);
    await expect(foot(page)).toContainText('—');
    expect((await heights(page)).page).toBe(empty);
  });
}
