/**
 * The service worker answers from its saved copy first, behind a guard
 * (sw.js, "The saved copy first"; docs/plans/caching-plan.md, option (a)).
 *
 * A file the install saved is answered without asking the network, but only
 * for a page that names the worker's own release. Pages always come from the
 * network first. A page from another release, a page with no release name
 * and a page the worker has lost track of get their files from the network,
 * as every page did before. No page may run one release's HTML beside
 * another's files.
 *
 * Each test runs its own server (e2e/sw-versions-server.mjs), so it starts
 * with no worker and counts every request that reaches the network. Every
 * release here stamps four scripts with its name, so a page can say which
 * release each of its files came from: a mix shows as two names.
 */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, distSw, servedAt, startServer } from './sw-versions-server.mjs';
import { entryFile } from '../scripts/e2e-build.mjs';
import { fingerprintsIn, isPage, precacheUrls } from '../scripts/sw-fingerprints.mjs';
import { cacheName, releaseIn, releasePages } from '../scripts/sw-release-pages.mjs';

// The phone app: a page the worker keeps, loading files as it needs them.
test.use({ viewport: { width: 390, height: 844 } });

const PHONE = 'teacher-mobile/index.html';
const RECORD = '/__sw-precache-fingerprints.json';
// Scripts each release stamps: one the phone app loads early, one the sign-in
// page loads, the phone app's shell, and one it loads on demand (the curriculum's
// wording). Each is the file the build under test serves it from (servedAt).
let STAMPED;
// An installed file no release here changes.
let CALC;
// A file no page loads until the teacher exports to Excel: failing it fails
// an install without breaking a page.
const EXCEL = 'vendor/exceljs.min.js';

const filesOf = name =>
  Object.fromEntries(
    Object.entries(STAMPED).map(([key, rel]) => [
      rel,
      readFileSync(join(DIST, rel), 'utf-8') + `\n;(window.__fvStamp = window.__fvStamp || {}).${key} = '${name}';\n`,
    ]),
  );
const sorted = list => [...list].sort();

// Read from dist/ once the test server has built it.
let URLS, FILES, ALWAYS;
let server;
test.beforeAll(() => {
  STAMPED = {
    constants: servedAt('shared/constants.ts', PHONE),
    device: 'shared/device.js',
    shell: servedAt('teacher-mobile/shell.ts', PHONE),
    wording: servedAt('shared/bank-proficiency.js', PHONE),
  };
  CALC = '/' + servedAt('shared/calc.ts', PHONE);
  URLS = precacheUrls(distSw());
  // Every address with a fingerprint: the files the install saves.
  FILES = Object.keys(fingerprintsIn(distSw()));
  // What every update fetches whatever changed: the new sw.js and the pages.
  ALWAYS = ['/sw.js', ...URLS.filter(isPage)];
});
test.beforeEach(async ({ context }) => {
  server = await startServer();
  // Every content-policy refusal a page sees, kept across its loads.
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      const seen = JSON.parse(sessionStorage.getItem('__csp') || '[]');
      seen.push(e.violatedDirective + ' ' + e.blockedURI);
      sessionStorage.setItem('__csp', JSON.stringify(seen));
    });
  });
});
test.afterEach(async () => {
  await server.close();
});

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  return errors;
}

/* A log without the looks for sw.js: the browser makes its own a moment
   after each page load, when it likes, so one may land in any log. */
const notSw = log => log.filter(u => u !== '/sw.js');

/* Wait for the browser's own look for sw.js after the page load just made
   (the log was emptied before it), so a release made next is found only when
   the test has the tab look. Goes on without it after ten seconds. */
async function ownLookPassed(page) {
  await expect
    .poll(() => server.state.log.includes('/sw.js'), { timeout: 10000 })
    .toBe(true)
    .catch(() => {});
  await page.waitForTimeout(200);
}

/* The requests since the last call that asked the network for a file the
   install saved. A repeat visit must have none. */
function filesAsked(log) {
  return log.filter(u => FILES.includes(u));
}

/* What the page is running: the release its HTML names and the release each
   stamped script it has loaded came from. */
async function running(page) {
  return page.evaluate(() => ({
    page: (document.querySelector('meta[name="fv-release"]') || {}).content || null,
    files: [...new Set(Object.values(window.__fvStamp || {}))],
    stamps: window.__fvStamp || {},
  }));
}

