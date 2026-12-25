// Class Settings' Student Page tab in the new web app. Each test names the lines of docs/plans/class-settings-parity.md it
// holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const question = page => page.getByRole('alertdialog');
const list = page => page.getByRole('region', { name: 'Students', exact: true });
const rowOf = (page, name) => list(page).getByRole('row').filter({ hasText: name });

test.beforeEach(async ({ page }) => {
  // The printer: what is on the paper when it is asked to print.
  await page.addInitScript(() => {
    globalThis.printed = [];
    globalThis.print = () => {
      globalThis.printed.push({ title: document.title, words: document.body.lastElementChild.textContent });
      dispatchEvent(new Event('afterprint'));
    };
  });
  await openDemo(page);
  await page.goto(`${NEW_APP}/class-settings?manage=student-page`);
  await expect(button(page, 'Make and Print 27 Cards')).toBeEnabled();
});

test('drafts are counted, and returned only on a yes (H7, H8)', async ({ page }) => {
  const saved = button(page, 'As Soon As I Save');
  await saved.click();
  await expect(question(page)).toContainText('Return 2 Grades Now?');
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(saved).toHaveAttribute('aria-pressed', 'false');
  await saved.click();
  await question(page).getByRole('button', { name: 'Return and Change' }).click();
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  // None waits now, so turning the page off asks nothing.
  await page.getByRole('switch', { name: 'Student Page' }).click();
  await expect(page.getByText('Off for this class.')).toBeVisible();
  await expect(button(page, 'Print Sticker Sheets')).toBeVisible();
  await expect(list(page)).toHaveCount(0);
});

test('with no choice made neither way is marked, and looking chooses nothing (H6)', async ({ page }) => {
  const stored = () => page.evaluate(() => window.getReturnSettings('sci8').return_grades);
  await page.evaluate(() =>
    window.saveCourseConfig('sci8', { ...window.getCourseConfig('sci8'), return_grades: null }),
  );
  await page.reload();
  const ways = page.getByRole('group', { name: 'Return Grades' });
  await expect(page.getByText('Until you do, a grade shows as soon as you save it.')).toBeVisible();
  await expect(ways.getByRole('button', { pressed: true })).toHaveCount(0);
  expect(await stored()).toBeNull();
  await button(page, 'When I Return Them').click();
  await expect(ways.getByRole('button', { pressed: true })).toHaveText('When I Return Them');
  // As it was kept, not as the open page has it.
  await page.reload();
  await expect(ways.getByRole('button', { pressed: true })).toHaveText('When I Return Them');
  expect(await stored()).toBe('on_return');
});

test('cards print once, their codes are kept nowhere, and a replaced one asks (I2-I9, J2)', async ({ page }) => {
  await button(page, 'Make and Print 27 Cards').click();
  await expect(page.getByText('27 cards went to the printer.')).toBeVisible();
  const [first] = await page.evaluate(() => globalThis.printed);
  expect(first.title).toContain('Student Cards');
  const code = /type([A-Z0-9]{4}-?[A-Z0-9]{4})/.exec(first.words)[1];
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(code);
  await expect(list(page)).not.toContainText(code);
  await expect(page.getByText('27 of 27 printed')).toBeVisible();
  await button(page, 'Print Again').click();
  await expect.poll(() => page.evaluate(() => globalThis.printed.length)).toBe(2);
  await button(page, 'Amara Osei').click();
  await button(page, 'Replace and Show').click();
  await expect(question(page)).toContainText('Amara’s card stops working as soon as the new one is made.');
  await question(page).getByRole('button', { name: 'Replace and Show' }).click();
  await expect(page.getByRole('dialog', { name: 'Amara Osei’s Card' })).toContainText('Card 2');
  await page.keyboard.press('Escape');
  await expect(rowOf(page, 'Amara Osei')).toContainText('Card 2 · Reissued');
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('tab', { name: 'Student Page' }).click();
  await expect(button(page, 'New Codes for This Class')).toBeEnabled();
  await expect(button(page, 'Print Again')).toHaveCount(0);
});

