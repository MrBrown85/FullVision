// How teachers make assignments and rubrics in the new web app, start to finish: made, used to grade, and still right
// after a reload. The kinds are the ones the live app's own counts show (Dec 26 2026, with no names or marks read), and a
// column of the teacher's own, which nobody had added yet. Demo Mode. A picture of each step is kept with the run.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { card, cell, comment, grader, level, nameShown, sign, step } from './new-grader.js';

test.use({ viewport: { width: 1440, height: 1500 } });

const CECE = 'Cece Adeyemi';
const LOOK_FORS = ['Holds the weight', 'Labels the forces'];
const button = (within, name) => within.getByRole('button', { name, exact: true });
const box = (page, name) => page.getByRole('textbox', { name, exact: true });
const title = page => page.getByLabel('Assignment Title');
const scoring = (page, name) => page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name });
const column = (page, name) => page.getByRole('columnheader').filter({ hasText: name });

/** Takes a picture once nothing is moving. */
const pictures = (page, info) => {
  let at = 0;
  return async name => {
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
    await page.screenshot({ path: info.outputPath(`${++at}-${name}.png`) });
  };
};
async function openForm(page) {
  await page.getByRole('link', { name: '+ New Assessment' }).click();
  await expect(title(page)).toBeFocused();
}
/** Most work is given a date before the day it is made. */
async function fillDetails(page, name, category) {
  await title(page).fill(name);
  await page.getByLabel('Category', { exact: true }).selectOption(category);
  const lastWeek = await page.evaluate(() => {
    const day = new Date();
    day.setDate(day.getDate() - 7);
    return day.toLocaleDateString('en-CA');
  });
  await page.getByLabel('Date Assigned', { exact: true }).fill(lastWeek);
}
/** A row of the rubric: its name, what each level looks like, and the competency it counts toward. */
async function writeRow(page, n, { name, code, levels }) {
  if (n) await button(page, '+ Add Criterion').click();
  await page.getByRole('textbox', { name: 'Criterion Name' }).nth(n).fill(name);
  for (const each of levels) await box(page, `${name}, ${each}`).fill(`${name}: ${each.toLowerCase()} work.`);
  const row = page.getByRole('row').filter({ has: box(page, `${name}, ${levels[0]}`) });
  await button(row, '+ Competency').click();
  await page.getByRole('option', { name: code }).click();
  await expect(row.getByRole('button', { name: /^Remove / })).toHaveCount(1);
}
/** What each student's cell shows for one piece of work, by name. */
async function scores(page, name) {
  const id = await page.getByRole('button', { name: new RegExp(`^${name}`) }).getAttribute('data-title');
  return Object.fromEntries(
    await page
      .getByRole('row')
      .filter({ has: page.locator(`[data-row][data-column="${id}"]`) })
      .evaluateAll(
        (rows, column) =>
          rows
            .filter(row => row.querySelector('[role="rowheader"] a'))
            .map(row => [
              row.querySelector('[role="rowheader"] a').textContent,
              row.querySelector(`[data-column="${column}"]`).textContent,
            ]),
        id,
      ),
  );
}
/** Once a rubric has a level of the teacher's own, its levels are numbered: "5 Mastery (counts as Extending)". */
const own = (page, row, name) => card(page, row).getByRole('button', { name: new RegExp(`^\\d ${name} \\(`) });
const isOn = (page, row, name) => expect(level(page, row, name)).toHaveAttribute('aria-pressed', 'true');

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
});

test('a teacher writes a rubric with a column of their own, grades with it, and uses it again', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  const picture = pictures(page, info);
  const LEVELS = ['Emerging', 'Developing', 'Proficient', 'Extending', 'Mastery'];
  const ROWS = [
    { name: 'Question', code: /^QP1/, levels: LEVELS },
    { name: 'Method', code: /^PC1/, levels: LEVELS },
    { name: 'Conclusion', code: /^PC2/, levels: LEVELS },
  ];
  await test.step('writes it, with a column above Extending', async () => {
    await openForm(page);
    await fillDetails(page, 'Seed Lab', 'Labs & Investigations');
    await page.getByLabel('Rubric Name').fill('Lab Rubric');
    await button(page, 'Add a Level').click();
    await page.getByRole('textbox', { name: 'Level Name' }).last().fill('Mastery');
    for (const [n, row] of ROWS.entries()) await writeRow(page, n, row);
    await picture('rubric');
    await button(page, 'Save Rubric').click();
    await button(page, 'Create Assessment').click();
    await expect(column(page, 'Seed Lab')).toBeVisible();
  });

  const GRADES = [
    ['Mastery', 'Mastery', 'Mastery'],
    ['Mastery', 'Proficient', 'Developing'],
    ['Emerging', 'Emerging', 'Emerging'],
  ];
  const students = [CECE, 'Noor Al-Rashid', 'Hannah Berg'];
  const check = async () => {
    for (const [n, who] of students.entries()) {
      if (n) await step(page, 'Next').click();
      await expect(nameShown(page)).toHaveText(who);
      for (const [at, { name }] of ROWS.entries())
        await expect(own(page, name, GRADES[n][at])).toHaveAttribute('aria-pressed', 'true');
      await expect(comment(page)).toHaveValue(`Well done, ${who}.`);
    }
  };
  await test.step('grades three students with it', async () => {
    await (await cell(page, students[0], 'Seed Lab')).click();
    for (const [n, who] of students.entries()) {
      if (n) await step(page, 'Next').click();
      await expect(nameShown(page)).toHaveText(who);
      for (const [at, { name }] of ROWS.entries()) await own(page, name, GRADES[n][at]).click();
      await comment(page).fill(`Well done, ${who}.`);
      if (n < 2) await picture(`graded-${n + 1}`);
    }
    await button(grader(page), 'Done').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await picture('gradebook');
  });

  await test.step('finds the same marks another day', async () => {
    await page.reload();
    // Mastery counts as Extending, 4: the second student has 4, 3 and 2.
    await expect
      .poll(async () => Object.values(await scores(page, 'Seed Lab')).slice(0, 4))
      .toEqual(['4.0', '3.0', '1.0', '—']);
    await (await cell(page, students[0], 'Seed Lab')).click();
    await check();
    await button(grader(page), 'Done').click();
  });

  await test.step('uses it on the next lab', async () => {
    await openForm(page);
    await fillDetails(page, 'Root Lab', 'Labs & Investigations');
    await page.getByRole('tab', { name: /^Choose a Rubric/ }).click();
    await page
      .getByRole('option', { name: /Lab Rubric/ })
      .or(page.getByRole('button', { name: /^Lab Rubric/ }))
      .first()
      .click();
    await button(page, 'Use This Rubric').click();
    await button(page, 'Create Assessment').click();
    await (await cell(page, students[0], 'Root Lab')).click();
    await own(page, 'Method', 'Mastery').click();
    await expect(own(page, 'Method', 'Mastery')).toHaveAttribute('aria-pressed', 'true');
    // The first lab's marks are its own.
    await button(grader(page), 'Done').click();
    await (await cell(page, students[0], 'Seed Lab')).click();
    await check();
  });
});

