// What the rebuilt Assignments page brings from another class (features/assignments/), in Demo Mode with a second class
// beside its own. It names the lines of assignments-parity.md (git tag before-lean) it covers.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

/** Block B of the demo's course, with its students and nothing else, open on Assignments. */
async function openBlockB(page) {
  await openDemo(page);
  await page.evaluate(() => {
    const own = { name: 'Science 8', gradingSystem: 'proficiency' };
    const courses = { sci8: { ...own, id: 'sci8', block: 'A' }, sci8b: { ...own, id: 'sci8b', block: 'B' } };
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: 'sci8b' }));
    for (const part of ['students', 'learningmap'])
      localStorage.setItem(`gb-${part}-sci8b`, localStorage.getItem(`gb-${part}-sci8`));
    localStorage.setItem('gb-categories-sci8b', JSON.stringify([{ id: 'own', name: 'Our Own', weight: 100 }]));
    localStorage.setItem('gb-assessments-sci8b', '[]');
  });
  await page.goto(NEW_APP + '/assignments');
}

test('adds work from another class, asking for a category first, and never a score (N5 N13 N14 N19)', async ({
  page,
}) => {
  await openBlockB(page);
  await page.getByRole('button', { name: 'More Ways to Add' }).click();
  await page.getByRole('menuitem', { name: 'Add From Another Class' }).click();
  const box = page.getByRole('dialog', { name: 'Add From Another Class' });
  await box.getByRole('textbox').or(box.getByRole('searchbox')).fill('Lab');
  await box.getByRole('checkbox', { name: /^Cell Microscope Lab/ }).check();
  await box.getByRole('checkbox', { name: /^Light Refraction Lab/ }).check();
  await box.getByRole('button', { name: 'Add 2' }).click();
  const check = page.getByRole('dialog', { name: 'Check Before Adding' });
  await check.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(check).toBeVisible(); // a category has to be picked in each
  for (const list of await check.getByRole('combobox').all()) await list.selectOption({ label: 'Our Own' });
  await check.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^Added 2 assessments from /)).toBeVisible();
  await expect(page.getByText('Cell Microscope Lab')).toBeVisible();
  await expect(page.getByText(/\d+ (Returned|To Return)/)).toHaveCount(0);
});
