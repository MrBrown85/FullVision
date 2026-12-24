// Opening the rebuilt Grader (features/grader/) from the Gradebook, going from student to student, and closing it.
// Each test names the lines of docs/plans/grader-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  COMPETENCIES,
  HANNAH,
  NOOR,
  POINTS,
  RUBRIC,
  card,
  cell,
  chooseCell,
  comment,
  foot,
  grader,
  grid,
  level,
  nameShown,
  openGrader,
  openGradebook,
  saved,
} from './new-grader.js';

const left = page => grader(page).getByRole('button', { name: 'Previous Student' });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await openGradebook(page);
});

test('a click opens it and changes nothing; Done comes back to the cell of the student it ended on (A1, A9, A16, E10, T19 in part)', async ({
  page,
}) => {
  const before = await saved(page, NOOR, RUBRIC);
  await openGrader(page, NOOR, RUBRIC);
  expect(await saved(page, NOOR, RUBRIC)).toEqual(before);
  await expect(grader(page)).toHaveAccessibleName(RUBRIC);
  await grader(page).getByRole('button', { name: 'Next Student' }).click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(await cell(page, HANNAH, RUBRIC)).toHaveAttribute('aria-selected', 'true');
  await expect(grid(page)).toBeFocused();
});

test('Return and Space open it on the chosen cell, and Escape comes back to it (A2, A13, K2)', async ({ page }) => {
  await (await cell(page, NOOR, RUBRIC)).click();
  await page.keyboard.press('Escape');
  for (const key of ['Enter', 'Space']) {
    await expect(grid(page)).toBeFocused();
    await page.keyboard.press(key);
    await expect(nameShown(page)).toHaveText(NOOR);
    await page.keyboard.press('Escape');
    await expect(grader(page)).toHaveCount(0);
  }
  await expect(await cell(page, NOOR, RUBRIC)).toHaveAttribute('aria-selected', 'true');
});

test('a level is saved for the student it was picked on, and steps go in the order on screen (A11, A12, C14)', async ({
  page,
}) => {
  await openGrader(page, CECE, RUBRIC);
  await expect(left(page)).toHaveAttribute('aria-disabled', 'true');
  await level(page, 'Variable Identification', 'Emerging').click();
  await page.keyboard.press('ArrowRight');
  await expect(nameShown(page)).toHaveText(NOOR);
  // The same criterion keeps the keyboard.
  await expect(card(page, 'Variable Identification').locator(':focus')).toHaveCount(1);
  await page.keyboard.press('2');
  await expect(level(page, 'Variable Identification', 'Developing')).toHaveAttribute('aria-pressed', 'true');
  expect((await saved(page, CECE, RUBRIC)).scores).toEqual([1, 3, 3]);
  expect((await saved(page, NOOR, RUBRIC)).scores).toEqual([2, 4, 4]);
});

test('Back, a reload and a press beside it close it, and stay on the Gradebook (A10 A13)', async ({ page }) => {
  await openGrader(page, NOOR, RUBRIC);
  await page.goBack();
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeVisible();
  expect(page.url()).toBe(NEW_APP + '/gradebook');
  // A reload closes it: it would open again on the student it began with, not the one it had gone on to.
  await openGrader(page, NOOR, RUBRIC);
  await page.keyboard.press('ArrowRight');
  await page.reload();
  await expect(grid(page)).toBeVisible();
  await expect(grader(page)).toHaveCount(0);
  await openGrader(page, NOOR, RUBRIC);
  await page.mouse.click(10, 700);
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeVisible();
  // Another cell is behind it: a press there only closes this one.
  await openGrader(page, NOOR, RUBRIC);
  const { x, y } = await (await cell(page, HANNAH, COMPETENCIES)).boundingBox();
  await page.mouse.click(x + 5, y + 5);
  await expect(grader(page)).toHaveCount(0);
  await openGrader(page, HANNAH, RUBRIC);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('it closes when its student goes in another tab (A17)', async ({ page }) => {
  await openGrader(page, NOOR, RUBRIC);
  await page.evaluate(() => {
    const key = 'gb-students-sci8';
    const stay = JSON.parse(localStorage.getItem(key)).filter(each => each.firstName !== 'Noor');
    localStorage.setItem(key, JSON.stringify(stay));
    new BroadcastChannel('td-data-sync').postMessage({ type: 'data-changed', cid: 'sci8', field: 'students' });
  });
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeVisible();
});

test('nothing leaves the device in Demo Mode (A19)', async ({ page }) => {
  await openGrader(page, NOOR, RUBRIC);
  const sent = [];
  page.on('request', request => sent.push(request.url()));
  await level(page, 'Variable Identification', 'Emerging').click();
  await comment(page).fill('Check the units');
  await foot(page).getByRole('button', { name: 'Return & Next' }).click();
  await expect(nameShown(page)).toHaveText(HANNAH);
  expect(await saved(page, NOOR, RUBRIC)).toMatchObject({ scores: [1, 4, 4], note: 'Check the units' });
  expect(sent).toEqual([]);
});

/** Keeps each animation the page starts, and holds it where it began. */
const holdMotion = (page, isStuck) =>
  page.addInitScript(stuck => {
    window.__played = [];
    const { animate } = Element.prototype;
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options);
      if (options.pseudoElement === '::before') window.__played.push({ from: frames[0].transform, ...options });
      if (this.closest('[role=dialog]')?.contains(this) || options.pseudoElement) animation.pause();
      return animation;
    };
    if (stuck) Object.defineProperty(document, 'timeline', { value: { currentTime: 1 } });
  }, isStuck);

