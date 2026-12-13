import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* Gradebook fixes from the Nov 3 UI audit: headers sit over their own
   columns, the student card fits the window and names the student, its
   counts don't read like scores, and the Filter button sits inside Search.
   Demo Mode, Science 8. */
test.use({ viewport: { width: 1440, height: 900 } });

async function openGradebook(page, mode) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  if (mode) await page.evaluate(m => localStorage.setItem('gb_rubricColumns_sci8', m), mode);
  await page.evaluate(() => window.Router.navigate('/gradebook?course=sci8'));
  await page.locator('[data-action="setView"][data-mode="detailed"]').click();
}

for (const mode of ['criteria', 'competencies']) {
  test('each assessment header ends where its columns end (' + mode + ')', async ({ page }) => {
    await openGradebook(page, mode);
    // Every assessment header starts on a column edge, and the last one
    // ends with the last column.
    const drift = await page.evaluate(() => {
      const lefts = Array.from(document.querySelectorAll('.gb-grid-tag-header')).map(
        t => t.getBoundingClientRect().left,
      );
      const groups = Array.from(document.querySelectorAll('.gb-grid-assess-group'));
      const out = groups.map(g => {
        const l = g.getBoundingClientRect().left;
        return Math.min(...lefts.map(x => Math.abs(x - l)));
      });
      const lastTag = document.querySelectorAll('.gb-grid-tag-header');
      out.push(
        Math.abs(
          groups[groups.length - 1].getBoundingClientRect().right -
            lastTag[lastTag.length - 1].getBoundingClientRect().right,
        ),
      );
      return out;
    });
    expect(drift.length).toBeGreaterThan(3);
    expect(Math.max(...drift)).toBeLessThan(2);
  });
}

test('turning a filter on leaves the search box where it was', async ({ page }) => {
  await openGradebook(page);
  const search = page.locator('.gb-search-input');
  const before = (await search.boundingBox()).x;
  await page.locator('.atb-filter-btn').click();
  await page.locator('.gbf-panel [role="checkbox"]').first().click();
  await expect(page.locator('.atb-filter-btn.has-filters')).toBeVisible();
  expect(Math.abs((await search.boundingBox()).x - before)).toBeLessThan(1);
});
