// Print Grades in the rebuilt Gradebook (features/grades-print/), in Demo Mode. It names the lines of
// gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';

test.use({ viewport: { width: 1366, height: 657 } });

const box = page => page.getByRole('dialog', { name: 'Print Grades' });
const toggle = (page, row, name) => box(page).getByRole('group', { name: row }).getByRole('button', { name });

async function openPrintGrades(page) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Print Grades', 'Export']);
  await page.getByRole('menuitem', { name: 'Print Grades' }).click();
  await expect(box(page)).toBeVisible();
}

/** The size of each page of the PDF the browser makes, in points. */
async function pdfPages(page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(
    ([, wide, tall]) => `${wide} ${tall}`,
  );
}

test('prints as many pages as it says, and opens the way the class was last printed (M1 M2 M4 M7 M9)', async ({
  page,
  browserName,
}) => {
  /** Playwright makes a PDF in Chromium alone, so the paper itself is not checked in Safari's or Firefox's engine. */
  const comesOut = async (pages, paper) => {
    if (browserName === 'chromium') expect(await pdfPages(page)).toEqual(Array(pages).fill(paper));
  };
  await openDemo(page);
  await page.goto(`${NEW_APP}/gradebook`);
  const [letter, legal] = ['612 792', '612 1008'];

  await openPrintGrades(page);
  await expect(box(page)).toContainText('27 Students · 51 Columns');
  await expect(box(page)).toContainText('Page 1 of 4');
  await expect(box(page).getByRole('button', { name: 'Print 4 Pages' })).toBeEnabled();
  await comesOut(4, letter);

  await toggle(page, 'Sheet', 'Blank Attendance').click();
  await expect(box(page).getByLabel('Term')).toBeDisabled();
  await expect(box(page).getByRole('button', { name: 'Print 1 Page' })).toBeEnabled();
  await comesOut(1, letter);

  await toggle(page, 'Sheet', 'Blank Gradebook').click();
  await toggle(page, 'Paper', 'Legal').click();
  await expect(box(page)).toContainText('change it to Legal');
  await box(page).getByLabel('Show As').selectOption('Name Only');
  await expect(box(page).getByRole('button', { name: 'Print 3 Pages on Legal' })).toBeEnabled();
  await comesOut(3, legal);

  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await openPrintGrades(page);
  await expect(toggle(page, 'Paper', 'Legal')).toHaveAttribute('aria-pressed', 'true');
  await expect(box(page).getByLabel('Show As')).toHaveValue('name');
  await expect(toggle(page, 'Sheet', 'Grades')).toHaveAttribute('aria-pressed', 'true');
});

test('prints what the filters leave, names the file, and puts the page’s title back (M4 M12)', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.printedAs = document.title;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await openDemo(page);
  await page.goto(`${NEW_APP}/gradebook`);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const filter = page.getByRole('group', { name: 'Filter', exact: true });
  await filter.getByRole('group', { name: 'Category' }).getByRole('checkbox').first().check();
  await page.keyboard.press('Escape');

  await openPrintGrades(page);
  await box(page).getByLabel('Assessments').selectOption('Shown in the Gradebook');
  await expect(box(page)).not.toContainText('51 Columns');
  await box(page).getByLabel('Term').selectOption({ index: 1 });
  await box(page)
    .getByRole('button', { name: /^Print \d+ Page/ })
    .click();
  await expect(box(page)).toBeHidden();
  expect(await page.evaluate(() => window.printedAs)).toMatch(/^Grades – Science 8 .*Year to Date$/);
  await expect(page).toHaveTitle('FullVision — Gradebook');
});
