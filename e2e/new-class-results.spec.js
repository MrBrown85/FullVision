// Class Results in the rebuilt Gradebook (features/class-results/), and the card on a Class Average, in Demo Mode. Each
// test names the lines of docs/plans/class-results-parity.md it holds; "Gradebook" lines are in gradebook-parity.md.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader, level, nameShown, step } from './new-grader.js';
import { average, button, DONE, heading, LEVELS, open, panel, POINTS, withMore } from './new-class-results-page.js';

const card = page => page.getByRole('tooltip');
const menuLine = (page, name) => page.getByRole('menuitemradio', { name, exact: true });
const printLink = page => panel(page).getByRole('link', { name: /^Print/ });

/** Where the Print line of its title's menu leads. */
async function titleMenuPrint(page, name) {
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).focus();
  await page.keyboard.press('Enter');
  const line = page.getByRole('menuitem', { name: /^Print/ });
  const href = await line.getAttribute('href');
  await line.press('Escape');
  await expect(line).toHaveCount(0);
  return href;
}

async function resize(page, width) {
  await page.setViewportSize({ width, height: 900 });
}

test.beforeEach(async ({ page }) => {
  // Wide enough to draw every column.
  await resize(page, 3600);
  // Demo Mode's days move with today. Held still, so a day on screen can be checked.
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00-08:00'));
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
});

test('pointing at a Class Average shows its card at once (A1 A2 A3 A4 A5 A7)', async ({ page }) => {
  await average(page, LEVELS).hover();
  await expect(card(page)).toContainText('3.0');
  for (const words of [
    'Proficient',
    '25 of 27 scored',
    'Median',
    'Range',
    '2.0–4.0',
    '1 Missing',
    '1 Excused',
    '1 Late',
  ])
    await expect(card(page)).toContainText(words);
  await expect(card(page).getByRole('img')).toHaveAccessibleName(
    '0 Emerging, 5 Developing, 16 Proficient, 4 Extending',
  );
  // The averages are the last row, so it stands over its cell, inside the window.
  const [cell, tip] = [await average(page, LEVELS).boundingBox(), await card(page).boundingBox()];
  expect(tip.y).toBeGreaterThanOrEqual(0);
  expect(tip.y + tip.height).toBeLessThanOrEqual(cell.y + 1);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();

  await average(page, POINTS).hover();
  for (const words of ['7.3/10 · 73%', 'Lowest', '0/10', 'Highest', '10/10'])
    await expect(card(page)).toContainText(words);
  await average(page, DONE).hover();
  await expect(card(page)).toContainText(/Complete\s*24\s*Incomplete\s*1\s*Unmarked\s*1/);
  await expect(card(page)).not.toContainText('late');
});

