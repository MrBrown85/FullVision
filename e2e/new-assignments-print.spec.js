// Print Rubrics and Print Scores from the rebuilt Assignments page (features/rubric-print/), in Demo Mode. It names the
// lines of docs/plans/assignments-parity.md it covers. What a sheet says is tests/rubric-print-same-as-today.test.js.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const box = page => page.getByRole('dialog', { name: /^Print (Rubrics|Scores)$/ });

async function openPrint(page, title) {
  await page.addInitScript(() => {
    window.print = () => {
      window.printedAs = document.title;
      window.printedText = document.querySelector('body > [data-measured]')?.textContent;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
  await page.getByPlaceholder('Search…').last().fill(title);
  // The card moves as the others go, and a pointer put on it sooner is left behind.
  await expect(page.locator('[data-more]')).toHaveCount(1);
  await page.getByText(title).first().hover();
  await page.getByRole('button', { name: `More for ${title}` }).click();
  await page.getByRole('menuitem', { name: /^Print/ }).click();
}

test('leaves a draft off the sheet until it is returned, which Print asks about (V13 V16 V28 V29)', async ({
  page,
}) => {
  await openPrint(page, 'Light Refraction Lab');
  await expect(box(page).getByRole('button', { name: 'Print 27 Pages' })).toBeVisible();
  const DRAFT = 'Clear diagram and a full table.';
  const onPaper = () => page.evaluate(() => document.querySelector('body > [data-measured]').textContent);
  expect(await onPaper()).not.toContain(DRAFT);
  await box(page).getByRole('button', { name: '4', exact: true }).click();
  await box(page).getByRole('button', { name: 'Print 7 Pages' }).click();
  const ask = page.getByRole('dialog', { name: '2 Grades Aren’t Returned Yet' });
  await ask.getByRole('button', { name: 'Cancel' }).click();
  expect(await page.evaluate(() => window.printedAs)).toBeUndefined();
  await box(page).getByRole('button', { name: 'Print 7 Pages' }).click();
  await ask.getByRole('button', { name: 'Return It, Then Print' }).click();
  await expect.poll(() => page.evaluate(() => window.printedAs)).toMatch(/^Rubrics – Light Refraction Lab – /);
  expect(await page.evaluate(() => window.printedText)).toContain(DRAFT);
  await expect(box(page)).toBeHidden();
});

test('marks who was printed, with Undo, and starts on the rest next time (V6 V7 V8 V32)', async ({ page }) => {
  await openPrint(page, 'Cell Microscope Lab');
  await box(page).getByRole('button', { name: 'Print 27 Pages' }).click();
  await expect(page.getByText('Marked 27 rubrics as printed.')).toBeVisible();
  await page.getByText('Cell Microscope Lab').first().hover();
  await page.getByRole('button', { name: 'More for Cell Microscope Lab' }).click();
  await page.getByRole('menuitem', { name: 'Print Rubrics' }).click();
  await expect(box(page).getByText(/^Already Printed 27 rubrics printed /)).toBeVisible();
  await expect(box(page).getByText('No students selected.')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByText('Cell Microscope Lab').first().hover();
  await page.getByRole('button', { name: 'More for Cell Microscope Lab' }).click();
  await page.getByRole('menuitem', { name: 'Print Rubrics' }).click();
  await expect(box(page).getByText('Already Printed')).toBeHidden();
});

test('a tick in Pick Students sets the size, and with nobody ticked nothing prints (V5 V9 V15)', async ({ page }) => {
  await openPrint(page, 'Light Refraction Lab');
  await box(page).getByLabel('Which Students').selectOption({ label: 'Pick Students' });
  await expect(box(page).getByText('No students selected.')).toBeVisible();
  await expect(box(page).getByRole('button', { name: 'Print', exact: true })).toBeDisabled();
  const names = box(page).getByRole('group', { name: 'Pick Students' }).getByRole('checkbox');
  await names.nth(0).check();
  await names.nth(1).check();
  await expect(box(page).getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(box(page).getByRole('button', { name: 'Print 1 Page' })).toBeVisible();
});

test('Missing prints where the level would be, with Overall Level off too, Late never does, and a ticked box is filled (V19 V21)', async ({
  page,
}) => {
  await openPrint(page, 'Cell Microscope Lab');
  const sheet = name => page.locator('body > [data-measured] header').filter({ hasText: name });
  const mark = async (first, status) => {
    await page.evaluate(
      ([name, to]) => {
        const student = window.getStudents('sci8').find(({ firstName }) => firstName === name);
        const work = window.getAssessments('sci8').find(({ title }) => title === 'Cell Microscope Lab');
        window.Grader.setStatus('sci8', student.id, work.id, to);
      },
      [first, status],
    );
  };
  await mark('Maya', 'NS');
  await mark('Liam', 'LATE');
  await box(page).getByRole('switch', { name: 'Overall Level' }).click({ force: true });
  await expect(sheet('Maya').first()).toContainText('Missing');
  await expect(sheet('Liam').first()).not.toContainText(/Late|Overall/);
  // As it is stored: a box is filled where the student has it, and empty where not.
  const boxes = await page.evaluate(() => {
    const work = window.getAssessments('sci8').find(({ title }) => title === 'Cell Microscope Lab');
    const liam = window.getStudents('sci8').find(({ firstName }) => firstName === 'Liam');
    const { criteria } = window.getRubricById('sci8', work.rubricId);
    const ticks = JSON.parse(localStorage.getItem('gb-rubric-checks-sci8'))[`${liam.id}:${work.id}`];
    const heads = [...document.querySelectorAll('body > [data-measured] header')];
    const own = heads.find(each => each.textContent.includes('Liam')).parentElement;
    const printed = [...own.querySelectorAll('i')].map(each => [
      each.nextSibling.textContent,
      each.textContent === '✓',
    ]);
    const kept = criteria.flatMap(({ checks }) => checks.map(({ id, label }) => [label, ticks.includes(id)]));
    return { printed: printed.sort(), kept: kept.sort() };
  });
  expect(boxes.printed).toEqual(boxes.kept);
  expect(new Set(boxes.kept.map(([, isOn]) => isOn)).size).toBe(2);
});
