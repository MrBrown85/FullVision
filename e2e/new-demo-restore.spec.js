// Restore Class from Backup in Demo Mode: the sample class comes back as a class of its own, with every student and mark,
// and the first is as it was. A signed-in teacher's is in e2e-saves/class-again.spec.js.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 900 } });

/** Every row of the Gradebook: each student, their grade and each mark. A cell with no mark that shows work a student sent
    is as one with nothing: a backup has no work students sent. */
const rows = page =>
  page
    .getByRole('row')
    .evaluateAll(all =>
      all.map(row => [...row.children].map(cell => cell.innerText.replace(/\s+/g, ' ').trim() || '—').join(' | ')),
    );
async function openGradebook(page, course) {
  await page.goto(`${NEW_APP}/gradebook?course=${course}`);
  await expect(page.getByRole('row', { name: /Priya/ })).toBeVisible();
}

test('a backup of the sample class makes a class with the same students, marks and grades', async ({ page }) => {
  await openDemo(page);
  await openGradebook(page, 'sci8');
  const first = await rows(page);
  expect(first.length).toBeGreaterThan(20);

  await page.goto(`${NEW_APP}/class-settings?course=sci8`);
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Class Actions' }).click();
  await page.getByRole('menuitem', { name: 'Download Class Backup' }).click();
  const file = await (await saving).path();
  await page.getByRole('button', { name: 'Restore from Backup' }).click();
  const box = page.getByRole('dialog', { name: 'Restore Class from Backup' });
  await box.getByLabel('Backup File').setInputFiles(file);
  await expect(box.getByRole('status')).toContainText('27 Students');
  await box.getByLabel('Class Name').fill('Science 8 Again');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Science 8 Again', exact: true })).toBeVisible();
  const again = new URL(page.url()).searchParams.get('course');
  expect(again).not.toBe('sci8');

  // The names come with the server's answer.
  await openGradebook(page, again);
  await expect.poll(() => rows(page)).toEqual(first);
  await openGradebook(page, 'sci8');
  await expect.poll(() => rows(page)).toEqual(first);
});