test('the averages are one Tab stop, and a key opens and closes what a click does (A1 A6 B1 B5 B7)', async ({
  page,
}) => {
  await average(page, LEVELS).click();
  await expect(heading(page, LEVELS)).toBeFocused();
  await expect(average(page, LEVELS)).toHaveAttribute('aria-expanded', 'true');
  await average(page, LEVELS).hover();
  await expect(card(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(average(page, LEVELS)).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(card(page)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  for (const key of ['Enter', 'Space']) {
    await average(page, LEVELS).focus();
    await page.keyboard.press(key);
    await expect(heading(page, LEVELS)).toBeFocused();
    await average(page, LEVELS).focus();
    await page.keyboard.press(key);
    await expect(panel(page)).toHaveCount(0);
  }
  await open(page, LEVELS);
  await button(page, 'Close Class Results').click();
  await expect(average(page, LEVELS)).toBeFocused();
});

test('View Class Results is in the title’s menu, with the average beside it (B2, Gradebook G5)', async ({ page }) => {
  const title = page.getByRole('button', { name: new RegExp(`^${POINTS}`) });
  await title.focus();
  await page.keyboard.press('Enter');
  const line = page.getByRole('menuitem', { name: /^View Class Results/ });
  await expect(line).toContainText('Avg 7.3');
  await line.click();
  await expect(heading(page, POINTS)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(title).toBeFocused();
});

test('any average of the work puts it away, and the keyboard goes to the one now on the page (B1 B5)', async ({
  page,
}) => {
  const line = page.getByRole('menuitem', { name: /^View Class Results/ });
  await page.getByRole('button', { name: new RegExp(`^${LEVELS}`) }).focus();
  await page.keyboard.press('Enter');
  await line.click();
  await expect(heading(page, LEVELS)).toBeFocused();
  await average(page, LEVELS).click();
  await expect(panel(page)).toHaveCount(0);

  await open(page, LEVELS);
  await page.getByRole('tab', { name: 'Competencies' }).click();
  // Its column is off the screen here, and not drawn.
  await expect(average(page, LEVELS)).toHaveCount(0);
  await button(page, 'Close Class Results').click();
  await expect(page.getByRole('grid')).toBeFocused();

  await page.getByRole('tab', { name: 'Scores' }).click();
  await open(page, LEVELS);
  await resize(page, 12000);
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(average(page, LEVELS).first()).toHaveAttribute('aria-expanded', 'true');
  await button(page, 'Close Class Results').click();
  await expect(average(page, LEVELS).first()).toBeFocused();
  await average(page, LEVELS).first().click();
  await expect(heading(page, LEVELS)).toBeFocused();
  await average(page, LEVELS).last().click();
  await expect(panel(page)).toHaveCount(0);
});

test('an average at the page’s right edge stays in view as the page narrows for its results', async ({ page }) => {
  await resize(page, 1440);
  const grid = page.getByRole('grid', { name: 'Scores' });
  await grid.evaluate(box => box.scrollTo(0, box.scrollHeight));
  const { x, y, width, height } = await grid.boundingBox();
  const id = await page.evaluate(
    ([right, foot]) => {
      const all = [...document.querySelectorAll('[data-results]')].filter(one => {
        const box = one.getBoundingClientRect();
        return box.right <= right && box.bottom <= foot;
      });
      return all.at(-1).dataset.results;
    },
    [x + width, y + height],
  );
  const last = page.locator(`[data-results='${id}']`);
  await last.click();
  await expect(button(page, 'Close Class Results')).toBeVisible();
  await expect
    .poll(async () => {
      const [now, cell] = [await grid.boundingBox(), await last.boundingBox()];
      return (
        now.width < width && cell.x + cell.width <= now.x + now.width && cell.y + cell.height <= now.y + now.height
      );
    })
    .toBe(true);
});

test('the page narrows beside it, and at 1,100 pixels it lies over the page (B3)', async ({ page }) => {
  await open(page, LEVELS);
  const grid = page.getByRole('grid', { name: 'Scores' });
  await expect.poll(async () => (await panel(page).boundingBox()).width).toBe(680);
  for (const [width, isBeside] of [
    [1600, true],
    [1101, true],
    [1100, false],
    [500, false],
  ]) {
    await resize(page, width);
    await expect
      .poll(async () => {
        const [side, sheet] = [await panel(page).boundingBox(), await grid.boundingBox()];
        return [side.x + side.width, side.y, sheet.x + sheet.width <= side.x + 1];
      })
      .toEqual([width, 52, isBeside]);
    // However long the results are, its top is never under the bar.
    await button(page, 'Close Class Results').click({ trial: true });
  }
  await page.emulateMedia({ media: 'print' });
  await expect(panel(page)).toBeHidden();
});

test('it slides, or fades under Reduce Motion (B4)', async ({ page }) => {
  // Every transition the panel starts, kept as it starts: on a slow machine a slide can be over before anyone looks.
  await page.evaluate(() => {
    window.panelMoves = [];
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (target.tagName === 'ASIDE') window.panelMoves.push(propertyName);
    });
  });
  const moves = () => page.evaluate(() => window.panelMoves);
  await average(page, LEVELS).click();
  await expect.poll(moves).toEqual(['width']);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await page.evaluate(() => window.panelMoves.splice(0));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await average(page, LEVELS).click();
  await expect.poll(moves).toEqual(['opacity']);
});

test('Escape closes a menu before it, and nothing from elsewhere on the page (B6)', async ({ page }) => {
  await open(page, LEVELS);
  await page.getByRole('searchbox').or(page.getByPlaceholder('Search…')).first().focus();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();

  await average(page, POINTS).click();
  await button(page, 'Score Spread as Bars').click();
  await expect(menuLine(page, 'Donut')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menuLine(page, 'Donut')).toBeHidden();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
});

test('a score changes it at once, and it keeps its place and its pick (B8)', async ({ page }) => {
  await open(page, POINTS);
  await button(page, '7 students scored 8').click();
  await expect(heading(page, 'Scored 8 · 7')).toBeVisible();
  const column = await page.getByRole('button', { name: new RegExp(`^${POINTS}`) }).getAttribute('data-title');
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'Tyler Rowe', exact: true }) });
  await row.locator(`[data-column="${column}"]`).click();
  await page.keyboard.type('8');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Scored 8 · 8')).toBeVisible();
  await expect(button(page, '8 students scored 8')).toHaveAttribute('aria-pressed', 'true');
  // Changed again with the panel scrolled and the keyboard in it.
  await page.goto(NEW_APP + '/gradebook');
  await open(page, POINTS);
  await button(page, '8 students scored 8').click();
  const all = panel(page).getByRole('link', { name: 'See All' });
  await all.scrollIntoViewIfNeeded();
  await all.focus();
  const top = () =>
    all.evaluate(node => {
      for (let at = node; at; at = at.parentElement) if (at.scrollTop) return at.scrollTop;
      return 0;
    });
  const was = await top();
  expect(was).toBeGreaterThan(0);
  // Changed under it, as from another device: Tyler's 8 goes.
  await page.evaluate(title => {
    const { id } = window.getAssessments('sci8').find(work => work.title === title);
    const tyler = window.getStudents('sci8').find(({ lastName }) => lastName === 'Rowe');
    window.Grader.setPoints('sci8', tyler.id, id, null);
  }, POINTS);
  await expect(button(page, '7 students scored 8')).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toBeFocused();
  expect(await top()).toBe(was);
});