async function expectOneRelease(page, name, keys) {
  const now = await running(page);
  expect(now.page).toBe('fullvision-' + name);
  expect(now.files).toEqual([name]);
  if (keys) expect(sorted(Object.keys(now.stamps))).toEqual(sorted(keys));
}

/* How long an install may take. It downloads every file a release changed
   and copies the rest, then the old saved copy is deleted: on a GitHub
   runner that has taken longer than the 5 seconds a poll waits by default,
   and the test saw both saved copies (fullvision-a beside fullvision-b). */
const INSTALL = { timeout: 30000 };

async function cacheNames(page) {
  return page.evaluate(() => caches.keys());
}

async function cachedText(page, url) {
  return page.evaluate(async u => {
    const r = await caches.match(u);
    return r ? r.text() : null;
  }, url);
}

async function appDrawn(page) {
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('body')).toContainText('Science 8');
}

// What the phone app loads on demand: the wording of the curriculum's competencies.
async function openWording(page) {
  expect(await page.evaluate(() => CompetencyWording.loadBank())).toBe(true);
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
  await expect.poll(() => cacheNames(page), INSTALL).toEqual(['fullvision-' + name]);
}

/* Have the browser look for a new sw.js now, from a plain file so no app
   code runs meanwhile. Returns the new worker's final state, or 'no update'
   when the browser's own look after the page load had already finished.
   `release`, when given, makes the release once the tab is listening, so an
   install the browser's own look starts is the one waited for, and the log
   is emptied just before it, never after. */
async function update(page, release) {
  await page.goto(server.origin + '/favicon.svg');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    window.__fvFound = new Promise(r =>
      reg.addEventListener('updatefound', () => r((window.__fvInstalling = reg.installing)), { once: true }),
    );
    if (reg.installing) window.__fvInstalling = reg.installing;
  });
  if (release) {
    await page.waitForTimeout(200);
    server.takeLog();
    release();
  }
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!window.__fvInstalling) await reg.update().catch(() => {});
    const worker =
      window.__fvInstalling ||
      (await Promise.race([window.__fvFound, new Promise(r => setTimeout(() => r(null), 5000))]));
    if (!worker) return 'no update';
    await new Promise(r => {
      const done = () => (worker.state === 'activated' || worker.state === 'redundant') && r();
      worker.addEventListener('statechange', done);
      done();
    });
    return worker.state;
  });
}

/* Look for sw.js now, without a page load, and wait until any new worker it
   finds has finished installing and taken over (or failed). A page load must
   not start while Chromium swaps one worker for the next: a load that
   arrives as it stops the old worker is lost and never finishes (it hung
   until the test's time ran out, at page.goto). And a swap can stall: when a
   page's own request starts the old worker again as it is being stopped, the
   new worker waits, installed, until the next page load sets the swap off,
   and that load hangs. Asking the waiting worker to skip waiting again
   (sw.js's own SKIP_WAITING message) sets it off while no page is loading. */
async function settles(page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update().catch(() => {});
  });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          return !!(reg.installing || reg.waiting);
        }),
      INSTALL,
    )
    .toBe(false);
}

/* Look for the new release and wait until its worker is in charge. */
async function installs(page, name) {
  await update(page);
  await expect.poll(() => cacheNames(page), INSTALL).toEqual(['fullvision-' + name]);
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state), INSTALL)
    .toBe('activated');
}

