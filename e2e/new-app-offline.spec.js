// The new web app opens with no internet, and never keeps an old release once a new one is out (app/worker.ts,
// shared/auto-update.ts).
import { expect, test } from '@playwright/test';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mockAuth } from './helpers.js';
import { makeSecondRelease, newAppServer } from './new-app-server.mjs';

const roster = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');
const isNew = page => page.evaluate(() => !!document.querySelector('meta[name="two"]'));

let server;
let second;
test.beforeAll(() => {
  second = mkdtempSync(join(tmpdir(), 'new-app-two-'));
  makeSecondRelease(second);
});
test.afterAll(() => rmSync(second, { recursive: true, force: true }));
test.beforeEach(async () => (server = await newAppServer(second)));
test.afterEach(() => server.close());

/** Demo Mode, open, with the copy kept. */
async function opened(page) {
  await page.goto(server.site + '/login.html?demo=1');
  await expect(roster(page)).toHaveCount(27);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(server.site + '/reports');
  await expect(roster(page)).toHaveCount(27);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // Reporting adds the student to its address, and in Firefox that calls off a page asked for at the same moment.
  await expect(page).toHaveURL(/student=/);
}

/** The tab goes behind another, or comes back. */
const show = (page, state) =>
  page.evaluate(now => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => now });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

/** The new release is out, and this device has its copy. */
async function release(page) {
  server.release = 2;
  await page.evaluate(async () => {
    const taken = new Promise(done => navigator.serviceWorker.addEventListener('controllerchange', done));
    await (await navigator.serviceWorker.ready).update();
    await taken;
  });
}

for (const [how, is] of [
  ['with no internet', 'down'],
  ['when the Wi-Fi never answers', 'silent'],
  ['when the host is out of order', 'broken'],
])
  test(`opens ${how}, at any page`, async ({ page }) => {
    await opened(page);
    server.is = is;
    for (const path of ['/dashboard', '/reports?course=1', '/login.html']) {
      await page.goto(server.site + path);
      if (path !== '/login.html') await expect(roster(page)).toHaveCount(27);
      else await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
    }
  });

test('still opens with no internet after leaving, with nothing else kept', async ({ page }) => {
  await opened(page);
  await page.evaluate(async () => void (await (await caches.open('photos')).put('/photo', new Response('a student'))));
  await page.getByRole('button', { name: 'Demo Mode' }).click();
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(server.site + '/login.html');
  await expect.poll(() => page.evaluate(() => caches.has('photos'))).toBe(false);
  server.is = 'down';
  await page.goto(server.site + '/dashboard');
  await expect(page).toHaveURL(server.site + '/login.html');
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
});

test('the first visit after a release is the new one, with none of the old files', async ({ page }) => {
  const t0 = Date.now();
  const say = (...x) => console.log('LOOK', Date.now() - t0, ...x);
  page.on('console', m => m.text().startsWith('SAW') && say(m.text()));
  page.on('request', r => (r.isNavigationRequest() || /sw\.js/.test(r.url())) && say('asked', r.url().slice(22)));
  page.on('requestfailed', r => say('failed', r.url().slice(22), r.failure()?.errorText));
  page.on('response', r => r.status() >= 400 && say('status', r.status(), r.url().slice(22)));
  page.on('framenavigated', f => say('at', f.url().slice(22)));
  await page.addInitScript(() => {
    const saw = what =>
      console.log(
        'SAW ' +
          what +
          ' on ' +
          location.pathname +
          ' ' +
          document.visibilityState +
          ' new:' +
          !!document.querySelector('meta[name="two"]') +
          ' ' +
          Math.round(performance.now()),
      );
    navigator.serviceWorker?.addEventListener('controllerchange', () => saw('controllerchange'));
    addEventListener('vite:preloadError', () => saw('preloadError'));
    addEventListener('fv:release-gone', () => saw('release-gone'));
    addEventListener('visibilitychange', () => saw('visibilitychange'), true);
    addEventListener('beforeunload', () => saw('beforeunload'));
    addEventListener('pagehide', () => saw('pagehide'));
  });
  await opened(page);
  say('release 2');
  server.release = 2;
  await page.goto(server.site + '/dashboard').catch(e => say('CUT OFF', e.message.slice(0, 60)));
  await page.waitForTimeout(3000);
  say('ends at', page.url().slice(22), 'new:', await isNew(page));
  await expect(roster(page)).toHaveCount(27);
  expect(await isNew(page)).toBe(true);
  const scripts = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name));
  expect(scripts.filter(name => /\/assets\/(?!two-).*\.js$/.test(name))).toEqual([]);
  // And then that one opens with no internet, once its copy is kept.
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await caches.keys()).length &&
          !!(await caches.match('/app/index.html', { ignoreSearch: true })) &&
          (await (await caches.match('/app/index.html', { ignoreSearch: true })).text()).includes('name="two"'),
      ),
    )
    .toBe(true);
  server.is = 'down';
  await page.goto(server.site + '/dashboard');
  await expect(roster(page)).toHaveCount(27);
  expect(await isNew(page)).toBe(true);
});

