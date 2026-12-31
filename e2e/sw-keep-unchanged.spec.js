/**
 * A release downloads only the files that changed (sw.js, precacheKeepingUnchanged).
 *
 * scripts/build.sh writes each precached file's fingerprint into dist/sw.js.
 * On install, the new worker copies a file from the previous version's cache
 * when the old version recorded the same fingerprint and the stored bytes
 * hash to it, and downloads the rest. HTML pages are always downloaded: the
 * edge function gives each response its own nonce, so they never match.
 *
 * Each test runs its own server (e2e/sw-versions-server.mjs) on its own port,
 * so it starts with no worker, and releases versions of the built dist/ by
 * changing sw.js's cache name and fingerprints and any changed files.
 * Requests are counted at that server.
 */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, distSw, servedAt, startServer } from './sw-versions-server.mjs';
import { isPage, precacheUrls } from '../scripts/sw-fingerprints.mjs';

// The phone app: a page the worker keeps, loading files as it needs them.
test.use({ viewport: { width: 390, height: 844 } });

// Read from dist/ once the test server has built it (listing the tests, as
// CI does to split them, happens before the build).
let URLS, ALWAYS;
const RECORD = '/__sw-precache-fingerprints.json';
// A file the phone app runs, and three more the install saves, each where the build under test serves it (servedAt).
let CHANGED, HTML, CONSTANTS, SEED;
const changedBody = name => readFileSync(join(DIST, CHANGED), 'utf-8') + `\nwindow.__fvRelease = '${name}';\n`;
const sorted = list => [...list].sort();

let server;
test.beforeAll(() => {
  const phone = 'teacher-mobile/index.html';
  CHANGED = servedAt('teacher-mobile/shell.ts', phone);
  [HTML, CONSTANTS, SEED] = ['html.ts', 'constants.ts', 'seed-data.js'].map(
    name => '/' + servedAt(`shared/${name}`, phone),
  );
  URLS = precacheUrls(distSw());
  // What every install fetches whatever changed: the pages. The looks for
  // sw.js itself are not counted: the browser makes its own after a page
  // load, when it likes, beside the one a test asks for.
  ALWAYS = URLS.filter(isPage);
});
test.beforeEach(async () => {
  server = await startServer();
});
test.afterEach(async () => {
  await server.close();
});

// The installed worker's state: cache names and whether the cache is complete.
async function cacheState(page) {
  return page.evaluate(
    async ({ urls, record }) => {
      const names = await caches.keys();
      const out = { names, complete: {}, missing: {} };
      for (const name of names) {
        const cache = await caches.open(name);
        out.complete[name] = !!(await cache.match(record));
        const missing = [];
        for (const url of urls) if (!(await cache.match(url))) missing.push(url);
        out.missing[name] = missing;
      }
      return out;
    },
    { urls: URLS, record: RECORD },
  );
}

async function appDrawn(page) {
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('body')).toContainText('Science 8');
}

// A first visit in Demo Mode, until the worker has installed and runs the page.
async function firstVisit(page, name) {
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });
  await expect.poll(async () => (await cacheState(page)).names).toEqual(['fullvision-' + name]);
}

/* Release version `name` and have the browser find it. The page first leaves
   the app for a plain file, so nothing but the worker asks the server for
   anything while the update runs (no app code, no quiet reload). Returns the
   new worker's final state and every request the update made, the looks for
   sw.js aside. */
async function update(page, name, changed, options) {
  await page.goto(server.origin + '/favicon.svg');
  // Listen before the release: the browser's own look for sw.js after the
  // page load may find it, and start the install, before the test asks.
  // When a release is tried again after its install failed, the server is
  // still serving it, so that look can start the install before the page is
  // listening (on GitHub's slower runners it did, and the test saw no
  // update): an install already under way is the one to watch.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    window.__fvInstalling = reg.installing;
    window.__fvFound = reg.installing
      ? Promise.resolve(reg.installing)
      : new Promise(r =>
          reg.addEventListener('updatefound', () => r((window.__fvInstalling = reg.installing)), { once: true }),
        );
  });
  // The log is emptied before the release and not after it: an install may
  // be writing to it from the moment the release is there. The left page's
  // last requests reach the server first.
  await page.waitForTimeout(200);
  server.takeLog();
  server.release(name, changed, options);
  const state = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!window.__fvInstalling) await reg.update().catch(() => {});
    const worker = await Promise.race([window.__fvFound, new Promise(r => setTimeout(() => r(null), 15000))]);
    if (!worker) return 'no update';
    await new Promise(r => {
      const done = () => (worker.state === 'activated' || worker.state === 'redundant') && r();
      worker.addEventListener('statechange', done);
      done();
    });
    return worker.state;
  });
  return { state, asked: server.takeLog().filter(u => u !== '/favicon.ico' && u !== '/sw.js') };
}

async function cachedText(page, url) {
  return page.evaluate(async u => {
    const r = await caches.match(u);
    return r ? r.text() : null;
  }, url);
}