/* Tell the page its tab was hidden or shown, as the browser would. */
async function setHidden(page, hidden) {
  await page.evaluate(h => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/* Stop the running worker, as the browser does to an idle one. It starts
   again on the next request, remembering no page. */
async function stopWorker(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  await cdp.detach();
}

test('the build names one release in sw.js and in every page the worker saves', () => {
  const sw = distSw();
  const name = cacheName(sw);
  expect(name).toMatch(/^fullvision-\w+$/);
  expect(name).not.toBe('fullvision-dev');
  // The old computer app's page is one more, for as long as a build has it.
  const pages = releasePages(sw).filter(rel => rel !== 'teacher/app.html');
  expect(pages).toEqual(['login.html', 'launch.html', PHONE]);
  expect(releasePages(sw).includes('teacher/app.html')).toBe(existsSync(join(DIST, 'teacher/app.html')));
  for (const rel of releasePages(sw)) expect(releaseIn(readFileSync(join(DIST, rel), 'utf-8')), rel).toBe(name);
  // The student page registers no worker and names no release.
  const student = readFileSync(join(DIST, 's/index.html'), 'utf-8');
  expect(releaseIn(student)).toBeNull();
  expect(student).not.toContain('serviceWorker');
  expect(student).not.toContain('auto-update.js');
});

test('a first visit installs everything; a repeat visit asks the network for the page and no file', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  // First visit: the page's files and the install both came from the network.
  const first = server.takeLog();
  expect(URLS.filter(u => !first.includes(u))).toEqual([]);
  await expectOneRelease(page, 'a', ['constants', 'shell']);

  // Repeat visits: the phone app, its address with a query, then what it loads on demand.
  await page.goto(server.origin + '/teacher-mobile/');
  await appDrawn(page);
  let log = server.takeLog();
  expect(filesAsked(log)).toEqual([]);
  expect(notSw(log)).toEqual(['/teacher-mobile/']);
  await expectOneRelease(page, 'a', ['constants', 'shell']);

  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  log = server.takeLog();
  expect(filesAsked(log)).toEqual([]);
  expect(notSw(log)).toEqual(['/teacher-mobile/?course=sci8']);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);

  // A plain reload is a repeat visit too.
  await page.reload();
  await appDrawn(page);
  await openWording(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'a');

  // Nothing new was saved: one cache, holding the install's own copies.
  expect(await cacheNames(page)).toEqual(['fullvision-a']);
  expect(await cachedText(page, '/' + STAMPED.constants)).toBe(filesOf('a')[STAMPED.constants]);
  expect(errors).toEqual([]);
});

test('Demo Mode and the phone app open from the saved copy, with the sample class', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  server.takeLog();

  // Try Demo Mode again: the sign-in page, then the phone app.
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  expect(await page.evaluate(() => getAssessments('sci8').length > 0)).toBe(true);
  await expect(page.locator('body')).toContainText('Science 8');
  let log = server.takeLog();
  expect(filesAsked(log)).toEqual([]);
  expect(sorted(notSw(log))).toEqual(['/login.html?demo=1', '/teacher-mobile/']);
  await expectOneRelease(page, 'a');

  // The phone app by its own address.
  await page.goto(server.origin + '/teacher-mobile/');
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
  await expect(page.locator('.m-tab-item[data-tab="students"]')).toBeVisible();
  await expect(page.locator('body')).toContainText('Science 8');
  log = server.takeLog();
  expect(filesAsked(log)).toEqual([]);
  expect(notSw(log)).toEqual(['/teacher-mobile/']);
  await expectOneRelease(page, 'a', ['constants', 'shell']);
  expect(errors).toEqual([]);
});

