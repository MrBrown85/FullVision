// A press opens its page, or leaves the teacher where they are, whatever has become of the site or the internet since the app
// opened, and never costs them what they were writing. Reporting's code comes after the first drawing (app/pageCode.ts).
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
      await opened(page);
      await page.waitForLoadState('networkidle');
      server.is = is;
      for (const name of ['Assignments', 'Reporting', 'Observations', 'Dashboard']) {
        await press(page, name);
        await expect(mark(page, name)).toBeVisible();
      }
    });

  test('a page whose code is gone leaves a half-written observation as it is', async ({ page }) => {
    await page.route(PAGE_CODE, route => route.abort());
    await opened(page);
    await leaveHalfWritten(page);
    server.release = 2;
    const asked = page.waitForRequest(PAGE_CODE);
    await press(page, 'Reporting');
    await asked;
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/gradebook/);
    expect(await isNew(page)).toBe(false);
    await wordsAreKept(page);
  });

  for (const how of ['fails', 'is slow'])
    test(`a press whose page's code ${how} leaves the Gradebook at its own address, and a later one opens it`, async ({
      page,
    }) => {
      let isBack = false;
      let letGo = () => {};
      const back = new Promise(done => (letGo = done));
      await page.route(PAGE_CODE, async route => {
        if (isBack) return route.fallback();
        if (how === 'fails') return route.abort('internetdisconnected');
        await back;
        return route.fallback();
      });
      await opened(page);
      await press(page, 'Reporting');
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(/\/gradebook/);
      await expect(page.getByRole('rowheader').first()).toBeVisible();
      isBack = true;
      letGo();
      await press(page, 'Reporting');
      await expect(page).toHaveURL(/\/reports/);
      await expect(mark(page, 'Reporting')).toBeVisible();
    });
});