test('the same work in other classes, and another class opens its Gradebook (B9 C8)', async ({ page }) => {
  await withMore(page);
  await open(page, LEVELS);
  await expect(panel(page)).toContainText(/Other Classes\s*This Class\s*3\.0/);
  // With no average there, there is nothing to put this one beside.
  const isMarked = async marks => {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), ['gb-scores-sci8b', marks]);
    await page.goto(NEW_APP + '/gradebook');
    await open(page, LEVELS);
  };
  const marks = await page.evaluate(() => localStorage.getItem('gb-scores-sci8b'));
  await isMarked('{}');
  await expect(panel(page)).toContainText('Below Proficient');
  await expect(panel(page)).not.toContainText('Other Classes');
  await isMarked(marks);
  await button(page, 'Science 8 Block B').click();
  await expect(page.getByLabel('Select course')).toHaveValue('sci8b');
  await expect(panel(page)).toHaveCount(0);
  // From Assignments too.
  await page.goto(`${NEW_APP}/assignments?course=sci8b`);
  await page.getByRole('button', { name: LEVELS, exact: true }).hover();
  await page.getByRole('button', { name: `More for ${LEVELS}` }).click();
  await page.getByRole('menuitem', { name: 'Class Results' }).click();
  await button(page, 'Science 8').click();
  await expect(page).toHaveURL(/\/gradebook/);
  await expect(page.getByLabel('Select course')).toHaveValue('sci8');
});

