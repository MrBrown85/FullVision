// A save the server can't take, as a teacher meets it: the rest go in, the sync dot says so, Sign Out asks first, and
// nothing is dropped. The new layer only; database/tests/set-aside.test.mjs has the rules, one by one.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { CORS, expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const dot = (page, words) => page.getByRole('button', { name: words });
const PROBLEM = "Some changes couldn't be saved";

/** Turns down, as the database would, every request that holds one of these changes. */
const turnDown =
  isBad =>
  async ({ route, land }) => {
    const { p_changes: changes = [] } = route.request().postDataJSON() ?? {};
    if (!changes.some(isBad)) return (await land())();
    const said = { code: 'P0001', message: 'Turned down by the test', details: null, hint: null };
    return route.fulfill({ status: 400, headers: CORS, json: said });
  };
const gives = points => change => change.edits.some(({ part, put }) => part === 'score' && put?.points === points);

async function type(page, student, points) {
  await chooseCell(await cell(page, student, 'Points Quiz'));
  await page.keyboard.type(String(points));
  await page.keyboard.press('Enter');
}
async function readerOf(database) {
  const work = await database.work('Points Quiz');
  const ids = { Ben: await database.student('Ben'), Cleo: await database.student('Cleo') };
  return async first =>
    (await database.rows('score', { enrollment_id: ids[first], assessment_id: work }))[0]?.value ?? null;
}

test('the marks behind it go in, the dot says so, Sign Out asks, and it goes in after a reload', async ({
  page,
  database,
  saves,
}) => {
  const read = await readerOf(database);
  const was = await read('Ben');
  expect([was, await read('Cleo')]).not.toContain(16);
  saves.onSave = turnDown(gives(16));
  await type(page, 'Ben Cedar', 16);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await type(page, 'Cleo Dale', 17);
  await expect.poll(() => read('Cleo')).toBe(17);
  expect(await read('Ben')).toBe(was);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText('16');
  await expect(dot(page, PROBLEM)).toBeVisible();

  // Opened again on another page, with the class not looked at yet, it is still said.
  await page.reload();
  await expect(dot(page, PROBLEM)).toBeVisible();
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText('16');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page.getByText('1 change hasn’t reached the server yet.', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');

  saves.onSave = null;
  await dot(page, PROBLEM).click();
  await expect.poll(() => read('Ben')).toBe(16);
  await expect(dot(page, 'All changes saved')).toBeVisible();
});

test('a mark given since on another device stands, and the older one isn’t shown over it', async ({
  page,
  database,
  saves,
}) => {
  const read = await readerOf(database);
  saves.onSave = turnDown(gives(11));
  await type(page, 'Ben Cedar', 11);
  await expect(dot(page, PROBLEM)).toBeVisible();
  const place = { p_enrollment_id: await database.student('Ben'), p_assessment_id: await database.work('Points Quiz') };
  await database.call('upsert_score', { ...place, p_value: 14 });
  await type(page, 'Cleo Dale', 12); // dated after the other device's
  await expect.poll(() => read('Cleo')).toBe(12);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText('14');

  saves.onSave = null;
  await dot(page, PROBLEM).click();
  await expect(dot(page, 'All changes saved')).toBeVisible();
  expect(await read('Ben')).toBe(14);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText('14');
});

test('two tabs: one finds it, both say so, and it goes in once', async ({ page, database, saves }) => {
  const read = await readerOf(database);
  const second = await page.context().newPage();
  await second.goto(page.url());
  await expect(dot(second, 'All changes saved')).toBeVisible();
  saves.onSave = turnDown(gives(18));
  await type(page, 'Ben Cedar', 18);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await expect(dot(second, PROBLEM)).toBeVisible();
  await type(second, 'Cleo Dale', 19);
  await expect.poll(() => read('Cleo')).toBe(19);
  saves.onSave = null;
  await dot(second, PROBLEM).click();
  await expect.poll(() => read('Ben')).toBe(18);
  await expect(dot(page, 'All changes saved')).toBeVisible();
  await second.close();
});