test('a release with one changed file downloads only it, sw.js and the pages, and works offline', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // First-ever install: everything is downloaded.
  server.release('a');
  await firstVisit(page, 'a');
  const first = server.takeLog();
  expect(URLS.filter(u => !first.includes(u))).toEqual([]);
  expect((await cacheState(page)).complete).toEqual({ 'fullvision-a': true });

  // One file changes.
  const b = await update(page, 'b', { [CHANGED]: changedBody('b') });
  expect(b.state).toBe('activated');
  expect(sorted(b.asked)).toEqual(sorted([...ALWAYS, '/' + CHANGED]));
  let state = await cacheState(page);
  expect(state.names).toEqual(['fullvision-b']);
  expect(state.missing['fullvision-b']).toEqual([]);
  expect(state.complete['fullvision-b']).toBe(true);
  expect(await cachedText(page, '/' + CHANGED)).toBe(changedBody('b'));
  expect(await cachedText(page, HTML)).toBe(readFileSync(join(DIST, HTML), 'utf-8'));
  // The seed file's address carries a version (sw.js bumps it when the sample class changes).
  const seedUrl = URLS.find(u => u.startsWith(SEED));
  expect(seedUrl).toBeTruthy();
  expect(await cachedText(page, seedUrl)).toBe(readFileSync(join(DIST, SEED), 'utf-8'));

  // Nothing changes but the cache name: copies of copies are kept too.
  const c = await update(page, 'c', { [CHANGED]: changedBody('b') });
  expect(c.state).toBe('activated');
  expect(sorted(c.asked)).toEqual(sorted(ALWAYS));
  state = await cacheState(page);
  expect(state.names).toEqual(['fullvision-c']);
  expect(state.missing['fullvision-c']).toEqual([]);

  // Offline: the phone app in Demo Mode, running the new file, and the curriculum's wording (its files load on demand
  // and were never asked for online).
  await context.setOffline(true);
  await page.goto(server.origin + '/teacher-mobile/');
  await appDrawn(page);
  expect(await page.evaluate(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0)).toBe(
    true,
  );
  expect(await page.evaluate(() => window.__fvRelease)).toBe('b');
  expect(await page.evaluate(() => CompetencyWording.loadBank())).toBe(true);
  await page.reload();
  await appDrawn(page);
  expect(await page.evaluate(() => CompetencyWording.loadBank())).toBe(true);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('a bad copy in the old cache is noticed and downloaded instead', async ({ page }) => {
  test.setTimeout(60_000);
  server.release('a');
  await firstVisit(page, 'a');
  await page.goto(server.origin + '/favicon.svg');

  // html.ts: a newer server answered with other bytes, and that answer was
  // stored over the copy. Workers released before the saved copy came first
  // did that with every good response; this one never replaces a copy its
  // install saved (sw.js, answerFile), so the test stores it itself. It is a
  // real 200 for that address, so only its hash gives it away.
  server.state.files[HTML] = Buffer.from('/* not this release */');
  await page.evaluate(file => fetch(file, { cache: 'reload' }), HTML);
  await page.waitForTimeout(300);
  expect(await cachedText(page, HTML)).toBe(readFileSync(join(DIST, HTML), 'utf-8'));
  await page.evaluate(async file => {
    const answer = await fetch(file, { cache: 'reload' });
    await (await caches.open('fullvision-a')).put(file, answer);
  }, HTML);
  expect(await cachedText(page, HTML)).toBe('/* not this release */');
  delete server.state.files[HTML];
  // constants.js: the right bytes, but not a response from the network.
  // The sample class's file: removed from the old cache.
  await page.evaluate(
    async ([constants, seed]) => {
      const cache = await caches.open('fullvision-a');
      const right = await (await cache.match(constants)).arrayBuffer();
      await cache.put(constants, new Response(right, { headers: { 'Content-Type': 'text/javascript' } }));
      await cache.delete(seed);
    },
    [CONSTANTS, SEED],
  );

  const b = await update(page, 'b', { [CHANGED]: changedBody('b') });
  expect(b.state).toBe('activated');
  expect(sorted(b.asked)).toEqual(sorted([...ALWAYS, '/' + CHANGED, HTML, CONSTANTS, SEED]));
  const state = await cacheState(page);
  expect(state.names).toEqual(['fullvision-b']);
  expect(state.missing['fullvision-b']).toEqual([]);
  for (const file of [HTML, CONSTANTS, SEED]) {
    expect(await cachedText(page, file)).toBe(readFileSync(join(DIST, file), 'utf-8'));
  }
});

test('an install over a cache from a worker without fingerprints downloads everything once', async ({ page }) => {
  test.setTimeout(60_000);
  // The worker as it was before fingerprints: its cache has no record.
  server.release('old', {}, { fingerprints: false });
  await firstVisit(page, 'old');
  expect((await cacheState(page)).complete).toEqual({ 'fullvision-old': false });

  const b = await update(page, 'b', {});
  expect(b.state).toBe('activated');
  expect(sorted(b.asked)).toEqual(sorted(URLS));
  const state = await cacheState(page);
  expect(state.names).toEqual(['fullvision-b']);
  expect(state.missing['fullvision-b']).toEqual([]);
  expect(state.complete['fullvision-b']).toBe(true);
});

test('a failed download fails the install: the old version keeps its cache, and the next try works', async ({
  page,
}) => {
  test.setTimeout(60_000);
  server.release('a');
  await firstVisit(page, 'a');

  server.state.fail.add('/' + CHANGED);
  const failed = await update(page, 'b', { [CHANGED]: changedBody('b') });
  expect(failed.state).toBe('redundant');
  let state = await cacheState(page);
  expect(state.complete['fullvision-a']).toBe(true);
  expect(state.missing['fullvision-a']).toEqual([]);
  // The new cache, if left, is not marked complete, so no later install copies from it.
  expect(state.complete['fullvision-b'] || false).toBe(false);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state)).toBe(
    'activated',
  );

  server.state.fail.clear();
  const b = await update(page, 'b', { [CHANGED]: changedBody('b') });
  expect(b.state).toBe('activated');
  state = await cacheState(page);
  expect(state.names).toEqual(['fullvision-b']);
  expect(state.missing['fullvision-b']).toEqual([]);
  expect(await cachedText(page, '/' + CHANGED)).toBe(changedBody('b'));
});
