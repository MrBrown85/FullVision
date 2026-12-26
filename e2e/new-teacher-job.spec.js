// One teacher's whole job in the new web app, by its own screens, start to finish: makes a class, adds students, makes an
// assessment with a rubric, collects the work, grades it and prints the rubrics. A picture of each step is kept with the
// run (test-results/), to look at. Demo Mode, so nothing leaves the browser.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { comment, grader, level, nameShown, status, step } from './new-grader.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const CLASS = 'Science 9';
const WORK = 'Pond Life Study';
const CRITERIA = ['Observation', 'Explanation'];
const CODES = [/^QP2/, /^QP3/]; // the competency each counts toward
// Who they are, and how the teacher grades them: a level for each criterion, and a comment.
const STUDENTS = [
  { first: 'Tova', last: 'Abel', levels: ['Proficient', 'Developing'], says: 'Clear drawings, Tova. Say why next.' },
  { first: 'Milo', last: 'Brandt', levels: ['Extending', 'Proficient'], says: 'You compared two ponds, Milo.' },
  { first: 'Suri', last: 'Castell', levels: ['Developing', 'Emerging'], says: 'Label each part, Suri.' },
];
const button = (within, name) => within.getByRole('button', { name, exact: true });
const full = ({ first, last }) => `${first} ${last}`;

