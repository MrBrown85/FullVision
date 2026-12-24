// Deleting on the rebuilt Assignments page, in Demo Mode. It names the lines of docs/plans/assignments-parity.md it
// covers. What each delete takes and what it leaves is tests/deletes-take-only-their-own.test.js.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const LAB = 'Cell Microscope Lab';
const card = page => page.getByRole('article', { name: LAB, exact: true });
const ask = (page, name) => page.getByRole('alertdialog', { name });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
});

async function deleteLab(page) {
  await card(page).hover();
  await card(page)
    .getByRole('button', { name: `More for ${LAB}` })
    .click();
  await expect(page.getByRole('menuitem', { name: 'Delete…' })).toBeInViewport({ ratio: 1 }); // the last of a long menu (E1)
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
}
async function openMore(page, item) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

test('asks first, puts work back with Undo and with ⌘Z, and keeps it in Recently Deleted (N23 N25 N27 B13)', async ({
  page,
}) => {
  await deleteLab(page);
  await expect(ask(page, `Delete “${LAB}”?`)).toContainText('You can restore it there for 30 days.');
  await expect(ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeVisible();
  await deleteLab(page);
  await ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Delete' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card(page)).toContainText('27 Returned');
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Recently Deleted' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await deleteLab(page);
  await ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Delete' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(card(page)).toContainText('27 Returned');
});

test('restores from the list, and Delete Forever asks again and leaves nothing to restore (N27 N28 N29)', async ({
  page,
}) => {
  await deleteLab(page);
  await ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Delete' }).click();
  await openMore(page, 'Recently Deleted');
  const list = page.getByRole('dialog', { name: 'Recently Deleted' });
  await expect(list).toContainText('30 days left');
  await list.getByRole('button', { name: 'Restore' }).click();
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(card(page)).toContainText('27 Returned');
  await deleteLab(page);
  await ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Delete' }).click();
  await openMore(page, 'Recently Deleted');
  await list.getByRole('button', { name: `Delete Forever: ${LAB}` }).click();
  await expect(ask(page, `Delete “${LAB}” Forever?`)).toContainText('can’t come back.');
  await ask(page, `Delete “${LAB}” Forever?`).getByRole('button', { name: 'Delete Forever' }).click();
  await expect(list).toContainText('Nothing is here.');
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test('a module goes and its work stays, and so does a rubric’s work (F12 O21 O22 O24)', async ({ page }) => {
  await page.getByRole('button', { name: 'More for Cells & Body Systems', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete Module' }).click();
  await expect(ask(page, 'Delete Module')).toContainText('7 assessment(s) use this module.');
  await ask(page, 'Delete Module').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('button', { name: /^Cells & Body Systems, / })).toHaveCount(0);
  await expect(card(page)).toContainText('27 Returned');
  await openMore(page, 'Rubrics');
  const bank = page.getByRole('dialog', { name: 'Rubric Bank' });
  await bank.getByRole('button', { name: /^Lab Investigation Rubric/ }).click();
  await bank.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete Rubric' }).click();
  const box = page.getByRole('dialog', { name: 'Delete Lab Investigation Rubric?' });
  await expect(box).toContainText(`${LAB}`);
  await expect(box).toContainText('27 Students Scored');
  await expect(box.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await box.getByRole('button', { name: 'Delete Rubric' }).click();
  await expect(bank.getByText('Lab Investigation Rubric')).toHaveCount(0);
  await bank.getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toBeVisible();
});

test('a rubric waits in Recently Deleted, and comes back with an assessment that needs it (O22 O24)', async ({
  page,
}) => {
  const name = 'Lab Investigation Rubric';
  await deleteLab(page);
  await ask(page, `Delete “${LAB}”?`).getByRole('button', { name: 'Delete' }).click();
  await openMore(page, 'Rubrics');
  const bank = page.getByRole('dialog', { name: 'Rubric Bank' });
  await bank.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await bank.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete Rubric' }).click();
  const box = page.getByRole('dialog', { name: `Delete ${name}?` });
  await expect(box).toContainText('You can restore it there for 30 days.');
  await box.getByRole('button', { name: 'Delete Rubric' }).click();
  await bank.getByRole('button', { name: 'Close' }).click();
  await openMore(page, 'Recently Deleted');
  const list = page.getByRole('dialog', { name: 'Recently Deleted' });
  await expect(list).toContainText('Rubric · Deleted');
  await expect(list.getByRole('button', { name: `Delete Forever: ${LAB}` })).toBeVisible();
  await expect(list.getByRole('button', { name: `Delete Forever: ${name}` })).toHaveCount(0); // the assessment needs it
  await list.getByRole('button', { name: 'Restore' }).last().click();
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(card(page)).toContainText('27 Returned');
  await expect(card(page)).toContainText(name);
});

test('the calendar deletes the same way, and its own Undo has nothing of it (Z8)', async ({ page }) => {
  await page
    .getByRole('button', { name: 'View: Assess' })
    .or(page.getByRole('tab', { name: 'Calendar' }))
    .first()
    .click();
  const item = page.getByRole('menuitemradio', { name: 'Calendar' });
  if (await item.count()) await item.click();
  const bar = page.getByRole('button', { name: /^Light Refraction Lab, / });
  await bar.first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await ask(page, 'Delete “Light Refraction Lab”?').getByRole('button', { name: 'Delete' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Today', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(1); // the message's
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(bar.first()).toBeVisible();
});
