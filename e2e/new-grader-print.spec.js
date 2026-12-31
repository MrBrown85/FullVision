// Print from the rebuilt Grader, in Demo Mode: the app's own print box over it, on the student who is open, and the mark by
// their name after it. The lines are grader-parity.md (git tag before-lean)'s.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { comment, grader, HANNAH, nameShown, openGradebook, openGrader } from './new-grader.js';

const WORK = 'Cell Microscope Lab';
const box = page => page.getByRole('dialog', { name: 'Print Rubrics' });
const stamp = page =>
  grader(page)
    .locator('header')
    .getByText(/Printed/);
async function openPrint(page) {
  await grader(page).getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Print Rubrics' }).click();
}

test('prints this student with what was just typed, comes back marked with no reload, and Undo takes it off (U1 U2)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.printedText = document.querySelector('body > [data-measured]').textContent;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await openDemo(page);
  await openGradebook(page);
  await openGrader(page, HANNAH, WORK);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => (window.isSamePage = true));
  await expect(stamp(page)).toBeHidden();

  // Closed with nothing printed, it comes back to the same student, and what was typed is saved.
  await comment(page).fill('Clear labels.');
  await openPrint(page);
  await expect(box(page)).toContainText('This Student · Hannah Berg');
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await expect(nameShown(page)).toHaveText(HANNAH);
  await expect(comment(page)).toHaveValue('Clear labels.');
  await expect(stamp(page)).toBeHidden();

  await openPrint(page);
  await box(page).getByRole('button', { name: 'Print 1 Page' }).click();
  // The comment is a draft, which this class returns first.
  await page.getByRole('button', { name: 'Return It, Then Print' }).click();
  await expect(box(page)).toBeHidden();
  expect(await page.evaluate(() => window.printedText)).toContain('Clear labels.');
  await expect(nameShown(page)).toHaveText(HANNAH);
  await expect(stamp(page)).toHaveText(/^Printed [A-Z][a-z]{2} \d+$/);
  await expect(page.getByText('Marked 1 rubric as printed.')).toBeVisible();
  await grader(page).getByRole('button', { name: 'Undo' }).click();
  await expect(stamp(page)).toBeHidden();
  await expect(nameShown(page)).toHaveText(HANNAH);
  expect(await page.evaluate(() => window.isSamePage)).toBe(true);
});
