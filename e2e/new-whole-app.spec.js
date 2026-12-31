// What belongs to the whole of the new web app and not to a page (docs/plans/settings-parity.md, "The Whole App"). Each
// test names its line there.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const LINE = 'Offline. Changes will be saved when you reconnect.';

for (const colorScheme of ['light', 'dark'])
  test(`no internet: a line across the top, covering nothing, until it is back, ${colorScheme} (J4)`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openDemo(page);
    await page.setViewportSize({ width: 320, height: 640 });
    const line = page.getByText(LINE);
    for (const go of ['Settings', null]) {
      if (go) {
        await page.getByRole('button', { name: 'Account menu' }).click();
        await page.getByRole('menuitem', { name: go }).click();
      } else await page.goBack();
      const top = async () => (await page.getByRole('main').boundingBox()).y;
      const before = await top();
      await context.setOffline(true);
      await expect(line).toBeVisible();
      const { y, height } = await line.boundingBox();
      expect(y).toBe(0);
      expect(await top()).toBe(before + height);
      expect((await page.getByRole('button', { name: 'Account menu' }).boundingBox()).y).toBeGreaterThan(height);
      expect(await line.evaluate(each => each.scrollWidth <= each.clientWidth)).toBe(true);
      const { violations } = await new AxeBuilder({ page }).include('nav').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(violations).toEqual([]);
      await context.setOffline(false);
      await expect(line).toHaveCount(0);
      expect(await top()).toBe(before);
    }
  });

test('a link opens the same class and student whichever way it spells the class', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() =>
    window.saveCourses({ ...window.COURSES, art: { ...window.COURSES.sci8, id: 'art', name: 'Art 9' } }),
  );
  const picker = page.getByRole('complementary', { name: 'Student roster' }).getByLabel('Select course');
  for (const spelling of ['course', 'class']) {
    // From another class, by this spelling too.
    await page.goto(`${NEW_APP}/dashboard?${spelling}=art`);
    await expect(picker).toHaveValue('art');
    await page.goto(`${NEW_APP}/student?id=st1&${spelling}=sci8`);
    await expect(picker).toHaveValue('sci8');
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Cece Adeyemi');
  }
});
