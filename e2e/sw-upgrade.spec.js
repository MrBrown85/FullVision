/**
 * A new release, for an app already installed (docs/plans/vite-plan.md). Two releases are built from this commit
 * (scripts/build.sh, as Netlify runs it) and served from one address (e2e/sw-versions-server.mjs), one after the other.
 * FV_UPGRADE_FROM names a build made elsewhere (the release that is live) to start from.
 *
 * The new worker takes charge as it does for a teacher, with no message from the test: sw.js's install ends in
 * skipWaiting() and its activate in clients.claim(); shared/auto-update.ts hears controllerchange and reloads once the
 * tab is hidden or just shown, nothing waits in the outbox and nothing is being edited. Desktop only: the phone was
 * checked by hand.
 */
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mockAuth, seedCourse, seedStudents } from './helpers.js';
import { startServer } from './sw-versions-server.mjs';
import { precacheUrls } from '../scripts/sw-fingerprints.mjs';

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: 'serial', timeout: 180_000 }); // one worker, so the two releases are built once
const INSTALL = { timeout: 60000 };
let TMP, OLD, NEW, server;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  TMP = mkdtempSync(join(tmpdir(), 'fv-upgrade-'));
  const build = name => {
    execFileSync('bash', ['scripts/build.sh', join(TMP, name)], {
      stdio: 'pipe',
      env: { ...process.env, COMMIT_REF: name },
    });
    return join(TMP, name);
  };
  OLD = process.env.FV_UPGRADE_FROM || build('old-release');
  NEW = build('new-release');
  server = await startServer();
});
test.afterAll(() => (rmSync(TMP, { recursive: true, force: true }), server?.close()));

const swOf = dir => readFileSync(join(dir, 'sw.js'), 'utf-8');
const releaseOf = dir => /const CACHE_NAME = '([^']*)'/.exec(swOf(dir))[1];
const inPage = (page, fn, arg) => page.evaluate(fn, arg).catch(() => null); // null while the page reloads

/* The app drew, from `dir`'s release, which its page names. Then Reports, a screen loaded on demand: with no network it comes from the saved copy or not at all. */
async function expectRunning(page, dir, reports = true) {
  await expect(page.locator('#app-loading')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#main')).not.toBeEmpty();
  await expect(page.locator('meta[name="fv-release"]')).toHaveAttribute('content', releaseOf(dir));
  if (!reports) return;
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

/* What the device keeps: localStorage (the saved class, every key's value), the class as the app reads it back, and
   how many records each IndexedDB store holds. The first call adds one record of the test's own. */
const kept = page =>
  page.evaluate(async () => {
    const done = req => new Promise(r => (req.onsuccess = () => r(req.result)));
    const proof = indexedDB.open('fv-upgrade-proof');
    proof.onupgradeneeded = () => proof.result.createObjectStore('kept', { autoIncrement: true }).add(1);
    (await done(proof)).close();
    const stores = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await done(indexedDB.open(name));
      for (const s of db.objectStoreNames)
        stores[name + '/' + s] = await done(db.transaction(s).objectStore(s).count());
      db.close();
    }
    const students = window.getStudents('sci8').map(st => st.firstName + ' ' + st.lastName);
    const local = { ...localStorage, 'fv-dash-inbox-seen:sci8': '' }; // but when the Dashboard was last opened
    return { local, stores, students };
  });

/* A first visit (in Demo Mode unless `at` says) until `dir`'s worker runs the page. Returns what the device keeps. */
async function firstVisit(page, dir, at = '/login.html?demo=1') {
  Object.assign(server.state, { root: dir, down: false });
  await page.goto(server.origin + at);
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await expectRunning(page, dir);
  await expectInstalled(page, dir);
  return kept(page);
}

/* The tab is shown again, or hidden: shared/auto-update.ts looks for a new release when it is shown. */
const tab = (page, hidden) =>
  inPage(
    page,
    h => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    hidden,
  );

/* The teacher comes back to the tab and leaves it, and the app reloads itself onto `dir`'s release once its worker is
   in charge. Then nothing the device kept was lost, and the class reads back the same. */
async function quietReloadOnto(page, dir, before) {
  await tab(page, false);
  await tab(page, true);
  const named = () => document.querySelector('meta[name="fv-release"]').content;
  await expect.poll(() => inPage(page, named), INSTALL).toBe(releaseOf(dir));
  await expectRunning(page, dir);
  await expectInstalled(page, dir);
  expect(await kept(page)).toMatchObject(before);
}

test('an installed app moves to the new release: no broken start, nothing lost', async ({ page }) => {
  const before = await firstVisit(page, OLD);

  // The new release is out. The tab is shown, its worker starts to install, and one file has not arrived yet: a page,
  // which every release changes (it names the release), so the worker cannot copy it from the old cache.
  const late = '/launch.html';
  expect(precacheUrls(swOf(NEW))).toContain(late);
  server.takeLog(); // the first install asked for it too
  server.state.root = NEW;
  server.state.hold.add(late);
  await tab(page, false);
  await expect.poll(() => server.state.log.includes(late), INSTALL).toBe(true);

  // No network, and a fresh start before that install has finished: the old release, from its own saved copy.
  server.state.down = true;
  await page.goto(server.origin + '/dashboard');
  await expectRunning(page, OLD);

  // The network is back, the install finishes and the new worker is in charge of the old tab, which reloads at a quiet
  // moment, onto the new release.
  server.state.down = false;
  server.state.hold.clear();
  server.state.letGo();
  await expectInstalled(page, NEW);
  await quietReloadOnto(page, NEW, before);

  // No network again: the new release opens from its own saved copy.
  server.state.down = true;
  await page.goto(server.origin + '/dashboard');
  await expectRunning(page, NEW);
});

test('a write waiting to be sent holds the reload, and crosses both ways when the app is next opened', async ({
  page,
}) => {
  // Signed in, the server refusing writes (helpers.js mockAuth). The app never reloads itself over an unsent write.
  const write = { p_enrollment_id: 'e0000000-0000-4000-8000-000000000001', p_assessment_id: 'a0', p_value: 3 };
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(() => (window.__e2eFailWrites = true));
  await firstVisit(page, OLD, '/dashboard');
  const waiting = () =>
    page.evaluate(async () => (await window.v2Queue.ready(), window.v2Queue.queued('upsert_score')));
  await page.evaluate(w => window.v2Queue.enqueue('upsert_score', w), write);
  const before = await waiting();
  expect(before.map(w => w.payload)).toEqual([write]);
  for (const to of [NEW, OLD]) {
    server.state.root = to;
    await tab(page, false);
    await expectInstalled(page, to);
    await tab(page, true);
    expect(await page.evaluate(() => window._autoUpdate.pending && !window._autoUpdateSafeNow(Date.now()))).toBe(true);
    await page.goto(server.origin + '/dashboard');
    await expectRunning(page, to);
    expect(await waiting()).toEqual(before);
  }
});