test('the content policy is the one the site sends, and nothing is refused from the saved copy', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');

  // What the site sends a browser with no worker, its nonce aside.
  const plain = policy => policy.replace(/'nonce-[^']+'/g, "'nonce-…'");
  const direct = await fetch(server.origin + '/teacher-mobile/?course=sci8');
  const sitePolicy = direct.headers.get('content-security-policy');
  expect(sitePolicy).toContain("script-src 'self' 'nonce-");

  // A repeat visit: the page from the network, its files from the saved copy.
  server.takeLog();
  const response = await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  expect(response.fromServiceWorker()).toBe(true);
  const policy = response.headers()['content-security-policy'];
  expect(plain(policy)).toBe(plain(sitePolicy));
  expect(policy).not.toBe(sitePolicy);
  // Every script tag in the page carries the policy's nonce.
  const scriptTags = html => (html.match(/<script[\s>]/g) || []).length;
  const withNonce = (html, p) => html.split('<script nonce="' + p.match(/'nonce-([^']+)'/)[1] + '"').length - 1;
  const body = await response.text();
  // The page runs its files from one module tag, its entry (docs/plans/es-modules-plan.md, slice 10).
  const entry = /<script nonce="[^"]+"[^>]*\bdata-fv-entry\b[^>]*>/.exec(body)[0];
  expect(entry).toContain('type="module"');
  expect(entry).toContain(`src="${entryFile(PHONE, DIST)}"`);
  expect(scriptTags(body)).toBeGreaterThan(5);
  expect(withNonce(body, policy)).toBe(scriptTags(body));
  await openWording(page);
  expect(await page.evaluate(() => sessionStorage.getItem('__csp'))).toBeNull();

  // Offline, the saved page comes with the policy it was saved with.
  await context.setOffline(true);
  const offline = await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  const saved = offline.headers()['content-security-policy'];
  expect(plain(saved)).toBe(plain(sitePolicy));
  const savedBody = await offline.text();
  expect(withNonce(savedBody, saved)).toBe(scriptTags(savedBody));
  expect(await page.evaluate(() => sessionStorage.getItem('__csp'))).toBeNull();
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('offline, every page opens from the saved copy as one release', async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  const failed = [];
  page.on('response', r => r.status() >= 500 && failed.push(r.status() + ' ' + r.url()));
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');

  await context.setOffline(true);
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/');
  await appDrawn(page);
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  await expectOneRelease(page, 'a');
  expect(notSw(server.takeLog())).toEqual([]);
  expect(failed).toEqual([]);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('offline, the Work Wall draws its first pages and Bulletins draws its photo, from the saved copy', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  // The sample class's pictures are in the install's saved copy.
  expect(await cachedText(page, '/assets/sample-bulletins/cell-board-1.svg')).toContain('<svg');
  const saved = await page.evaluate(async () => {
    const hit = await caches.match('/assets/sample-work/light-lab-marcus-1-thumb.jpg');
    return !!hit;
  });
  expect(saved).toBe(true);

  await context.setOffline(true);
  server.takeLog();
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  const drawn = sel =>
    page.evaluate(s => [...document.querySelectorAll(s)].map(i => i.complete && i.naturalWidth > 0), sel);
  const allDrawn = async sel => {
    await expect.poll(async () => (await drawn(sel)).length, { timeout: 15000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await drawn(sel)).every(Boolean)).toBe(true);
  };
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-tg-row[data-aid="sci8a21"] [data-action="m-grade-row-menu"]').click();
  await page.locator('#m-sheet-container [data-action="m-work-wall"]').click();
  await allDrawn('#work-wall-overlay .ww-img[src]');

  await page.goto(server.origin + '/teacher-mobile/');
  await appDrawn(page);
  await page.locator('.m-tab-item[data-tab="bulletins"]').click();
  await allDrawn('#m-bulletin-feed img');
  expect(notSw(server.takeLog())).toEqual([]);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('a release while a tab is open: the tab stays on one release until the quiet reload brings the new one', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await expectOneRelease(page, 'a', ['constants', 'shell']);
  await ownLookPassed(page);

  // The release. The open tab has not looked for it yet: the wording,
  // loaded now, comes from the saved copy, the same release as the rest of the tab.
  server.takeLog();
  server.release('b', filesOf('b'));
  await openWording(page);
  expect(notSw(server.state.log)).toEqual([]);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);

  // The teacher leaves the tab and comes back: shared/auto-update.ts looks
  // for a new version, the new worker installs and takes over, and the tab
  // reloads before it is touched.
  await setHidden(page, true);
  const reloaded = page.waitForEvent('framenavigated', { timeout: 30000 });
  await setHidden(page, false);
  await reloaded;
  await appDrawn(page);
  await expect.poll(() => cacheNames(page), INSTALL).toEqual(['fullvision-b']);
  await openWording(page);
  await expectOneRelease(page, 'b', ['constants', 'shell', 'wording']);

  // The network was asked for the new worker, and for the pages and the
  // changed files once each (the install), and for the reloaded page: no file
  // twice, so the reload took its files from the new saved copy.
  const log = server.takeLog();
  const changed = Object.values(STAMPED).map(rel => '/' + rel);
  expect(log).toContain('/sw.js');
  // The app took the class out of the address as it opened, so the reload asks for the page alone.
  expect(sorted(notSw(log))).toEqual(sorted(notSw([...ALWAYS, ...changed, '/teacher-mobile/'])));
  expect(errors).toEqual([]);
});

test('a release before a fresh load: that load runs the new release from the network, the next from the saved copy', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  await page.goto(server.origin + '/favicon.svg');

  server.release('b', filesOf('b'));
  server.takeLog();
  // The page's own load is what tells the browser to look for a new sw.js.
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  await expectOneRelease(page, 'b', ['constants', 'shell', 'wording']);
  // Its files came from the network, as before this change.
  const log = server.takeLog();
  expect(log).toContain(CALC);
  expect(log).toContain('/' + STAMPED.shell);

  // The new worker installed behind that load. The next load is a repeat visit.
  await expect.poll(() => cacheNames(page), INSTALL).toEqual(['fullvision-b']);
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state), INSTALL)
    .toBe('activated');
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'b', ['constants', 'shell']);
  expect(errors).toEqual([]);
});

