// A teacher on their first day: an account with nothing in it, a first class, student, assessment and score, and all of it there
// again on a second device. The new layer only: today's gives a new account its row another way.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ask, quoted } from './local-database.js';
import { signInAs, signOut } from './saves.js';
import { IS_NEW } from './where.js';

const test = base.extend({ page: async ({ page }, use, info) => (await use(page), await signOut(page, info)) });
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** The one student's cell for the one piece of work. */
const cellOf = page =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: /Ada Birch/ }) })
    .locator('[data-column]')
    .last();

test('a new account makes its first class, and a score in it is stored and is there on another device', async ({
  page,
  browser,
  contextOptions,
  baseURL,
}, info) => {
  test.skip(!IS_NEW, 'The new layer only');
  const [teacher, id] = [`new.${randomUUID()}@example.com`, randomUUID()];
  await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(teacher)})`);
  const saves = { sent: [], onSave: null };
  await signInAs(page, teacher, saves);
  await page.getByRole('link', { name: 'Create a Class' }).click();
  await button(page, 'Grade 8').click();
  await page.getByRole('checkbox', { name: /^Science 8/ }).check();
  await button(page, 'Next').click();
  await page.getByLabel('Class Name').fill('My First Class');
  await button(page, 'Create Class').click();
  await expect(page.getByRole('heading', { level: 1, name: 'My First Class' })).toBeVisible();

  await button(page, 'Add Student').click();
  const form = page.getByRole('form', { name: 'Add Student' });
  await form.getByLabel('First name', { exact: true }).fill('Ada');
  await form.getByLabel('Last name').fill('Birch');
  await button(form, 'Save').click();
  await expect(form).toBeHidden();

  await page.goto('/gradebook');
  await page.getByRole('link', { name: '+ New Assessment' }).first().click();
  await page.getByRole('textbox', { name: 'Assignment Title' }).fill('First Quiz');
  await button(page, 'Points').click();
  await button(page, 'Create Assessment').click();

  await cellOf(page).click();
  await page.keyboard.type('73');
  await page.keyboard.press('Enter');
  const stored = () =>
    ask(`select count(*) from fv.mark_part m join fv.class_adult a on a.class_id = m.class_id
          where a.teacher_id = ${quoted(id)} and m.part = 'score' and m.points = 73`);
  await expect.poll(stored).toBe('1');

  const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
  const second = await context.newPage();
  await signInAs(second, teacher, { sent: [], onSave: null });
  await second.goto('/gradebook');
  await expect(cellOf(second)).toHaveText(/^73/);
  await signOut(second, info);
  await context.close();
});
