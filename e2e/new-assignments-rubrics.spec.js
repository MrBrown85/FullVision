// The Rubric Bank over the rebuilt Assignments page (features/rubric-bank/), in Demo Mode. It names the lines of
// docs/plans/assignments-parity.md it covers. What a save moves is features/rubric-bank/tests/saving.test.ts.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const bank = page => page.getByRole('dialog', { name: 'Rubric Bank' });

async function openBank(page) {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rubrics' }).click();
  await expect(bank(page)).toBeVisible();
}

test('finds a rubric by the keyboard, asks before a weight that moves grades, and undoes it (O4 O6 O18 U4)', async ({
  page,
}) => {
  await openBank(page);
  await bank(page).getByRole('searchbox').or(bank(page).getByRole('textbox')).first().fill('Lab Inv');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const editor = page.getByRole('dialog', { name: 'Edit Rubric' });
  await editor.getByRole('button', { name: 'Weight and Points' }).first().click();
  await editor
    .getByRole('textbox', { name: 'Weight' })
    .or(editor.getByRole('spinbutton', { name: 'Weight' }))
    .first()
    .fill('2');
  await editor.getByRole('button', { name: 'Save Rubric' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Change How This Counts?' });
  await expect(ask).toContainText(
    /has scores for \d+ students on 8 assessments\. This changes students’ grades\. You can undo it\./,
  );
  await ask.getByRole('button', { name: 'Save Changes' }).click();
  await expect(editor).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rubrics' }).click();
  await expect(bank(page).getByText('Weight 1').first()).toBeVisible();
  await expect(bank(page).getByText('Weight 2')).toHaveCount(0);
});

test('starts a new assessment on the rubric chosen (O15)', async ({ page }) => {
  await openBank(page);
  await bank(page)
    .getByRole('button', { name: /^Research Project Rubric/ })
    .click();
  await bank(page).getByRole('button', { name: 'Use in New Assessment' }).click();
  await expect(page).toHaveURL(/\/new-assessment|rubric=/);
  await expect(page.getByText('Research Project Rubric').first()).toBeVisible();
});
