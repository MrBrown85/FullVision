// Grade: in a Letter class, Class Results' Average on each row is the Gradebook's Class Average for it, with a student
// Missing (docs/decisions/2026-12-18-class-averages-in-percent.md, 2 and 3). tests/class-results-missing.test.js has the
// answers worked by hand. In Demo Mode.
import { expect, test } from '@playwright/test';
import { NEW_APP, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { average, button, LEVELS, panel } from './new-class-results-page.js';

const grid = page => page.getByRole('grid', { name: 'Scores by competency' });

/** The Gradebook's Class Average on each row of the lab. */
async function classAverages(page) {
  // Only the columns on screen are drawn.
  await grid(page).getByRole('link', { name: LEVELS }).focus();
  const said = await average(page, LEVELS).evaluateAll(all => all.map(each => each.getAttribute('aria-label')));
  return said.map(words => words.slice(`Class Results for ${LEVELS}, `.length).split(': '));
}

/** Each row of Class Results, and its Average. */
const resultRows = page =>
  panel(page)
    .getByRole('table', { name: /^Results by/ })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader') })
    .evaluateAll(rows =>
      rows.map(row => [
        row.querySelector('[role=rowheader]').innerText.trim(),
        row.querySelector('[role=cell]:last-child').innerText.trim(),
      ]),
    );

test('with a student Missing, each row’s Average is the Gradebook’s Class Average', async ({ page }) => {
  // Wide enough to draw every column.
  await page.setViewportSize({ width: 3600, height: 900 });
  await openDemo(page);
  await page.evaluate(() => {
    const course = { id: 'sci8', name: 'Science 8', gradingSystem: 'letter', calcMethod: 'average' };
    localStorage.setItem('gb-courses', JSON.stringify({ sci8: course }));
  });
  await page.goto(NEW_APP + '/gradebook');
  await page.getByRole('tab', { name: 'Competencies' }).click();

  for (const [columns, results, count] of [
    ['Rubrics by Criterion', 'Results by Rubric', 3],
    ['Rubrics by Competency', 'Results by Competency', 6],
  ]) {
    await page.getByLabel('Rubric columns').selectOption(columns);
    await expect.poll(async () => (await classAverages(page)).length).toBe(count);
    const inGradebook = await classAverages(page);
    for (const [, percent] of inGradebook) expect(percent).toMatch(/^\d+%$/);

    await average(page, LEVELS).first().click();
    await expect(panel(page)).toContainText('1 Missing');
    if (results === 'Results by Competency') {
      await button(page, 'Results by Rubric').click();
      await page.getByRole('menuitemradio', { name: 'by Competency', exact: true }).click();
    }
    await expect(button(page, results)).toBeVisible();
    const inResults = await resultRows(page);
    // A competency's column has its code alone.
    for (const [name, percent] of inGradebook) {
      const [, own] = inResults.find(([row]) => row === name || row.startsWith(`${name} `)) ?? [];
      expect(own, name).toMatch(/^\d+%$/);
      // The layer the live one replaced leaves Missing out here.
      if (ON_LIVE_LAYER) expect(own, name).toBe(percent);
      else expect(own, name).not.toBe(percent);
    }
    await page.getByLabel('Close Class Results').click();
  }
});