test('a teacher makes a class, adds students, makes an assessment, collects it, grades it and prints the rubrics', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  let at = 0;
  const picture = async name => {
    // Once nothing is moving: what opens and fades has no end that a look at the page can wait for.
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
    await page.screenshot({ path: info.outputPath(`${++at}-${name}.png`) });
  };
  // Printing keeps the words that would be on the paper, and no print box opens.
  await page.addInitScript(() => {
    window.print = () => {
      window.printedText = document.querySelector('body > [data-measured]').textContent;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await openDemo(page);

  await test.step('makes a class', async () => {
    await page.goto(`${NEW_APP}/class-settings`);
    await button(page, '+ New Class').click();
    await button(page, 'Grade 9').click();
    await page.getByRole('checkbox', { name: /^Science 9/ }).check();
    await button(page, 'Next').click();
    await expect(page.getByLabel('Class Name')).toHaveValue(CLASS);
    await button(page, 'Create Class').click();
    await expect(page.getByRole('heading', { level: 1, name: CLASS })).toBeVisible();
  });

  await test.step('adds students', async () => {
    await button(page, 'Add Student').click();
    const form = page.getByRole('form', { name: 'Add Student' });
    for (const student of STUDENTS) {
      await form.getByLabel('First name', { exact: true }).fill(student.first);
      await form.getByLabel('Last name').fill(student.last);
      await form.getByLabel('Last name').press('Enter');
      await expect(form.getByRole('status')).toContainText(`Added ${full(student)}.`);
    }
    await page.keyboard.press('Escape');
    await picture('class-and-students');
  });

  await test.step('makes an assessment with a rubric', async () => {
    await button(page, 'Open Gradebook').click();
    await page.getByRole('link', { name: '+ New Assessment' }).click();
    await page.getByLabel('Assignment Title').fill(WORK);
    const names = page.getByRole('textbox', { name: 'Criterion Name' });
    await button(page, '+ Add Criterion').click();
    for (const [n, name] of CRITERIA.entries()) {
      await names.nth(n).fill(name);
      await page.getByRole('textbox', { name: `${name}, Proficient` }).fill(`${name} is clear and complete.`);
      // Each criterion counts toward a competency.
      const row = page.getByRole('row').filter({ has: page.getByRole('textbox', { name: `${name}, Proficient` }) });
      await button(row, '+ Competency').click();
      await page.getByRole('option', { name: CODES[n] }).click();
    }
    await picture('assessment-and-rubric');
    await button(page, 'Create Assessment').click();
    await expect(page.getByRole('columnheader').filter({ hasText: WORK })).toBeVisible();
  });

  // The assessment's own menu, on the Assignments page.
  const choose = async item => {
    await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
    await page.getByText(WORK).first().hover();
    await button(page, `More for ${WORK}`).click();
    await page.getByRole('menuitem', { name: item }).click();
  };

  await test.step('collects it: a pile of photos named for the students', async () => {
    await choose('Add Work');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose Files' }).first().click();
    const photo = readFileSync('assets/sample-work/cell-lab-cece-1.jpg');
    await (
      await chooser
    ).setFiles(STUDENTS.map(each => ({ name: `${full(each)}.jpg`, mimeType: 'image/jpeg', buffer: photo })));
    await button(page, `Add Work for ${STUDENTS.length} Students`).click();
    await expect(page.getByRole('heading', { name: `Added Work for ${STUDENTS.length} Students` })).toBeVisible();
    await picture('work-collected');
    await button(page, 'Done').click();
  });

  await test.step('grades it', async () => {
    await page.getByRole('navigation').getByRole('link', { name: 'Gradebook', exact: true }).click();
    await page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: full(STUDENTS[0]), exact: true }) })
      .locator('[data-row][data-column]')
      .first()
      .click();
    for (const [n, student] of STUDENTS.entries()) {
      if (n) await step(page, 'Next').click();
      await expect(nameShown(page)).toHaveText(full(student));
      await expect(grader(page).getByRole('region', { name: 'Student Work' }).locator('img').first()).toBeVisible();
      for (const [at, name] of CRITERIA.entries()) {
        await level(page, name, student.levels[at]).click();
        await expect(level(page, name, student.levels[at])).toHaveAttribute('aria-pressed', 'true');
      }
      await comment(page).fill(student.says);
      await picture(`graded-${student.first}`);
      // Whose work it is can be read whole, whatever else is beside the name.
      expect(await nameShown(page).evaluate(name => name.scrollWidth - name.clientWidth)).toBe(0);
    }
    await button(grader(page), 'Done').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await picture('gradebook');
  });

  const classes = page.getByLabel('Select course');
  const cece = page.getByRole('row').filter({ has: page.getByRole('link', { name: 'Cece Adeyemi', exact: true }) });
  const newest = cece.locator('[data-row][data-column]').first();
  await test.step('marks a student in another class on the way', async () => {
    await classes.selectOption('sci8');
    await expect(cece).toBeVisible();
    await newest.click();
    await status(page, 'Excused').click();
    await expect(status(page, 'Excused')).toHaveAttribute('aria-pressed', 'true');
    await button(grader(page), 'Done').click();
    await expect(newest).toContainText('EXC');
    await classes.selectOption({ label: CLASS });
    await expect(page.getByRole('link', { name: full(STUDENTS[0]), exact: true })).toBeVisible();
  });

  await test.step('prints the rubrics', async () => {
    // From the start, as on another day: what prints is what was saved.
    await page.reload();
    await choose(/^Print/);
    const box = page.getByRole('dialog', { name: 'Print Rubrics' });
    await box.getByRole('button', { name: /^Print \d+ Pages?$/ }).click();
    await picture('print');
    const paper = await page.evaluate(() => window.printedText);
    for (const student of STUDENTS) {
      expect(paper).toContain(full(student));
      expect(paper).toContain(student.says);
    }
  });
});

/* What teachers do most (counted from the live app's saves, Dec 26 2026, with no names or marks read): one piece of work,
   one student after another, often under two seconds apart. Then everyone left blank is marked Missing in one press, and
   days later some of that work comes in. */

