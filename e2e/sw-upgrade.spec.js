/**
 * The switch to the Vite build, for an app already installed (docs/plans/vite-plan.md, "Moving an installed app from
 * old names to new"; slice 5). A teacher's phone or desktop holds the old build's worker and its saved files, each
 * under a source address; the switch release's worker installs bundle/ files named after their contents. Both builds
 * are made from this commit (scripts/build-old.sh; scripts/build.sh, as Netlify runs it) and served from one address
 * (e2e/sw-versions-server.mjs), first the old one, then the new. And back, because undoing a release is the way out of
 * a bad one. FV_UPGRADE_FROM names an old build made elsewhere (the release that is live) to start from.
 */
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './sw-versions-server.mjs';
import { precacheUrls } from '../scripts/sw-fingerprints.mjs';

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: 'serial' }); // one worker, so the two builds are made once
const INSTALL = { timeout: 60000 };
let TMP, OLD, NEW, server;

test.beforeAll(() => {
  test.setTimeout(180_000);
  TMP = mkdtempSync(join(tmpdir(), 'fv-upgrade-'));
  const build = (script, name) => {
    execFileSync('bash', [script, join(TMP, name)], { stdio: 'pipe', env: { ...process.env, COMMIT_REF: name } });
    return join(TMP, name);
  };
  OLD = process.env.FV_UPGRADE_FROM || build('scripts/build-old.sh', 'old-release');
  NEW = build('scripts/build.sh', 'new-release');
});
test.afterAll(() => rmSync(TMP, { recursive: true, force: true }));
test.beforeEach(async () => {
  server = await startServer();
});
test.afterEach(() => server.close());

const swOf = dir => readFileSync(join(dir, 'sw.js'), 'utf-8');
const releaseOf = dir => /const CACHE_NAME = '([^']*)'/.exec(swOf(dir))[1];
const inPage = (page, fn) => page.evaluate(fn).catch(() => null); // null while the page reloads
const pageRelease = () => document.querySelector('meta[name="fv-release"]').content;

/* The app drew, from `dir`'s release: its page names it, and only the Vite build's page is marked built. Then
   Reports, a screen loaded on demand: with no network it comes from the saved copy or not at all. */
async function expectRunning(page, dir) {
  await expect(page.locator('#app-loading')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#main')).not.toBeEmpty();
  expect(await page.evaluate(pageRelease)).toBe(releaseOf(dir));
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-fv-built'))).toBe(dir === NEW);
  await page.evaluate(() => window.Router.navigate('/reports?course=sci8&tab=progress'));
  await expect(page.locator('#studio')).toBeVisible();
}

/* `dir`'s worker has finished its install and runs the page, and its saved copy is the only one. */
async function expectInstalled(page, dir) {
  const state = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return [await caches.keys(), !!navigator.serviceWorker.controller, !reg.installing && !reg.waiting].join();
  };
  await expect.poll(() => inPage(page, state), INSTALL).toBe([releaseOf(dir), true, true].join());
}

/* What the device keeps: localStorage (Demo Mode's saved class), and how many records each IndexedDB store holds. */
const kept = page =>
  page.evaluate(async () => {
    const open = name => new Promise(r => (indexedDB.open(name).onsuccess = e => r(e.target.result)));
    const count = store => new Promise(r => (store.count().onsuccess = e => r(e.target.result)));
    const stores = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await open(name);
      for (const s of db.objectStoreNames) stores[name + '/' + s] = await count(db.transaction(s).objectStore(s));
      db.close();
    }
    return { local: { ...localStorage }, stores };
  });

/* A first visit in Demo Mode until `dir`'s worker runs the page. Returns what the device then keeps, with one record
   of the test's own in IndexedDB: the outbox is empty, since the app never reloads over a write not yet sent. */
async function firstVisit(page, dir) {
  server.state.root = dir;
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await expectRunning(page, dir);
  await expectInstalled(page, dir);
  await page.evaluate(async () => {
    const open = indexedDB.open('fv-upgrade-proof');
    open.onupgradeneeded = () => open.result.createObjectStore('kept', { autoIncrement: true }).add('a record');
    await new Promise(r => (open.onsuccess = () => r(open.result.close())));
  });
  return kept(page);
}

/* The teacher comes back to the tab and leaves it: shared/auto-update.js looks for a new version when the tab is
   shown, and reloads once the new worker is in charge and the tab is hidden. A worker left waiting is asked to go on,
   as sw.js's own message does (e2e/sw-saved-copy-first.spec.js, `settles`, says why). Then nothing kept was lost. */
async function quietReloadOnto(page, dir, before) {
  for (const hidden of [false, true])
    await page.evaluate(h => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  const named = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    return document.querySelector('meta[name="fv-release"]').content;
  };
  await expect.poll(() => inPage(page, named), INSTALL).toBe(releaseOf(dir));
  await expectRunning(page, dir);
  await expectInstalled(page, dir);
  const after = await kept(page);
  expect(after.local).toMatchObject(before.local);
  expect(after.stores).toMatchObject(before.stores);
  expect(after.stores['fv-upgrade-proof/kept']).toBe(1);
}

test('an installed app moves from the old build to the Vite build with no broken start, and keeps its data', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const before = await firstVisit(page, OLD);

  // The switch release is out. Its worker starts to install, and one of its files has not arrived yet.
  const newFiles = precacheUrls(swOf(NEW));
  const late = newFiles.find(url => url.startsWith('/bundle/'));
  server.state.root = NEW;
  server.state.hold.add(late);
  await page.evaluate(async () => void (await navigator.serviceWorker.getRegistration()).update());
  await expect.poll(() => server.state.log.includes(late), INSTALL).toBe(true);
  // A tab still on the old release can fetch an old file it has not loaded yet; the new worker installs none of them.
  expect((await page.request.get(server.origin + '/teacher/page-reports.js')).status()).toBe(200);
  const carried = readFileSync(join(NEW, '.vite/carried.txt'), 'utf-8').split('\n');
  expect(carried).toContain('teacher/page-reports.js');
  expect(newFiles.filter(url => url !== '/' && carried.includes(url.slice(1)))).toEqual([]);

  // No network, and a fresh start before that install has finished: the old release, whole.
  server.state.down = true;
  await page.reload();
  await expectRunning(page, OLD);

  // The network is back and the install finishes: the tab reloads at a quiet moment, onto the Vite build.
  server.state.down = false;
  server.state.hold.clear();
  server.state.letGo();
  await quietReloadOnto(page, NEW, before);

  // No network again: the Vite build opens from its own saved copy.
  server.state.down = true;
  await page.goto(server.origin + '/dashboard');
  await expectRunning(page, NEW);
});

test('undoing the release: an app installed from the Vite build moves back to the old build and opens', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const before = await firstVisit(page, NEW);
  server.state.root = OLD;
  await quietReloadOnto(page, OLD, before);
  server.state.down = true;
  await page.goto(server.origin + '/dashboard');
  await expectRunning(page, OLD);
});
