// The class saved on this device shows at once, and takes nothing until the server has said the sign-in is good
// (docs/DECISIONS.md, "Start-up draws the saved class list first"): someone else at a shared computer can leave no mark that
// goes in as the teacher's. What the teacher did before, and with no internet, is never lost. The new layer only.
import { randomUUID } from 'node:crypto';
import { cell, chooseCell } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { newScores } from './new-scores.js';
import { CORS, expect, test as base } from './saves.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

// A student's page opens on Bulletins while the class has one, and the tests after open it on Assignments. This goes once
// the page can save no more, whether or not the test passed.
const WORDS = 'Only for those signed in';
const test = base.extend({
  database: async ({ database }, use) => {
    await use(database);
    await ask(`delete from fv.bulletin where words like ${quoted(`${WORDS} %`)}`);
  },
});

test.skip(!IS_NEW, 'The new layer only');

const main = page => page.locator('main');
const isLocked = page => expect(main(page)).toHaveAttribute('inert', '');
const isOpen = page => expect(main(page)).not.toHaveAttribute('inert', { timeout: 20_000 });
const isCheck = url => url.pathname === '/auth/v1/user';

async function type(page, student, points) {
  await chooseCell(await cell(page, student, 'Points Quiz'));
  await page.keyboard.type(String(points));
  await page.keyboard.press('Enter');
}
/** Someone at the page while it is locked: at a cell, and at the keyboard wherever it goes. */
async function press(page, student, points) {
  const found = await (await cell(page, student, 'Points Quiz')).boundingBox();
  await page.mouse.click(found.x + found.width / 2, found.y + found.height / 2);
  await page.keyboard.type(String(points));
  await page.keyboard.press('Enter');
}

async function readerOf(database) {
  const work = await database.work('Points Quiz');
  const ids = { Ben: await database.student('Ben'), Cleo: await database.student('Cleo') };
  return async first =>
    (await database.rows('score', { enrollment_id: ids[first], assessment_id: work }))[0]?.value ?? null;
}

/** Holds the server's answer about the sign-in until it is given one. */
async function holdCheck(page) {
  const asked = [];
  await page.context().route(isCheck, route => void asked.push(route));
  return {
    isAsked: () => expect.poll(() => asked.length).toBeGreaterThan(0),
    pass: async () => {
      await page.context().unroute(isCheck);
      for (const route of asked) await route.fallback().catch(() => {});
    },
    /** The connection it was asked over is gone, as after a sleep. */
    drop: async () => {
      await page.context().unroute(isCheck);
      for (const route of asked) await route.abort('connectionreset').catch(() => {});
    },
    end: async (error_code = 'session_not_found') => {
      const said = { code: 403, error_code, msg: 'Turned down by the test' };
      for (const route of asked) await route.fulfill({ status: 403, headers: CORS, json: said }).catch(() => {});
      await page.context().unroute(isCheck);
    },
  };
}

/** How many rows this browser holds of an account's classes, and of what it has yet to send. */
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

test('a mark tried before the sign-in is known to have ended is never sent; one from before the opening is', async ({
  page,
  database,
}) => {
  const read = await readerOf(database);
  const [ben, cleo] = [await read('Ben'), await read('Cleo')];
  const [fresh] = newScores(1, [ben]);
  const context = page.context();
  await context.setOffline(true);
  await type(page, 'Ben Cedar', fresh);
  await expect.poll(async () => (await kept(page)).waiting).toBe(1);
  // The page before must not send it as the internet comes back: that is no part of this.
  const saves = SERVER.url + '/rest/v1/**';
  const cut = route => route.abort('connectionfailed');
  await context.route(saves, cut);
  await context.setOffline(false);
  const check = await holdCheck(page);
  await page.reload();
  await check.isAsked();
  await context.unroute(saves, cut);
  await expect(await cell(page, 'Ben Cedar', 'Points Quiz')).toContainText(String(fresh));
  await press(page, 'Cleo Dale', 3);
  expect(await read('Ben')).toBe(ben); // nothing goes yet
  await check.end();
  await expect(page).toHaveURL(/login/);
  await expect.poll(() => kept(page)).toEqual({ classes: 0, marks: 0, waiting: 1 });

  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect.poll(() => read('Ben')).toBe(fresh);
  expect(await read('Cleo')).toBe(cleo);
});

