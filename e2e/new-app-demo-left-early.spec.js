// Demo Mode left while its class is being made has the whole class on the next page (shared/data-demo.ts). In WebKit the
// page being left makes the class without the curriculum bank: 40 assessments, not 52.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

for (const [app, site] of [
  ['the new app', NEW_APP],
  ["today's app", ''],
])
  test(`${app}: a quick click away from Demo Mode still gives the whole class`, async ({ page }) => {
    let answer;
    const left = new Promise(resolve => (answer = resolve));
    await page.route('**/curriculum_by_course.json', async route => {
      await left;
      await route.continue().catch(() => {}); // the first page's request went with it
    });
    const asked = page.waitForRequest('**/curriculum_by_course.json');
    await page.goto(site + '/login.html?demo=1', { waitUntil: 'commit' });
    await asked;
    await page.goto(site + '/gradebook', { waitUntil: 'commit' });
    answer();
    const made = () =>
      page.evaluate(() => {
        const read = part => JSON.parse(localStorage.getItem(`gb-${part}-sci8`));
        return [read('assessments')?.length, read('learningmap')?.sections.length];
      });
    await expect.poll(made).toEqual([52, 27]);
    await page.reload();
    await expect(page.getByText('Plant Growth Quick Check').first()).toBeAttached();
    expect(await made()).toEqual([52, 27]);
  });