test('new HTML with an old worker: the files come from the network, never the old saved copy', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  // The tab is on release a, its files from the saved copy.
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'a', ['constants', 'shell']);

  // Release b, but this device cannot fetch the new sw.js: the old worker
  // stays in charge, holding release a's files.
  server.release('b', filesOf('b'));
  server.state.fail.add('/sw.js');
  server.takeLog();
  for (const visit of [1, 2]) {
    // The same tab reloads, then opens the address afresh.
    if (visit === 1) await page.reload();
    else await page.goto(server.origin + '/teacher-mobile/?course=sci8');
    await appDrawn(page);
    await openWording(page);
    await expectOneRelease(page, 'b', ['constants', 'shell', 'wording']);
    const log = server.takeLog();
    // Every stamped file, and an unchanged one, was asked of the network.
    for (const key of ['constants', 'shell', 'wording']) expect(log, visit).toContain('/' + STAMPED[key]);
    expect(log).toContain(CALC);
  }
  // The old worker's cache is still exactly release a: nothing from b was
  // written over it, the page included.
  expect(await cacheNames(page)).toEqual(['fullvision-a']);
  for (const rel of Object.values(STAMPED)) expect(await cachedText(page, '/' + rel), rel).toBe(filesOf('a')[rel]);
  expect(releaseIn(await cachedText(page, '/' + PHONE))).toBe('fullvision-a');

  // With the network gone, the b page is refused a's copy of an installed
  // file: a missing file, not a mix.
  await context.setOffline(true);
  expect(await page.evaluate(calc => fetch(calc).then(r => r.status), CALC)).toBe(503);
  // A fresh offline load is the saved page with its own files: all release a.
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);
  expect(await page.evaluate(calc => fetch(calc).then(r => r.status), CALC)).toBe(200);
  await context.setOffline(false);

  // Once sw.js can be fetched, the next look installs b.
  server.state.fail.clear();
  await installs(page, 'b');
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'b', ['constants', 'shell']);
  expect(errors).toEqual([]);
});

test('a failed install: no mix online, the old release offline, and the next try installs', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  const a = { ...filesOf('a'), [EXCEL]: readFileSync(join(DIST, EXCEL), 'utf-8') + '\n/* a */\n' };
  const b = { ...filesOf('b'), [EXCEL]: readFileSync(join(DIST, EXCEL), 'utf-8') + '\n/* b */\n' };
  server.release('a', a);
  await firstVisit(page, 'a');

  // Release b; one of its downloads fails, so the install fails.
  server.release('b', b);
  server.state.fail.add('/' + EXCEL);
  expect(await update(page)).toBe('redundant');
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state)).toBe(
    'activated',
  );
  expect(await cachedText(page, '/' + STAMPED.constants)).toBe(a[STAMPED.constants]);

  // Online, the old worker sees a page from another release and sends its
  // files to the network: the tab runs b, whole.
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  await expectOneRelease(page, 'b', ['constants', 'shell', 'wording']);
  expect(server.takeLog()).toContain(CALC);

  // Offline, the old release still opens, whole.
  await context.setOffline(true);
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);
  await context.setOffline(false);

  // The download works again: the next look installs b, and b is a repeat visit.
  server.state.fail.clear();
  await installs(page, 'b');
  expect(
    await page.evaluate(
      async ({ urls, record }) => {
        const cache = await caches.open('fullvision-b');
        const missing = [];
        for (const url of [...urls, record]) if (!(await cache.match(url))) missing.push(url);
        return missing;
      },
      { urls: URLS, record: RECORD },
    ),
  ).toEqual([]);
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await openWording(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'b', ['constants', 'shell', 'wording']);
  expect(errors).toEqual([]);
});