test('a teacher makes work scored on competencies, then a group project on a rubric with checkboxes, and grades both', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  const picture = pictures(page, info);
  await test.step('makes both in one sitting', async () => {
    await openForm(page);
    await fillDetails(page, 'Exit Slip', 'Quizzes & Checks');
    await scoring(page, 'Competencies').click();
    await button(page, '+ Choose Competencies').click();
    const picker = page.getByRole('dialog', { name: 'Choose Competencies' });
    for (const code of [/^QP1/, /^QP2/]) await picker.getByRole('checkbox', { name: code }).click();
    await button(picker, 'Done').click();
    await button(page, 'Create and Add Another').click();
    await expect(title(page)).toHaveValue('');

    await fillDetails(page, 'Bridge Project', 'Labs & Investigations');
    await button(page, 'Group').click();
    await button(page, 'Randomize').click();
    await scoring(page, 'Rubric').click();
    await button(page, 'Advanced').click();
    await writeRow(page, 0, {
      name: 'Build',
      code: /^PC1/,
      levels: ['Emerging', 'Developing', 'Proficient', 'Extending'],
    });
    const proficient = page.getByRole('cell').filter({ has: box(page, 'Build, Proficient') });
    for (const words of LOOK_FORS) {
      await button(proficient, '+ Checkbox').click();
      await expect(box(proficient, 'Checkbox').last()).toBeFocused();
      await page.keyboard.type(words);
    }
    await picture('group-project');
    await button(page, 'Create Assessment').click();
    await expect(column(page, 'Bridge Project')).toBeVisible();
    await expect(column(page, 'Exit Slip')).toBeVisible();
  });

  await test.step('grades one student’s competencies', async () => {
    await (await cell(page, CECE, 'Exit Slip')).click();
    await level(page, 'Sustained Inquiry', 'Proficient').click();
    await level(page, 'Observation', 'Developing').click();
    await sign(page, 'Observation', 'High Developing').click();
    await button(grader(page), 'Done').click();
  });

  let [members, others] = [[], []];
  await test.step('grades one group’s project, by its checkboxes', async () => {
    await (await cell(page, CECE, 'Bridge Project')).click();
    await expect(nameShown(page)).toHaveText(/^Group/);
    for (const words of LOOK_FORS) await card(page, 'Build').getByRole('checkbox', { name: words }).check();
    await isOn(page, 'Build', 'Proficient');
    await picture('group-graded');
    await button(grader(page), 'Done').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await picture('gradebook');
  });

  await test.step('finds it all another day, for the whole group and nobody else', async () => {
    const before = await scores(page, 'Bridge Project');
    members = Object.keys(before).filter(name => before[name] !== '—');
    others = Object.keys(before).filter(name => before[name] === '—');
    expect(new Set(members.map(name => before[name]))).toEqual(new Set(['3.0']));
    expect(members).toContain(CECE);
    expect(members.length).toBeGreaterThan(1);
    expect(others.length).toBeGreaterThan(members.length);
    await page.reload();
    await expect.poll(() => scores(page, 'Bridge Project')).toEqual(before);
    for (const who of members.slice(0, 2)) {
      await (await cell(page, who, 'Bridge Project')).click();
      await isOn(page, 'Build', 'Proficient');
      for (const words of LOOK_FORS)
        await expect(card(page, 'Build').getByRole('checkbox', { name: words })).toBeChecked();
      await button(grader(page), 'Done').click();
    }
    await (await cell(page, CECE, 'Exit Slip')).click();
    await isOn(page, 'Sustained Inquiry', 'Proficient');
    await isOn(page, 'Observation', 'Developing');
    await expect(sign(page, 'Observation', 'High Developing')).toHaveAttribute('aria-pressed', 'true');
  });
});