test('one press makes one set, ticked students are replaced once asked, and locks come off (I11 I14 J9)', async ({
  page,
}) => {
  await button(page, 'Make and Print 27 Cards').evaluate(press => [press.click(), press.click()]);
  await expect(page.getByText('27 of 27 printed')).toBeVisible();
  const cards = () => page.evaluate(() => JSON.parse(localStorage.getItem('gb-student-cards-sci8')));
  expect((await cards()).map(({ seq }) => seq)).toEqual(Array(27).fill(1));
  expect(await page.evaluate(() => globalThis.printed.length)).toBe(1);

  for (const name of ['Priya Kaur', 'Jas Gill']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await button(page, 'Replace and Print').click();
  await expect(question(page)).toContainText('Replace Cards for 2 Students?');
  await expect(question(page)).toContainText('2 cards stop working now.');
  await question(page).getByRole('button', { name: 'Replace and Print' }).click();
  await expect(rowOf(page, 'Priya Kaur')).toContainText('Card 2');
  await expect(page.getByRole('toolbar', { name: 'Selected students' })).toHaveCount(0);
  expect((await cards()).filter(({ seq }) => seq === 2)).toHaveLength(2);

  // Three students have tried wrong codes too often: five in a row, or fifteen in a week.
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-student-cards-sci8'));
    const tries = [
      { wrong_tries: 5, wrong_tries_7d: 5 },
      { wrong_tries: 1, wrong_tries_7d: 15 },
      { wrong_tries: 5, wrong_tries_7d: 6 },
    ];
    tries.forEach((each, at) => Object.assign(all[at], each, { locked_at: new Date().toISOString() }));
    localStorage.setItem('gb-student-cards-sci8', JSON.stringify(all));
  });
  await page.reload();
  const locked = list(page).getByRole('button', { name: /^Unlock .*’s Card$/ });
  await expect(locked).toHaveCount(3);
  await expect(list(page).getByText('Locked: 15 wrong tries')).toBeVisible();
  await locked.first().click();
  await expect(locked).toHaveCount(2);
  await button(page, 'Unlock All').click();
  await expect(locked).toHaveCount(0);
  await expect(button(page, 'Unlock All')).toHaveCount(0);
  expect((await cards()).some(({ locked_at: at }) => at)).toBe(false);
});

test('a student’s own setting wins, reaches only those shown, and undoes (H19, J7, J8, J10, J15, J16)', async ({
  page,
}) => {
  for (const name of ['Priya Kaur', 'Jas Gill']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await button(page, 'Hide Overall Grade').click();
  await expect(rowOf(page, 'Priya Kaur')).toContainText('Hidden');
  await expect(button(page, 'Hidden for Jas and Priya')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(rowOf(page, 'Priya Kaur')).toContainText('Shown · Class');
  await button(page, 'Not Printed 27').click();
  await expect(page.getByRole('toolbar', { name: 'Selected students' })).toHaveCount(0);
  await button(page, 'Priya Kaur').click();
  await button(page, 'Paused').click();
  await expect(rowOf(page, 'Priya Kaur')).toContainText('Page Paused');
  await page.reload();
  await expect(rowOf(page, 'Priya Kaur')).toContainText('Page Paused');
});

test('each student has a sheet of stickers, and one keeps the same code (I21, I24)', async ({ page }) => {
  await button(page, 'Print Sticker Sheets').click();
  await button(page, 'Print 27 Pages').click();
  await expect.poll(() => page.evaluate(() => globalThis.printed[0]?.words)).toContain('Amara O.Science 8');
  const codes = () =>
    page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.includes('scan-labels'))));
  const before = await codes();
  await button(page, 'Cancel').click();
  await button(page, 'Print Sticker Sheets').click();
  await expect(button(page, 'Print 27 Pages')).toBeVisible();
  expect(await codes()).toBe(before);
  await button(page, 'New Code for Cece').click();
  await question(page).getByRole('button', { name: 'Make New Code' }).click();
  await expect(button(page, 'Print Cece’s Sheet')).toBeVisible();
  expect(await codes()).not.toBe(before);
});

test('Preview as Student opens the student’s own page (H24, H26, H33)', async ({ page }) => {
  await button(page, 'Open Preview').click();
  await expect(page.locator('#preview-student')).toContainText('Cece');
  // Turned off, on another device say: the preview no longer shows what the student sees.
  await page.evaluate(() => window.saveReturnSettings('sci8', { student_page_enabled: false }));
  await expect(page.locator('#preview-student')).toHaveCount(0);
});