test('a reading benchmark: its latest window, each window, and who moved (A6 C3 G1 G2 G3 G4)', async ({ page }) => {
  await withMore(page);
  await average(page, 'Reading Check').hover();
  await expect(card(page)).toBeHidden();
  await open(page, 'Reading Check');
  await expect(printLink(page)).toHaveCount(0);
  await expect(panel(page)).toContainText(/Median Words Correct\s*112\.5\s*Tested\s*4 of 27/);
  await expect(panel(page)).toContainText(/↑\s*\d\s*Moved Up\s*\d\s*Same\s*↓\s*1\s*Moved Down/);
  await expect(heading(page, 'Moved Down · 1')).toBeVisible();
  await expect(heading(page, /^Intensive · /)).toBeVisible();
  const part = panel(page)
    .getByRole('button', { name: / at Middle of Year$/ })
    .last();
  const name = await part.getAttribute('aria-label');
  await part.click();
  await expect(heading(page, `${name.replace(/^\d+ /, '')} · ${name.split(' ')[0]}`)).toBeVisible();
  await expect(panel(page)).toContainText(/\d+ words/);
});

test('the top says what the work is and how it went (C1 C3 C4 C5 C6 C7 C9)', async ({ page }) => {
  await open(page, LEVELS);
  await expect(panel(page)).toContainText('Labs & Investigations · Due Aug 16');
  await expect(panel(page)).toContainText(
    /Class Average\s*3\.0\s*Median\s*3\.0\s*Range\s*2\.0–4\.0\s*Scored\s*25 of 27/,
  );
  await expect(panel(page)).toContainText(/1 Missing.*1 Excused.*1 Late/);
  await expect(panel(page).getByRole('img', { name: /^Earlier in Labs/ })).toHaveAccessibleName(/this one 3\.0$/);
  await expect(panel(page).getByRole('link', { name: 'Edit Assessment Details' })).toHaveAttribute(
    'href',
    /^\/assignments\/new\?.*edit=sci8a4/,
  );
  // The title menu's own line is followed to its print box in new-gradebook-titles.spec.js (G7).
  await expect(printLink(page)).toHaveText('Print Rubrics');
  await expect(printLink(page)).toHaveAttribute('href', await titleMenuPrint(page, LEVELS));

  await average(page, POINTS).click();
  await expect(panel(page)).toContainText('Quizzes & Checks · Out of 10 · Due Jun 28, 2026');
  await expect(printLink(page)).toHaveText('Print Scores');
  await expect(printLink(page)).toHaveAttribute('href', await titleMenuPrint(page, POINTS));
  await expect(panel(page)).toContainText(/7\.3\/10 · 73%\s*Median\s*8\/10\s*Lowest\s*0\/10\s*Highest\s*10\/10/);

  await average(page, DONE).click();
  await expect(
    panel(page).getByRole('img', { name: '24 Complete, 1 Incomplete, 1 Unmarked, 1 Missing, 0 Excused' }),
  ).toBeVisible();
});

test('Grade This Assessment follows the Gradebook’s rows, and closes back onto its button (C2)', async ({ page }) => {
  await page.locator('button[title*="Last Name"]').click();
  const rows = page.getByRole('rowheader').getByRole('link');
  await expect(rows.first()).not.toHaveText('Cece Adeyemi');
  // Opening the results scrolls the grid, which then draws other rows.
  const [first, second] = await rows.allTextContents();
  await open(page, LEVELS);
  await button(page, 'Grade This Assessment').click();
  await expect(nameShown(page)).toHaveText(first);
  await step(page, 'Next').click();
  await expect(nameShown(page)).toHaveText(second);
  await page.keyboard.press('Escape');
  await expect(grader(page)).toHaveCount(0);
  await expect(button(page, 'Grade This Assessment')).toBeFocused();

  // Narrowed to one student, and what she is given shows here.
  await page.getByLabel('Search students').fill('cece');
  await expect(rows).toHaveCount(1);
  await button(page, 'Grade This Assessment').click();
  await expect(nameShown(page)).toHaveText('Cece Adeyemi');
  await expect(step(page, 'Next')).toHaveAttribute('aria-disabled', 'true');
  await level(page, 'Data & Analysis', 'Emerging').click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toContainText(/6\s*Developing\s*15\s*Proficient/);

  // Narrowed to nobody, there is no one to grade.
  await page.getByLabel('Search students').fill('zzz');
  await expect(rows).toHaveCount(0);
  await button(page, 'Grade This Assessment').click();
  await page.waitForTimeout(400);
  await expect(grader(page)).toHaveCount(0);
});