const title = (page, work) => page.getByRole('button', { name: new RegExp(`^${work}`) });
/** What each student's cell shows for one piece of work, by name. */
async function shown(page, work) {
  const column = await title(page, work).getAttribute('data-title');
  const rows = page.getByRole('row').filter({ has: page.locator(`[data-row][data-column="${column}"]`) });
  return Object.fromEntries(
    await rows.evaluateAll(
      (all, id) =>
        all
          .filter(row => row.querySelector('[role="rowheader"] a'))
          .map(row => [
            row.querySelector('[role="rowheader"] a').textContent,
            row.querySelector(`[data-column="${id}"]`).textContent,
          ]),
      column,
    ),
  );
}
/** A new piece of work in Demo Mode's class of 27, with nothing in it yet. The window is tall enough to draw every row. */
async function newWork(page, name, scoring) {
  await openDemo(page);
  await page.setViewportSize({ width: 1440, height: 1500 });
  await page.goto(NEW_APP + '/gradebook');
  await page.getByRole('link', { name: '+ New Assessment' }).click();
  await page.getByLabel('Assignment Title').fill(name);
  await page.getByLabel('Category', { exact: true }).selectOption('Quizzes & Checks');
  await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: scoring }).click();
  if (scoring === 'Points') await page.getByLabel('Max Points').fill('20');
  await button(page, 'Create Assessment').click();
  await expect(title(page, name)).toBeVisible();
  const students = Object.keys(await shown(page, name));
  expect(students).toHaveLength(27);
  return students;
}
async function markBlanksMissing(page, work) {
  await title(page, work).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Mark Blank Cells Missing' }).click();
}

test('a teacher types a quiz’s marks down the class without a pause, marks the rest Missing, and enters late work another day', async ({
  page,
}) => {
  const QUIZ = 'Friday Quiz';
  const students = await newWork(page, QUIZ, 'Points');
  const typed = students.slice(0, 22).map((_, n) => String(20 - (n % 9)));
  // A title slants: its words start at its foot.
  const { height } = await title(page, QUIZ).boundingBox();
  await title(page, QUIZ).dblclick({ position: { x: 12, y: height - 12 } });
  await expect(page.getByRole('gridcell').getByRole('spinbutton')).toBeFocused();
  for (const [n, mark] of typed.entries()) {
    // A slip, put right at once.
    if (n === 7) {
      await page.keyboard.type('2');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape');
      await page.keyboard.press('ArrowUp');
    }
    await page.keyboard.type(mark);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Escape');
  await markBlanksMissing(page, QUIZ);
  const wanted = Object.fromEntries(students.map((name, n) => [name, typed[n] ?? 'M']));
  await expect.poll(() => shown(page, QUIZ)).toEqual(wanted);

  // Another day: one of them hands it in.
  await page.reload();
  await expect.poll(() => shown(page, QUIZ)).toEqual(wanted);
  const late = students[24];
  const column = await title(page, QUIZ).getAttribute('data-title');
  const cell = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: late, exact: true }) })
    .locator(`[data-row][data-column="${column}"]`);
  await cell.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Undo Missing' }).click();
  await page.keyboard.type('14');
  await page.keyboard.press('Enter');
  await expect.poll(() => shown(page, QUIZ)).toEqual({ ...wanted, [late]: '14' });
  await page.reload();
  await expect.poll(() => shown(page, QUIZ)).toEqual({ ...wanted, [late]: '14' });
});

test('a teacher checks work off Complete or Incomplete, one student after another, as fast as they can press', async ({
  page,
}) => {
  const WORK = 'Signed Safety Form';
  const students = await newWork(page, WORK, 'Complete/Incomplete');
  const isDone = students.map((_, n) => n % 5 !== 3);
  const column = await title(page, WORK).getAttribute('data-title');
  await page.locator(`[data-row="0"][data-column="${column}"]`).click();
  await expect(nameShown(page)).toHaveText(students[0]);
  // Pressed in the page, so nothing waits for the last save.
  for (const [n, done] of isDone.entries()) {
    await button(grader(page), done ? 'Complete' : 'Incomplete').click();
    if (n < 26) await step(page, 'Next').click();
  }
  await button(grader(page), 'Done').click();
  await page.reload();
  const marks = async () => Object.values(await shown(page, WORK));
  await expect.poll(async () => (await marks()).length).toBe(27);
  const [yes, no] = [(await marks())[0], (await marks())[3]];
  expect(yes).not.toBe(no);
  expect(await marks()).toEqual(isDone.map(done => (done ? yes : no)));
});