test('it grows from the cell in 220 ms, takes a click while it does, and shows though the clock is stuck (A2–A4)', async ({
  page,
}) => {
  await holdMotion(page, false);
  await openGradebook(page);
  await openGrader(page, NOOR, RUBRIC);
  const played = await page.evaluate(() => window.__played);
  expect(played).toHaveLength(1);
  expect(played[0]).toMatchObject({
    duration: 220,
    from: expect.stringMatching(/^translate\(.+px, .+px\) scale\(0\./),
  });
  // Held there for good, it still takes the click.
  await level(page, 'Variable Identification', 'Emerging').click();
  expect((await saved(page, NOOR, RUBRIC)).scores).toEqual([1, 4, 4]);

  await holdMotion(page, true);
  await openGradebook(page);
  await openGrader(page, NOOR, RUBRIC);
  await expect(grader(page).locator('header')).toHaveCSS('opacity', '1');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openGradebook(page);
  await openGrader(page, NOOR, RUBRIC);
  expect(await page.evaluate(() => window.__played)).toEqual([]);
});

test('the bar says what the work counts as and that it needs a category, and the foot has the percent (B13 B14 L6)', async ({
  page,
}) => {
  await openGradebook(page, () => {
    const course = { id: 'sci8', name: 'Science 8', gradeLevel: '8', gradingSystem: 'both' };
    localStorage.setItem('gb-courses', JSON.stringify({ sci8: course }));
    const works = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    Object.assign(
      works.find(each => each.title === 'Data Reading Quiz'),
      { categoryId: null, category_id: null },
    );
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(works));
  });
  await openGrader(page, NOOR, RUBRIC);
  await expect(grader(page).locator('header')).toContainText('Counts');
  await expect(grader(page)).not.toContainText('Needs a Category');
  await expect(foot(page)).toContainText(/Extending.*%/);
  await page.keyboard.press('Escape');
  await openGrader(page, NOOR, POINTS);
  await expect(grader(page).getByText('Needs a Category')).toBeVisible();
});