test('a count lists its students, and the view stays as it was left (D1 D2 D3)', async ({ page }) => {
  await open(page, LEVELS);
  const count = button(page, '5 Developing on Communication');
  await count.click();
  await expect(heading(page, 'Developing on Communication · 5')).toBeVisible();
  await expect(heading(page, /^Below Proficient/)).toBeHidden();
  await count.click();
  await expect(heading(page, 'Below Proficient · 5')).toBeVisible();
  await count.click();
  await button(page, 'Clear').click();
  await expect(heading(page, 'Below Proficient · 5')).toBeVisible();
  await expect(panel(page).locator(':focus')).toHaveCount(1);

  await count.click();
  await button(page, 'Results by Rubric').click();
  await menuLine(page, 'by Competency').click();
  await expect(heading(page, 'Below Proficient · 5')).toBeVisible();
  await expect(panel(page).getByRole('table')).toHaveAccessibleName(/competency/i);
  await button(page, 'Close Class Results').click();
  await expect(panel(page)).toHaveCount(0);
  await open(page, LEVELS);
  await expect(button(page, 'Results by Competency')).toBeVisible();
});

/** Each choice of how to see the results: the work it is on, its menu as it opens, the line picked, and the menu then. */
const LOOKS = [
  [LEVELS, 'Results by Rubric', 'by Competency', 'Results by Competency'],
  [POINTS, 'Score Spread as Bars', 'Donut', 'Score Spread as a Donut'],
  [POINTS, 'Score Spread as Bars', 'Dots', 'Score Spread as Dots'],
];
const goTo = (page, name) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();
/** What starts them fresh. */
const AWAY = {
  'another assessment’s results': page => open(page, DONE),
  'another class': async page => {
    const classes = page.getByLabel('Select course');
    await classes.selectOption('sci8b');
    await expect(average(page, LEVELS)).toBeVisible();
    await classes.selectOption('sci8');
  },
  'leaving the Gradebook': async page => {
    await goTo(page, 'Observations');
    await expect(page.getByRole('grid')).toHaveCount(0);
    await goTo(page, 'Gradebook');
  },
  'a reload': page => page.reload(),
};

test('how the results are seen stays when they are closed and opened again (D2)', async ({ page }) => {
  for (const [work, first, line, then] of LOOKS) {
    await open(page, DONE);
    await open(page, work);
    await button(page, first).click();
    await menuLine(page, line).click();
    await expect(button(page, then)).toBeVisible();
    await button(page, 'Close Class Results').click();
    await expect(panel(page)).toHaveCount(0);
    await open(page, work);
    await expect(button(page, then)).toBeVisible();
  }
});

for (const [name, goAway] of Object.entries(AWAY))
  test(`how the results are seen starts fresh after ${name} (D2)`, async ({ page }) => {
    await withMore(page);
    for (const [work, first, line, then] of LOOKS) {
      await open(page, work);
      await button(page, first).click();
      await menuLine(page, line).click();
      await expect(button(page, then)).toBeVisible();
      await goAway(page);
      await open(page, work);
      await expect(button(page, first)).toBeVisible();
      await button(page, 'Close Class Results').click();
    }
  });