test('a worker that has lost track of a page sends its files to the network', async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  // Known: a file comes from the saved copy.
  server.takeLog();
  expect(await page.evaluate(calc => fetch(calc).then(r => r.status), CALC)).toBe(200);
  expect(notSw(server.takeLog())).toEqual([]);

  // The browser stops the idle worker. Started again, it remembers no page.
  await stopWorker(context, page);
  expect(await page.evaluate(calc => fetch(calc).then(r => r.status), CALC)).toBe(200);
  expect(notSw(server.takeLog())).toEqual([CALC]);
  await openWording(page);
  expect(server.takeLog()).toContain('/' + STAMPED.wording);
  // The network still serves release a, so the tab is still one release, and
  // the saved copy was not written over.
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);

  // Offline, a lost page still gets the saved copy, as it did before.
  await context.setOffline(true);
  await stopWorker(context, page);
  expect(await page.evaluate(file => fetch(file).then(r => r.status), '/' + servedAt('shared/data.ts', PHONE))).toBe(
    200,
  );
  await context.setOffline(false);

  // The next load is known again.
  server.takeLog();
  await page.reload();
  await appDrawn(page);
  await openWording(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  expect(errors).toEqual([]);
});

test('a page that names no release gets its files from the network: the student page', async ({ page }) => {
  test.setTimeout(90_000);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  server.takeLog();
  // On a teacher's device the worker is there; the student page has no tag.
  await page.goto(server.origin + '/s/');
  await page.waitForLoadState('load');
  expect(await page.evaluate(() => document.querySelector('meta[name="fv-release"]'))).toBeNull();
  const log = server.takeLog();
  // Files the worker holds a saved copy of were still asked of the network.
  for (const src of ['shared/html.ts', 'shared/loading-screen.ts', 's/page-view.ts'])
    expect(log, src).toContain('/' + servedAt(src, 's/index.html'));
});

/* What this release's cache is missing of the install: the pages, the files
   and the record a finished install writes last. */
async function missingFromInstall(page, name) {
  return page.evaluate(
    async ({ cacheName, urls, record }) => {
      if (!(await caches.keys()).includes(cacheName)) return ['no cache'];
      const cache = await caches.open(cacheName);
      const missing = [];
      for (const url of [...urls, record]) if (!(await cache.match(url))) missing.push(url);
      return missing;
    },
    { cacheName: 'fullvision-' + name, urls: URLS, record: RECORD },
  );
}

test('after Sign Out the worker installs again: the next visits come from the saved copy and the app starts offline', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  const failed = [];
  page.on('response', r => r.status() >= 500 && failed.push(r.status() + ' ' + r.url()));
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  expect(await missingFromInstall(page, 'a')).toEqual([]);

  // Sign Out and Leave Demo Mode both end in signOut, which deletes every
  // cache on the device. Two things that are not the install's show it did.
  await page.evaluate(async () => {
    await (await caches.open('fullvision-a')).put('/__not-the-installs', new Response('x'));
    await (await caches.open('another-cache')).put('/x', new Response('x'));
  });
  await Promise.all([
    page.waitForURL(/\/login\.html/, { timeout: 30000 }),
    page.evaluate(() => void window.signOut({ force: true })),
  ]);
  await page.waitForLoadState('load');
  await expect.poll(() => cacheNames(page)).not.toContain('another-cache');
  expect(await cachedText(page, '/__not-the-installs')).toBeNull();

  // The first visit after it: the worker finds its install gone, sends the
  // files to the network and installs again behind the page.
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  await expectOneRelease(page, 'a', ['constants', 'shell']);
  await expect.poll(() => missingFromInstall(page, 'a'), { timeout: 30000 }).toEqual([]);
  expect(await cacheNames(page)).toEqual(['fullvision-a']);
  for (const rel of Object.values(STAMPED)) expect(await cachedText(page, '/' + rel), rel).toBe(filesOf('a')[rel]);

  // The second visit is a repeat visit again: no file asked of the network.
  server.takeLog();
  await page.goto(server.origin + '/login.html?demo=1');
  await page.waitForURL(/\/teacher-mobile\//, { timeout: 15000 });
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'a', ['constants', 'shell']);

  // Offline, the app starts and draws the class, and the wording, never asked
  // for since the sign-out, loads.
  await context.setOffline(true);
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await expect(page.locator('body')).toContainText('Science 8');
  await openWording(page);
  await expectOneRelease(page, 'a', ['constants', 'shell', 'wording']);
  expect(failed).toEqual([]);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('a file that arrives stale during an install is not saved: the install fails and no load mixes releases', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  const stale = '/' + STAMPED.constants;
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');

  // Release b. While it installs, one address still answers release a's
  // bytes: a real 200 with a script's type, so only its fingerprint tells.
  const installed = await update(page, () => {
    server.release('b', filesOf('b'));
    server.state.files[stale] = Buffer.from(filesOf('a')[STAMPED.constants]);
  });
  // Each try asked for it twice: as the install asks for every file, then
  // again under an address no cache on the way has seen.
  const tries = server.takeLog().filter(u => u.split('?')[0] === stale);
  server.state.files[stale] = Buffer.from(filesOf('b')[STAMPED.constants]);
  expect(installed).toBe('redundant');
  expect(tries[0]).toBe(stale);
  expect(tries.filter(u => u === stale).length).toBeGreaterThan(0);
  expect(tries.filter(u => /\?sw=/.test(u)).length).toBe(tries.filter(u => u === stale).length);
  expect(await cachedText(page, stale)).toBe(filesOf('a')[STAMPED.constants]);

  // Three loads: each runs one release, whichever worker answers it. The
  // first is the old worker sending a newer page's files to the network; the
  // look for sw.js behind it installs b, now that every file matches. Each
  // next load waits until that install has taken over (settles).
  for (const load of [1, 2, 3]) {
    await page.goto(server.origin + '/teacher-mobile/?course=sci8');
    await appDrawn(page);
    const now = await running(page);
    expect(now.page, 'load ' + load).toBe('fullvision-b');
    expect(now.stamps, 'load ' + load).toEqual({ constants: 'b', shell: 'b' });
    // Whichever release's cache holds the file, it holds that release's bytes.
    const held = await page.evaluate(async url => {
      const out = {};
      for (const name of await caches.keys()) {
        const copy = await (await caches.open(name)).match(url);
        if (copy) out[name] = await copy.text();
      }
      return out;
    }, stale);
    for (const [name, text] of Object.entries(held)) {
      expect(text, name).toBe(filesOf(name.replace('fullvision-', ''))[STAMPED.constants]);
    }
    await settles(page);
  }
  await installs(page, 'b');
  expect(await missingFromInstall(page, 'b')).toEqual([]);
  expect(await cachedText(page, stale)).toBe(filesOf('b')[STAMPED.constants]);
  server.takeLog();
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  expect(filesAsked(server.takeLog())).toEqual([]);
  await expectOneRelease(page, 'b', ['constants', 'shell']);
  expect(errors).toEqual([]);
});