for (const [how, isHeard] of [
  ['', true],
  [', though the server never hears it was signed out', false],
])
  test(`turned down for another reason, no class stays on the computer, and Sign In asks for a password${how}`, async ({
    page,
  }) => {
    if (!isHeard) await page.context().route('**/auth/v1/logout*', route => route.abort('connectionreset'));
    const check = await holdCheck(page);
    await page.reload();
    await check.isAsked();
    await check.end('user_banned');
    await expect(page).toHaveURL(/login/);
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect.poll(() => kept(page)).toEqual({ classes: 0, marks: 0, waiting: 0 });
    await expect(page).toHaveURL(/login/);
  });

test('once the check passes, a mark tried too early is nowhere, and the next goes in', async ({ page, database }) => {
  const read = await readerOf(database);
  const [ben, cleo] = [await read('Ben'), await read('Cleo')];
  const [fresh] = newScores(1, [ben]);
  const check = await holdCheck(page);
  await page.reload();
  await check.isAsked();
  await press(page, 'Cleo Dale', 2);
  await check.pass();
  await isOpen(page);
  await type(page, 'Ben Cedar', fresh);
  await expect.poll(() => read('Ben')).toBe(fresh);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
  expect(await read('Cleo')).toBe(cleo);
});

test('opened with no internet, it can be marked in, and the mark is kept and goes in later', async ({
  page,
  database,
}) => {
  const read = await readerOf(database);
  const [fresh] = newScores(1, [await read('Ben')]);
  // The page itself comes from this computer, as it does from the app's own copy (e2e/new-app-offline.spec.js).
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
  });
  const cut = route => route.abort('internetdisconnected');
  await page.context().route(SERVER.url + '/**', cut);
  await page.reload();
  await isOpen(page);
  await type(page, 'Ben Cedar', fresh);
  await expect.poll(async () => (await kept(page)).waiting).toBe(1);
  await page.context().unroute(SERVER.url + '/**', cut);
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, 'onLine');
    dispatchEvent(new Event('online'));
  });
  await expect.poll(() => read('Ben'), { timeout: 45_000 }).toBe(fresh);
});

test('the server never answers, and the computer sleeps meanwhile: it opens, and can be marked in', async ({
  page,
  database,
}) => {
  const read = await readerOf(database);
  const [fresh] = newScores(1, [await read('Ben')]);
  await page.clock.install();
  const check = await holdCheck(page);
  await page.reload();
  await check.isAsked();
  await isLocked(page);
  await page.clock.fastForward('08:00:00');
  await isOpen(page);
  await type(page, 'Ben Cedar', fresh);
  await expect.poll(async () => (await kept(page)).waiting).toBe(1);
  await check.drop();
  await expect.poll(() => read('Ben'), { timeout: 45_000 }).toBe(fresh);
});

for (const isGood of [true, false])
  test(`Bulletins asks the server for nothing of the class before the sign-in is checked, ${isGood ? 'and for it once that passes' : 'nor once it is turned down'}`, async ({
    page,
    database,
    saves,
  }) => {
    const words = `${WORDS} ${randomUUID()}`;
    await page.goto(`/bulletins?course=${database.course}`);
    await page.getByRole('button', { name: /^Write to/ }).click();
    await page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true }).fill(words);
    await page.getByRole('form').getByRole('button', { name: 'Post', exact: true }).click();
    const idOf = () => ask(`select id from fv.bulletin where words = ${quoted(words)}`);
    await expect.poll(idOf).not.toBe('');
    const id = await idOf();
    // Once posted, the page asks who has seen it.
    const isAsked = () =>
      saves.sent.some(({ name, body }) => name === 'bulletin_readers' && body.p_bulletins.includes(id));
    await expect.poll(isAsked).toBe(true);
    await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached({ timeout: 45_000 });

    const check = await holdCheck(page);
    await page.goto('about:blank');
    saves.sent.length = 0;
    await page.goto('/bulletins');
    await check.isAsked();
    await isLocked(page);
    await expect(page.getByRole('article').filter({ hasText: words })).toBeVisible(); // as this computer had it
    // Looked at again, back on the internet, and longer than the page waits before it asks again.
    await page.evaluate(() => {
      for (const what of ['online', 'focus']) dispatchEvent(new Event(what));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(3000);
    expect(saves.sent).toEqual([]);
    await isLocked(page);

    if (!isGood) {
      await check.end();
      await expect(page).toHaveURL(/login/);
      await expect(page.getByLabel('Email')).toBeVisible();
      return expect(saves.sent).toEqual([]);
    }
    await check.pass();
    await isOpen(page);
    await expect.poll(isAsked).toBe(true);
    await expect.poll(() => saves.sent.some(({ body }) => body.p_class === database.course)).toBe(true);
  });
