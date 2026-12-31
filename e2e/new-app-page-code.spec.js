// A press opens its page whatever has become of the site or the internet since the app opened, and never costs the teacher
// what they were writing. Reporting's code comes after the first drawing (app/pageCode.ts).
import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keptHere } from './new-app.js';
import { makeSecondRelease, newAppServer } from './new-app-server.mjs';

const roster = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');
const press = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
const isNew = page => page.evaluate(() => !!document.querySelector('meta[name="two"]'));
/** What only that page has. */
const mark = (page, name) =>
  name === 'Reporting'
    ? page.getByRole('tab', { name: 'Write Comments' })
    : page.getByRole('heading', { name, level: 1 });
const PAGE_CODE = /\/assets\/ReportingPage-[^/]*\.js$/;

let server;
let second;
test.beforeAll(() => {
  second = mkdtempSync(join(tmpdir(), 'new-app-two-'));
  makeSecondRelease(second);
});
test.afterAll(() => rmSync(second, { recursive: true, force: true }));
test.beforeEach(async () => (server = await newAppServer(second)));
test.afterEach(() => server.close());

/** Demo Mode's Gradebook, just opened. */
async function opened(page, { isKept = false } = {}) {
  await page.goto(server.site + '/login.html?demo=1');
  await expect(roster(page)).toHaveCount(27);
  if (isKept) await keptHere(page);
  await page.goto(server.site + '/gradebook');
  await expect(page.getByRole('rowheader').first()).toBeVisible();
}

const note = page =>
  page.getByRole('dialog', { name: 'Add Observation' }).getByRole('textbox', { name: 'Observation note' });
async function openNote(page) {
  await page.getByRole('rowheader').getByRole('link').first().click();
  await page.getByRole('menuitem', { name: 'Add Observation' }).click();
}
/** Words in a box since closed: they are in this tab and nowhere else. */
async function leaveHalfWritten(page) {
  await openNote(page);
  await note(page).fill('Half a thought');
  await page.keyboard.press('Escape');
  await expect(note(page)).toBeHidden();
}
async function wordsAreKept(page) {
  await openNote(page);
  await expect(note(page)).toHaveValue('Half a thought');
}

for (const [name, path] of [
  ['Assignments', '/assignments'],
  ['Reporting', '/reports'],
])
  test(`a tab from before a release opens ${name} with a half-written observation kept`, async ({ page }) => {
    await opened(page, { isKept: true });
    await leaveHalfWritten(page);
    server.release = 2;
    await page.evaluate(async () => {
      const taken = new Promise(done => navigator.serviceWorker.addEventListener('controllerchange', done));
      await (await navigator.serviceWorker.ready).update();
      await taken;
    });
    await press(page, name);
    await expect(page).toHaveURL(new RegExp(path));
    await expect(mark(page, name)).toBeVisible();
    expect(await isNew(page)).toBe(false);
    await press(page, 'Gradebook');
    await wordsAreKept(page);
  });

test.describe('with no copy kept on the device', () => {
  // As on a first visit, or in a private window.
  test.use({ serviceWorkers: 'block' });

  for (const [how, is] of [
    ['drops', 'down'],
    ['goes silent', 'silent'],
  ])
    test(`every page opens after the internet ${how}`, async ({ page }) => {
      // Not when the network is quiet: a slow machine is quiet before it asks for Reporting's code.
      const came = page.waitForEvent('requestfinished', asked => PAGE_CODE.test(asked.url()));
      await opened(page);
      await came;
      await page.waitForLoadState('networkidle');
      server.is = is;
      for (const name of ['Assignments', 'Reporting', 'Observations', 'Dashboard']) {
        await press(page, name);
        await expect(mark(page, name)).toBeVisible();
      }
    });

  test('a page whose code is gone says so, with a half-written observation kept', async ({ page }) => {
    await page.route(PAGE_CODE, route => route.abort());
    await opened(page);
    await leaveHalfWritten(page);
    server.release = 2;
    await press(page, 'Reporting');
    await expect(page.getByRole('alert')).toContainText('This Page Didn’t Open');
    await page.waitForTimeout(500);
    expect(await isNew(page)).toBe(false);
    await press(page, 'Gradebook');
    await wordsAreKept(page);
  });

  for (const [when, event] of [
    ['the internet is back', () => dispatchEvent(new Event('online'))],
    ['the tab is shown again', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])
    test(`code that failed is asked for again once ${when}`, async ({ page }) => {
      let isBack = false;
      await page.route(PAGE_CODE, route => (isBack ? route.fallback() : route.abort('internetdisconnected')));
      const failed = page.waitForEvent('requestfailed', asked => PAGE_CODE.test(asked.url()));
      await opened(page);
      await failed;
      // The browser asks twice: ahead of time, and when it is run.
      await page.waitForLoadState('networkidle');
      isBack = true;
      const came = page.waitForEvent('requestfinished', asked => PAGE_CODE.test(asked.url()));
      await page.evaluate(event);
      await came;
      await page.waitForLoadState('networkidle');
      server.is = 'down';
      await press(page, 'Reporting');
      await expect(mark(page, 'Reporting')).toBeVisible();
    });

  test.describe('Back to Reporting before its code has come', () => {
    let letGo;
    test.beforeEach(async ({ page }) => {
      await page.goto(server.site + '/login.html?demo=1');
      await expect(roster(page)).toHaveCount(27);
      await press(page, 'Reporting');
      await expect(mark(page, 'Reporting')).toBeVisible();
      // Reporting puts the student in its address.
      await expect(page).toHaveURL(/student=/);
      await press(page, 'Gradebook');
      await expect(page.getByRole('rowheader').first()).toBeVisible();
      const come = new Promise(done => (letGo = done));
      await page.route(PAGE_CODE, async route => {
        await come;
        await route.fallback();
      });
      await page.reload();
      await expect(page.getByRole('rowheader').first()).toBeVisible();
      await page.evaluate(() => history.back());
      await page.waitForTimeout(300);
    });

    test('Back again opens the Dashboard at its own address', async ({ page }) => {
      await page.evaluate(() => history.back());
      await expect(mark(page, 'Dashboard')).toBeVisible();
      letGo();
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(mark(page, 'Dashboard')).toBeVisible();
    });

    test('Assignments, then Back, opens Reporting at its own address', async ({ page }) => {
      await press(page, 'Assignments');
      await expect(mark(page, 'Assignments')).toBeVisible();
      await expect(page).toHaveURL(/\/assignments/);
      await page.evaluate(() => history.back());
      letGo();
      await expect(mark(page, 'Reporting')).toBeVisible();
      await expect(page).toHaveURL(/\/reports/);
    });
  });
});
