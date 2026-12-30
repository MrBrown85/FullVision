// A sign-in that ends by itself, on a computer someone else may sit down at next: no class stays on it, and a mark that had
// yet to be sent waits for its teacher. The new layer only: today's app has e2e/start-up-saved-list.spec.js.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { CORS, expect, test } from './saves.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

/** How many rows this browser holds of what an account opens with, and of what it has yet to send. */
const kept = page =>
  page.evaluate(async () => {
    const done = asked => new Promise(resolve => (asked.onsuccess = () => resolve(asked.result)));
    const [{ name }] = (await indexedDB.databases()).filter(each => /^fullvision [\da-f]{8}-/.test(each.name));
    const database = await done(indexedDB.open(name));
    const count = store => done(database.transaction(store).objectStore(store).count());
    const [classes, marks, waiting] = await Promise.all(['classes', 'marks', 'waiting'].map(count));
    database.close();
    return { classes, marks, waiting };
  });

test('no class stays on the computer, and a mark not sent yet goes at the next sign-in', async ({ page, database }) => {
  const context = page.context();
  await context.setOffline(true);
  await chooseCell(await cell(page, 'Ben Cedar', 'Points Quiz'));
  await page.keyboard.type('13');
  await page.keyboard.press('Enter');
  await expect.poll(() => kept(page)).toMatchObject({ waiting: 1 });

  const ended = { code: 400, error_code: 'refresh_token_not_found', msg: 'Refresh Token Not Found' };
  const isRefresh = url => url.pathname.startsWith('/auth/v1/');
  await context.route(isRefresh, route =>
    route.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: JSON.stringify(ended) }),
  );
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(each => each.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 }));
  });
  await context.setOffline(false);
  await page.reload();
  await expect(page).toHaveURL(/login/);
  await expect.poll(() => kept(page)).toEqual({ classes: 0, marks: 0, waiting: 1 });

  await context.unroute(isRefresh);
  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  const mark = { enrollment_id: await database.student('Ben'), assessment_id: await database.work('Points Quiz') };
  await expect.poll(async () => (await database.rows('score', mark))[0]?.value).toBe(13);
});

test('a mark not sent yet stays through Demo Mode, and goes at the next sign-in', async ({ page, database, saves }) => {
  saves.onSave = ({ route }) => route.abort('internetdisconnected');
  const read = await giveBen(page, database, 5);
  await expect.poll(() => kept(page)).toMatchObject({ waiting: 1 });

  await page.goto('/login.html?demo=1');
  await page.getByRole('button', { name: 'Demo Mode', exact: true }).click();
  expect(await kept(page)).toMatchObject({ waiting: 1 });
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/login/);
  await expect(page.getByLabel('Email')).toBeVisible();
  expect(await kept(page)).toMatchObject({ waiting: 1 });
  expect(await read()).not.toBe(5);

  saves.onSave = null;
  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect.poll(read).toBe(5);
});

const isRenewal = url => new URL(url).searchParams.get('grant_type') === 'refresh_token';

/** The server's clock has passed this token's hour, and this computer's hasn't: a clock an hour slow, or more. Every save
    is turned down until a new token is had. */
function expire(page, saves) {
  const said = { code: 'PGRST303', message: 'JWT expired', details: null, hint: null };
  let isRenewed = false;
  page.on('response', answer => {
    if (isRenewal(answer.url()) && answer.ok()) isRenewed = true;
  });
  saves.onSave = async ({ route, land }) =>
    isRenewed ? (await land())() : route.fulfill({ status: 401, headers: CORS, json: said });
}

async function giveBen(page, database, points) {
  const mark = { enrollment_id: await database.student('Ben'), assessment_id: await database.work('Points Quiz') };
  const read = async () => (await database.rows('score', mark))[0]?.value ?? null;
  expect(await read()).not.toBe(points);
  await chooseCell(await cell(page, 'Ben Cedar', 'Points Quiz'));
  await page.keyboard.type(String(points));
  await page.keyboard.press('Enter');
  return read;
}

test('a sign-in the server calls expired too soon is renewed, and the mark goes in', async ({
  page,
  database,
  saves,
}) => {
  expire(page, saves);
  const read = await giveBen(page, database, 7);
  await expect.poll(read).toBe(7);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
});

test('one that can’t be renewed is said on the dot, and the mark waits for its teacher', async ({
  page,
  database,
  saves,
}) => {
  expire(page, saves);
  const ended = { code: 400, error_code: 'refresh_token_not_found', msg: 'Refresh Token Not Found' };
  await page.context().route(isRenewal, route => route.fulfill({ status: 400, headers: CORS, json: ended }));
  const read = await giveBen(page, database, 9);
  await expect(page.getByRole('button', { name: /^Signed out/ })).toBeVisible();
  expect(await kept(page)).toMatchObject({ waiting: 1 });
  expect(await read()).not.toBe(9);

  saves.onSave = null;
  await page.context().unroute(isRenewal);
  await page.goto('/login.html');
  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect.poll(read).toBe(9);
});