test('Grade This Assessment opens on the first student shown, and comes back to its column (Gradebook G4)', async ({
  page,
}) => {
  await openGradebook(page);
  await page.getByLabel('Search students').fill('no');
  await page.getByRole('button', { name: new RegExp(`^${RUBRIC}`) }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Grade This Assessment' }).click();
  await expect(nameShown(page)).toHaveText(NOOR);
  await page.keyboard.press('Escape');
  await expect(await cell(page, NOOR, RUBRIC)).toHaveAttribute('aria-selected', 'true');
});

test('Edit Score opens it on work with no box in Scores, and so does Return while a column is typed down (F1 E15)', async ({
  page,
}) => {
  await openGradebook(page);
  const edit = async work => {
    await (await cell(page, NOOR, work)).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Edit Score' }).click();
  };
  await edit(RUBRIC);
  await expect(nameShown(page)).toHaveText(NOOR);
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  await edit(POINTS);
  await expect((await cell(page, NOOR, POINTS)).getByRole('spinbutton')).toBeFocused();
  await expect(grader(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // At its foot: the titles slant, so the middle of one is over the next.
  const { x, y, height } = await page.getByRole('button', { name: new RegExp(`^${RUBRIC}`) }).boundingBox();
  await page.mouse.dblclick(x + 12, y + height - 12);
  await expect(grid(page).getByText('Scored on the rubric. Press Return to open it.')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toHaveText(CECE);
});

test('the bar has the student by the preferred name, cut with … when long, and ‹ › end at each end (B1–B3)', async ({
  page,
}) => {
  const long = 'Featherstonehaugh-Cholmondeley-Marjoribanks of Upper Fernwood';
  await page.evaluate(lastName => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const noor = students.find(each => each.firstName === 'Noor');
    Object.assign(noor, { preferred: 'Nour', lastName });
    localStorage.setItem('gb-students-sci8', JSON.stringify(students));
  }, long);
  await openGradebook(page);
  await openGrader(page, `Nour ${long}`, RUBRIC);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(nameShown(page)).toHaveCSS('text-overflow', 'ellipsis');
  expect(await nameShown(page).evaluate(name => name.scrollWidth > name.clientWidth)).toBe(true);
  const bar = grader(page).locator('header');
  await expect(bar.getByRole('heading', { name: RUBRIC })).toBeInViewport({ ratio: 1 });
  await expect(bar.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
  const go = name => bar.getByRole('button', { name, exact: true });
  for (const [key, way, back] of [
    ['ArrowLeft', 'Previous Student', 'Next Student'],
    ['ArrowRight', 'Next Student', 'Previous Student'],
  ]) {
    // Once more than there are students to pass.
    for (let i = 0; i < 27; i++) await page.keyboard.press(key);
    await expect(go(way)).toHaveAttribute('aria-disabled', 'true');
    await expect(go(back)).toHaveAttribute('aria-disabled', 'false');
  }
});

test('Escape closes a menu first and comes back to the Grader, which then closes (T9, A18 in part)', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, NOOR, RUBRIC);
  const more = grader(page).locator('header').getByRole('button', { name: 'More' });
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(more).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
});

test('closing leaves the Gradebook scrolled as it was, showing the new grade (A15)', async ({ page }) => {
  await openGradebook(page);
  const last = await cell(page, 'Mateo Cruz', RUBRIC);
  await chooseCell(last);
  await page.setViewportSize({ width: 1024, height: 400 });
  // The keyboard brings it on screen.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  const where = () => grid(page).evaluate(({ scrollTop, scrollLeft }) => [scrollTop, scrollLeft]);
  await last.click();
  const before = await where();
  expect(before[1]).toBeGreaterThan(0);
  const was = await last.innerText();
  await level(page, 'Variable Identification', 'Emerging').click();
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  expect(await where()).toEqual(before);
  await expect(last).not.toHaveText(was, { useInnerText: true });
});

test('the second click of a double click on a score does nothing in the Grader, and the next one counts (A1)', async ({
  page,
}) => {
  const opener = await cell(page, CECE, RUBRIC);
  const was = await saved(page, CECE, RUBRIC);
  await opener.click();
  const under = level(page, 'Variable Identification', 'Emerging');
  await expect(under).toBeVisible();
  // The level is not under the cell in this window, so the second press is sent to it as the browser would count it.
  await under.evaluate(button => {
    for (const type of ['mousedown', 'mouseup', 'click'])
      button.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 2 }));
  });
  expect(await saved(page, CECE, RUBRIC)).toEqual(was);
  await under.click();
  expect((await saved(page, CECE, RUBRIC)).scores[0]).toBe(1);
});

test('the Grader asks for quiz answers again once more of the class has arrived', async ({ page }) => {
  await (await cell(page, CECE, RUBRIC)).click();
  await expect(grader(page)).toBeVisible();
  await page.evaluate(() => {
    // Each time the class's quizzes are asked for starts here (data-api/quizLoads.ts, loadEveryQuiz).
    const { on } = window.GraderQuiz;
    window.asked = 0;
    window.GraderQuiz.on = () => {
      window.asked += 1;
      return on();
    };
  });
  /** How often it is asked for by one change, which the page hears of as it does of an arrival. */
  const askedBy = async change => {
    const before = await page.evaluate(() => window.asked);
    await change();
    await page.waitForTimeout(1000);
    return (await page.evaluate(() => window.asked)) - before;
  };
  const open = await askedBy(() => level(page, 'Variable Identification', 'Emerging').click());
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  // The Gradebook behind may ask too: the Grader's own is over and above that.
  const closed = await askedBy(() => page.keyboard.press('ControlOrMeta+z'));
  expect(open).toBeGreaterThan(closed);
});

test('closed with the keyboard on Undo, the Grader gives it back to the scores as it always does', async ({ page }) => {
  await (await cell(page, CECE, RUBRIC)).click();
  // The one chosen: a press takes it off, which is said.
  await level(page, 'Variable Identification', 'Proficient').click();
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).focus();
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  await expect(grid(page)).toBeFocused();
});
