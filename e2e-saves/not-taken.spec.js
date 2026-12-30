// A save the server can't take, as a teacher meets it: the sync dot says so at once, what is behind it waits its turn, Sign
// Out asks first, and nothing is dropped. The new layer only; database/tests/not-taken.test.mjs has the rules, one by one.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { newScores } from './new-scores.js';
import { CORS, expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const dot = (page, words) => page.getByRole('button', { name: words });
const PROBLEM = "Some changes couldn't be saved";

/** Turns down, as the database would, every request that holds one of these changes. `held`: takes the changes of each. */
const turnDown =
  (isBad, held = []) =>
  async ({ route, land }) => {
    const { p_changes: changes = [] } = route.request().postDataJSON() ?? {};
    if (!changes.some(isBad)) return (await land())();
    held.push(...changes);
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

test('the dot says so, the marks behind it wait, Sign Out counts them, and a press on the dot sends them all', async ({
  page,
  database,
  saves,
}) => {
  const read = await readerOf(database);
  const [ben, cleo] = [await read('Ben'), await read('Cleo')];
  const [first, behind] = newScores(2, [ben, cleo]);
  saves.onSave = turnDown(gives(first));
  await type(page, 'Ben Cedar', first);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await type(page, 'Cleo Dale', behind);
  await expect(dot(page, PROBLEM)).toBeVisible();

  // Opened again on a page that shows none of the class's marks, it is still said, and counted.
  await page.goto(new URL('/bulletins', page.url()).href);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page.getByText('2 changes haven’t reached the server yet.', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto(new URL('/gradebook', page.url()).href);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText(String(first));
  await expect(await cell(page, 'Cleo Dale', 'Points Quiz')).toContainText(String(behind));
  await expect(dot(page, PROBLEM)).toBeVisible();
  expect([await read('Ben'), await read('Cleo')]).toEqual([ben, cleo]);

  saves.onSave = null;
  await dot(page, PROBLEM).click();
  await expect.poll(() => read('Ben')).toBe(first);
  await expect.poll(() => read('Cleo')).toBe(behind);
  await expect(dot(page, 'All changes saved')).toBeVisible();
});

test('a mark given since on another device stands, and is on screen once the older one is in', async ({
  page,
  database,
  saves,
}) => {
  const read = await readerOf(database);
  const [older, newer, cleos] = newScores(3, [await read('Ben'), await read('Cleo')]);
  await page.clock.install();
  await page.reload();
  saves.onSave = turnDown(gives(older));
  await type(page, 'Ben Cedar', older);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await page.clock.fastForward('01:00'); // how long a save takes to arrive is never that
  const place = { p_enrollment_id: await database.student('Ben'), p_assessment_id: await database.work('Points Quiz') };
  await database.call('upsert_score', { ...place, p_value: newer });
  await type(page, 'Cleo Dale', cleos); // made after the other device's

  saves.onSave = null;
  await dot(page, PROBLEM).click();
  await expect(dot(page, 'All changes saved')).toBeVisible();
  expect([await read('Ben'), await read('Cleo')]).toEqual([newer, cleos]);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText(String(newer));
});

test('two tabs: a mark from the second waits behind it, both say so, and each goes in once', async ({
  page,
  database,
  saves,
}) => {
  const read = await readerOf(database);
  const cleo = await read('Cleo');
  const [first, behind] = newScores(2, [await read('Ben'), cleo]);
  const second = await page.context().newPage();
  await second.goto(page.url());
  await expect(dot(second, 'All changes saved')).toBeVisible();
  const held = [];
  saves.onSave = turnDown(gives(first), held);
  await type(page, 'Ben Cedar', first);
  await expect(dot(page, PROBLEM)).toBeVisible();
  await type(second, 'Cleo Dale', behind);
  await expect.poll(() => held.some(gives(behind))).toBe(true); // sent, and behind the first
  await expect(dot(second, PROBLEM)).toBeVisible();
  expect(await read('Cleo')).toBe(cleo);
  saves.onSave = null;
  await dot(second, PROBLEM).click();
  await expect.poll(() => read('Ben')).toBe(first);
  await expect.poll(() => read('Cleo')).toBe(behind);
  await expect(dot(page, 'All changes saved')).toBeVisible();
  await second.close();
});
