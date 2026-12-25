// The Rubric Bank over the rebuilt Assignments page (features/rubric-bank/), in Demo Mode. It names the lines of
// docs/plans/assignments-parity.md it covers. What a save moves is features/rubric-bank/tests/saving.test.ts.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const bank = page => page.getByRole('dialog', { name: 'Rubric Bank' });

async function openBank(page, isOpen = false) {
  if (!isOpen) await openDemo(page);
  await page.goto(NEW_APP + '/assignments');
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

test('a scored criterion is taken off here, and stays in the other class with its scores unless ticked to go (P16 Q20)', async ({
  page,
}) => {
  await openDemo(page);
  // The other class gets a linked copy of the lab rubric, with one student scored on its first criterion.
  const other = await page.evaluate(() => {
    const read = key => JSON.parse(localStorage.getItem(key) ?? 'null');
    const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const there = 'sci8b';
    const own = { name: 'Science 8', gradingSystem: 'proficiency' };
    keep('gb-courses', { sci8: { ...own, id: 'sci8', block: 'A' }, [there]: { ...own, id: there, block: 'B' } });
    keep('gb-config', { activeCourse: 'sci8' });
    for (const part of ['students', 'learningmap']) keep(`gb-${part}-${there}`, read(`gb-${part}-sci8`));
    const rubrics = read('gb-rubrics-sci8').map(each =>
      each.name.startsWith('Lab Inv') ? { ...each, copyGroup: 'lab' } : each,
    );
    const lab = rubrics.find(({ copyGroup }) => copyGroup === 'lab');
    const criteria = lab.criteria.map((row, at) => ({ ...row, id: `there${at}`, tagIds: [], checks: [] }));
    keep('gb-rubrics-sci8', rubrics);
    keep(`gb-rubrics-${there}`, [...(read(`gb-rubrics-${there}`) ?? []), { ...lab, id: 'copy', criteria }]);
    const piece = {
      id: 'work',
      title: 'Lab There',
      date: '2026-10-10',
      type: 'summative',
      tagIds: [],
      rubricId: 'copy',
    };
    keep(`gb-assessments-${there}`, [...(read(`gb-assessments-${there}`) ?? []), piece]);
    const scores = read(`gb-scores-${there}`) ?? {};
    const { id } = read(`gb-students-${there}`)[0];
    keep(`gb-scores-${there}`, {
      ...scores,
      [id]: [...(scores[id] ?? []), { id: 'one', assessmentId: 'work', tagId: 'there0', score: 3 }],
    });
    return { there, id, rows: criteria.length };
  });
  await openBank(page, true);
  await bank(page).getByRole('searchbox').or(bank(page).getByRole('textbox')).first().fill('Lab Inv');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const editor = page.getByRole('dialog', { name: 'Edit Rubric' });
  await editor.getByRole('button', { name: 'Weight and Points' }).first().click();
  await page.getByRole('button', { name: 'Remove Criterion' }).click();
  await page.getByRole('button', { name: 'Remove and drop scores' }).click();
  await editor.getByRole('button', { name: 'Save Rubric' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  const stored = () =>
    page.evaluate(({ there, id }) => {
      const read = part => JSON.parse(localStorage.getItem(`gb-${part}-${there}`));
      const rows = read('rubrics')
        .find(each => each.id === 'copy')
        .criteria.map(row => row.id);
      return [rows.includes('there0'), rows.length, read('scores')[id].find(each => each.id === 'one')?.score];
    }, other);
  await expect(page.getByText('Updated the rubric in')).toBeVisible();
  // Gone here, and there it stands with its score.
  const here = await page.evaluate(() => JSON.parse(localStorage.getItem('gb-rubrics-sci8'))[0].criteria.length);
  expect([here, await stored()]).toEqual([other.rows - 1, [true, other.rows, 3]]);
});
