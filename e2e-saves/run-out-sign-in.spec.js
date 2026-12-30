// A sign-in lasts an hour, and only the server renews it. With no connection to do that, the class this device has still
// opens, and what is marked goes once the server answers. Here the page itself always comes, as from the app's own copy of
// its files, and only the server doesn't. The new layer only: today's app has e2e/new-expired-sign-in.spec.js.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { IS_NEW, SERVER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const QUIZ = 'Points Quiz';
const dot = (page, name) => page.getByRole('button', { name, exact: true });
const student = page => page.getByRole('rowheader').getByRole('link', { name: 'Cleo Dale', exact: true });

/** The server can't be reached, or is but never answers. Answers with what brings it back, held requests and all. */
async function cutOff(page, how) {
  const [context, held, address] = [page.context(), [], SERVER.url + '/**'];
  const isPlane = how === 'plane';
  const stop = async route => (isPlane ? route.abort('internetdisconnected') : void held.push(route));
  await context.route(address, stop);
  const say = isOn => page.evaluate(is => localStorage.setItem('e2e-online', is), String(isOn));
  await say(!isPlane);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'onLine', { get: () => localStorage.getItem('e2e-online') !== 'false' }),
  );
  return async () => {
    await context.unroute(address, stop);
    await say(true);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    for (const route of held) await route.fallback().catch(() => {}); // the page can have given it up
  };
}

const runOut = page =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find(each => each.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 }));
  });

for (const [how, name, says, givenUp] of [
  ['plane', 'with no internet', 'Offline — changes are saved on this device', 4000],
  ['silent', 'on Wi-Fi that never answers', 'Syncing...', 13_000],
])
  test(`the sign-in has run out: ${name} the class opens, and a mark goes once the server answers`, async ({
    page,
    database,
  }) => {
    const holds = { enrollment_id: await database.student('Cleo'), assessment_id: await database.work(QUIZ) };
    const stored = async () => (await database.rows('score', holds))[0]?.value ?? null;
    const before = await stored();
    const fresh = before === 16 ? 17 : 16;
    const bringBack = await cutOff(page, how);
    await runOut(page);
    await page.reload();
    await expect(student(page)).toBeVisible({ timeout: 6000 }); // before asking about the sign-in is given up, after 8 seconds
    await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Ms. Saves');
    await chooseCell(await cell(page, 'Cleo Dale', QUIZ));
    await page.keyboard.type(String(fresh));
    await page.keyboard.press('Enter');
    await expect(dot(page, says)).toBeAttached();
    await page.waitForTimeout(givenUp); // asking about the sign-in has been given up, and the teacher is not sent to Sign In
    await expect(student(page)).toBeVisible({ timeout: 1000 });
    expect(await stored()).toBe(before);

    await bringBack();
    await expect.poll(stored, { timeout: 40_000 }).toBe(fresh);
    await expect(dot(page, 'All changes saved')).toBeAttached();
    await expect(student(page)).toBeVisible();
  });