test("opening an installed file's address as a page does not write over its saved copy", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors = watch(page);
  const file = '/' + STAMPED.constants;
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');

  // Release b is live, but this device cannot fetch the new sw.js: worker a
  // is in charge, holding release a's files.
  server.release('b', filesOf('b'));
  server.state.fail.add('/sw.js');
  for (const address of [file, file + '?x=1']) {
    const answer = await page.goto(server.origin + address);
    // The network's file is what the tab shows.
    expect(await answer.text()).toBe(filesOf('b')[STAMPED.constants]);
    expect(await cachedText(page, file), address).toBe(filesOf('a')[STAMPED.constants]);
  }
  expect(await cacheNames(page)).toEqual(['fullvision-a']);

  // Offline, the saved page starts with its own files: all release a.
  await context.setOffline(true);
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await expectOneRelease(page, 'a', ['constants', 'shell']);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test("an undo's untagged page is not saved over this release's page: offline stays one release", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  server.release('a', filesOf('a'));
  await firstVisit(page, 'a');
  const tagged = await cachedText(page, '/' + PHONE);
  expect(tagged).toContain('content="fullvision-a"');

  // An undo of this build is live (pages with no tag, new files), but its
  // sw.js cannot be fetched yet: worker a is still in charge.
  server.release('u', filesOf('u'));
  for (const rel of releasePages(distSw())) {
    server.state.files['/' + rel] = Buffer.from(
      readFileSync(join(DIST, rel), 'utf-8').replace(/<meta name="fv-release" content="[^"]*" \/>/g, ''),
    );
  }
  server.state.fail.add('/sw.js');
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  // The untagged page is not kept: the saved page is still release a's.
  expect(await cachedText(page, '/' + PHONE)).toBe(tagged);

  // Offline, the saved page starts with its own files: all release a.
  await context.setOffline(true);
  await page.goto(server.origin + '/teacher-mobile/?course=sci8');
  await appDrawn(page);
  await expectOneRelease(page, 'a', ['constants', 'shell']);
  await context.setOffline(false);
});
