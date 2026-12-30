// Printing reports when the server can't say the class is up to date. The teacher is asked first (docs/plans/
// reporting-print-parity.md, Z18): a No prints nothing and keeps no copy, and a Yes prints and keeps one.
import { ask, quoted } from './local-database.js';
import { giveQuiz, hearOf, leavesNothing, ownClass } from './own-class.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');
leavesNothing(test);

const button = (page, name) => page.getByRole('button', { name, exact: true });

test('a class that can’t be checked is printed only on a Yes, and a No keeps no copy', async ({ page }) => {
  const own = await ownClass('Printed Offline', [{ firstName: 'Quillan', lastName: 'Kemp' }]);
  const { id } = own;
  await giveQuiz(own, 'Map Quiz', 12);
  const copies = () => ask(`select count(distinct copy_id) from fv.printed where class_id = ${quoted(id)}`);
  const printed = () => page.evaluate(() => window.printedTimes);
  await hearOf(page, id);
  await page.goto(`/reports?course=${id}&tab=progress`);
  await expect(page.getByRole('complementary', { name: 'Student roster' })).toContainText('Quillan Kemp');
  await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  // The browser's print box can't be driven.
  await page.evaluate(() => {
    window.printedTimes = 0;
    window.print = () => {
      window.printedTimes += 1;
      dispatchEvent(new Event('afterprint'));
    };
  });
  await page.locator('[data-print-button]').click();
  const print = page.getByRole('dialog', { name: 'Print Reports' }).getByRole('button', { name: /^Print \d+ Pages?$/ });
  const question = page.getByRole('alertdialog', { name: 'Print Reports' });
  await expect(print).toBeEnabled();
  await page.context().setOffline(true);
  await print.click();
  await expect.poll(async () => (await question.count()) + (await printed())).toBeGreaterThan(0);
  expect(await printed()).toBe(0);
  await expect(question).toContainText('Couldn’t confirm this class is up to date. Print the saved copy anyway?');
  await button(question, 'Cancel').click();
  await expect(question).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(button(page, 'All changes saved')).toBeAttached({ timeout: 45_000 });
  expect([await printed(), await copies()]).toEqual([0, '0']);

  await page.context().setOffline(true);
  await print.click();
  await button(question, 'Print').click();
  await expect.poll(printed).toBe(1);
  await page.context().setOffline(false);
  await expect.poll(copies, { timeout: 45_000 }).toBe('1');
});