test('Score Spread as Bars, a Donut or Dots (E1 E2 E3)', async ({ page }) => {
  await open(page, POINTS);
  await expect(panel(page)).toContainText('Median 8');
  await button(page, '4 students scored 5').click();
  await expect(heading(page, 'Scored 5 · 4')).toBeVisible();

  await button(page, 'Score Spread as Bars').click();
  await menuLine(page, 'Donut').click();
  await expect(heading(page, 'Below Proficient · 12')).toBeVisible();
  await panel(page)
    .getByRole('button', { name: /^Developing · 5–7/ })
    .click();
  await expect(heading(page, 'Developing · 11')).toBeVisible();

  await button(page, 'Score Spread as a Donut').click();
  await menuLine(page, 'Dots').click();
  await expect(
    panel(page)
      .getByRole('link', { name: /^Tyler Rowe.*6/ })
      .first(),
  ).toHaveAttribute('href', /\/student\?id=/);
});

test('the lists: weakest first, and what is said of the work (F1 F2 F4 F5 F6)', async ({ page }) => {
  await page.evaluate(() => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const raj = students.find(({ lastName }) => lastName === 'Venkatesh');
    raj.designations = ['Q'];
    localStorage.setItem('gb-students-sci8', JSON.stringify(students));
  });
  await page.goto(NEW_APP + '/gradebook');
  await open(page, POINTS);
  const names = () => panel(page).getByRole('link').allTextContents();
  await expect(heading(page, 'Missing · 1')).toBeVisible();
  // After the header's two.
  expect((await names()).slice(2, 4)).toEqual(['Raj Venkatesh', 'Ethan Dubois']);
  const before = (await names()).length;
  await button(page, 'Show All 12').click();
  expect((await names()).length).toBe(before + 6);
  await expect(panel(page).getByRole('link', { name: 'Tyler Rowe' })).toHaveAttribute('href', /\/student\?id=/);
  const line = panel(page)
    .locator('div')
    .filter({ has: page.getByRole('link', { name: 'Raj Venkatesh' }) })
    .last();
  await expect(line.getByText('Q', { exact: true })).toHaveAttribute('title', /Learning Disability/);

  await button(page, 'Show the 25 Without Comments').click();
  await expect(button(page, 'Hide the 25 Without Comments')).toHaveAttribute('aria-expanded', 'true');
  await expect(heading(page, 'Observations · 2')).toBeVisible();
  await expect(panel(page).getByRole('link', { name: 'See All' })).toHaveAttribute('href', /\/observations/);
});

test('one note for several students, with the work filled in (F3)', async ({ page }) => {
  const saved = words =>
    page.evaluate(text => {
      const all = Object.values(JSON.parse(localStorage.getItem('gb-quick-obs-sci8') || '{}')).flat();
      return all.filter(each => each.text === text).map(each => each.assignmentContext.assessmentTitle);
    }, words);
  await open(page, LEVELS);
  await button(page, 'Record an Observation for These 5').click();
  const box = page.getByRole('dialog', { name: 'Add Observation' });
  await expect(box).toContainText(`${LEVELS} · 5 students`);
  await box.getByRole('button', { name: 'Remove Hannah Berg' }).click();
  await box.getByRole('textbox', { name: 'Observation note' }).focus();
  await page.keyboard.type('@Mei Came for help at lunch');
  await expect(box.getByRole('button', { name: 'Remove Mei Wong' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(box).toBeHidden();
  expect(await saved('Came for help at lunch')).toEqual(Array(5).fill(LEVELS));
  await expect(button(page, 'Record an Observation for These 5')).toBeFocused();
  await expect(heading(page, 'Observations · 6')).toBeVisible();
});

test('work that is done or not: whom to follow up with, and marking the blanks (F7 F8)', async ({ page }) => {
  await open(page, DONE);
  await button(page, 'Show Names').click();
  await expect(panel(page).getByRole('link', { name: 'Mateo Cruz' })).toBeVisible();
  await button(page, 'Mark Missing').click();
  await expect(page.getByText('1 blank cell marked Missing')).toBeVisible();
  await expect(heading(page, 'Missing or Excused · 2')).toBeVisible();
  await expect(heading(page, /^Unmarked/)).toBeHidden();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(heading(page, 'Unmarked · 1')).toBeVisible();
  await button(page, 'Mark Excused').click();
  await expect(heading(page, 'Missing or Excused · 2')).toBeVisible();
});
