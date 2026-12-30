// Demo Mode left while its class is being made has the whole class on the next page (shared/data-demo.ts). In WebKit the
// page being left makes the class without the curriculum bank: 40 assessments, not 52.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

for (const { app, site, next, size, seen } of [
  {
    app: 'the new app',
    site: NEW_APP,
    next: '/gradebook',
    size: { width: 1280, height: 720 },
    seen: page => page.getByText('Plant Growth Quick Check').first(),
  },
  {
    app: 'the phone app',
    site: '',
    next: '/teacher-mobile/',
    size: { width: 390, height: 844 },
    seen: page => page.locator('.m-tab-item[data-tab="students"]'),
  },
])
  test(`${app}: a quick click away from Demo Mode still gives the whole class`, async ({ page }) => {
    await page.setViewportSize(size);
    let answer;
    const left = new Promise(resolve => (answer = resolve));
    await page.route('**/curriculum_by_course.json', async route => {
      await left;
      await route.continue().catch(() => {}); // the first page's request went with it
    });
    const asked = page.waitForRequest('**/curriculum_by_course.json');
    await page.goto(site + '/login.html?demo=1', { waitUntil: 'commit' });
    await asked;
    await page.goto(site + next, { waitUntil: 'commit' });
    answer();
    const made = () =>
      page.evaluate(() => {
        const read = part => JSON.parse(localStorage.getItem(`gb-${part}-sci8`));
        return [read('assessments')?.length, read('learningmap')?.sections.length];
      });
    await expect.poll(made).toEqual([52, 27]);
    await page.reload();
    await expect(seen(page)).toBeAttached();
    expect(await made()).toEqual([52, 27]);
  });