test('a page left open moves to the new release once it is out of sight', async ({ page }) => {
  await opened(page);
  await release(page);
  await page.waitForTimeout(300);
  expect(await isNew(page)).toBe(false); // in view, it stays as it is
  await show(page, 'hidden');
  await expect.poll(() => isNew(page).catch(() => false)).toBe(true);
  await expect(roster(page)).toHaveCount(27);
  // Reporting adds the class, the tab and the student to its address.
  await expect.poll(() => new URL(page.url()).pathname).toBe('/reports');
});

test('it stays while something would be lost, and moves after', async ({ page }) => {
  await opened(page);
  await release(page);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Reset Demo Data' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  expect(await isNew(page)).toBe(false);
  await show(page, 'visible');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await show(page, 'hidden');
  await expect.poll(() => isNew(page).catch(() => false)).toBe(true);
});

test('words typed and still there keep a page as it is', async ({ page }) => {
  await opened(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto(server.site + '/login.html');
  await page.getByLabel('Email').fill('me@school.ca');
  await release(page);
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  await expect(page.getByLabel('Email')).toHaveValue('me@school.ca');
  expect(await isNew(page)).toBe(false);
});

for (const [where, path, field, open] of [
  ['Sign Up', '/login.html', 'Display Name', page => page.getByRole('tab', { name: 'Sign Up' }).click()],
  ['a new name in Settings', '/settings', 'Display Name', page => mockAuth(page)],
  ['a new email in Settings', '/settings', 'New Email', page => mockAuth(page)],
  ['a new password in Settings', '/settings', 'New Password', page => mockAuth(page)],
])
  test(`${where}, half typed and left for another window, keeps a page as it is`, async ({ page }) => {
    await opened(page);
    await page.evaluate(() => localStorage.clear());
    if (path === '/settings') await open(page);
    await page.goto(server.site + path);
    if (path !== '/settings') await open(page);
    const box = page.getByLabel(field, { exact: true });
    const before = await box.inputValue();
    await box.fill('half');
    await box.blur();
    await release(page);
    await show(page, 'hidden');
    await page.waitForTimeout(500);
    expect(await isNew(page)).toBe(false);
    await expect(box).toHaveValue('half');

    await show(page, 'visible');
    await box.fill(before);
    await box.blur();
    await show(page, 'hidden');
    await expect.poll(() => isNew(page).catch(() => false)).toBe(true);
  });

test('a note left half written, in a box since closed, keeps a page as it is', async ({ page }) => {
  await opened(page);
  await page.goto(server.site + '/gradebook');
  const name = page.getByRole('rowheader').getByRole('link').first();
  const box = page.getByRole('dialog', { name: 'Add Observation' });
  const note = box.getByRole('textbox', { name: 'Observation note' });
  const open = async () => {
    await name.click();
    await page.getByRole('menuitem', { name: 'Add Observation' }).click();
  };
  await open();
  await note.fill('Half a thought');
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await release(page);
  await show(page, 'hidden');
  await page.waitForTimeout(500);
  expect(await isNew(page)).toBe(false);

  await show(page, 'visible');
  await open();
  await expect(note).toHaveValue('Half a thought');
  await note.fill('');
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await page.evaluate(() => document.activeElement?.blur());
  await show(page, 'hidden');
  await expect.poll(() => isNew(page).catch(() => false)).toBe(true);
});

test('two tabs: the one in view is not reloaded under the teacher', async ({ page, context }) => {
  await opened(page);
  const other = await context.newPage();
  await other.goto(server.site + '/dashboard');
  await expect(roster(other)).toHaveCount(27);
  await other.getByRole('button', { name: 'Sort: Last Name' }).click(); // the teacher is at work in it
  await release(page);
  await show(page, 'hidden');
  await expect.poll(() => isNew(page).catch(() => false)).toBe(true);
  await other.waitForTimeout(300);
  expect(await isNew(other)).toBe(false);
  await expect(roster(other)).toHaveCount(27);
  await other.keyboard.press('Escape');
  await show(other, 'hidden');
  await expect.poll(() => isNew(other).catch(() => false)).toBe(true);
});

test('a release that arrives broken is not kept', async ({ page }) => {
  await opened(page);
  // Its own file answers with something else, as a sign-in or a quota page would. Broken on the server: WebKit's service
  // worker asks past page.route.
  const name = readdirSync(join(second, 'assets')).find(each => /^two-index-.*\.js$/.test(each));
  const file = join(second, 'assets', name);
  const whole = readFileSync(file);
  writeFileSync(file, 'broken');
  server.release = 2;
  await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
  await page.waitForTimeout(1500);
  server.is = 'down';
  await page.goto(server.site + '/dashboard');
  await expect(roster(page)).toHaveCount(27);
  expect(await isNew(page)).toBe(false);
  writeFileSync(file, whole);
});
