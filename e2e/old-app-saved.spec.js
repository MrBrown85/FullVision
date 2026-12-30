/**
 * A browser that still holds the computer app from before December 29 2026 opens the new one: with that app's worker in
 * charge, with the old app's own address, and with no internet once the new release is saved. What the device kept
 * for the teacher is not touched, and a mark the old app left waiting is sent once there is an answer, not before.
 *
 * The old app is gone from the repository. Its worker is kept as it was in e2e/old-release/, beside pages that stand in for
 * its own. FV_UPGRADE_FROM names a whole build of it to start from instead.
 */
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { outboxHeld } from './outbox-read.js';
import { startServer } from './sw-versions-server.mjs';

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: 'serial', timeout: 180_000 }); // one worker, so the new release is built once
const INSTALL = { timeout: 60_000 };
let TMP, OLD, NEW, server;

/** What keeps a mark until it is sent: the old app's own files, which the new one has too. */
const OUTBOX = ['outbox-store', 'outbox-idb', 'outbox-mirror', 'offline-queue'];
async function outboxCode() {
  const input = join(TMP, 'outbox.js');
  writeFileSync(input, OUTBOX.map(name => `import ${JSON.stringify(resolve(`shared/${name}.ts`))};\n`).join(''));
  const lib = { entry: input, formats: ['iife'], name: 'oldOutbox' };
  const [{ output }] = await build({ configFile: false, logLevel: 'error', build: { lib, write: false } });
  return output[0].code;
}

/** The old release's worker, and a page at each address it saves. */
async function oldRelease() {
  const root = join(TMP, 'old');
  const page = `<!doctype html><html><head><meta name="fv-release" content="fullvision-old-release" /><title>The Old App</title></head>
<body>The old app<script src="/bundle/old.js"></script></body></html>`;
  for (const at of ['index.html', 'login.html', 'launch.html', 'teacher/app.html', 'teacher-mobile/index.html']) {
    mkdirSync(dirname(join(root, at)), { recursive: true });
    writeFileSync(join(root, at), page);
  }
  mkdirSync(join(root, 'bundle'));
  writeFileSync(join(root, 'bundle/old.js'), `${await outboxCode()}\nnavigator.serviceWorker.register('/sw.js');\n`);
  copyFileSync('e2e/old-release/sw.js', join(root, 'sw.js'));
  return root;
}

test.beforeAll(async () => {
  test.setTimeout(180_000);
  TMP = mkdtempSync(join(tmpdir(), 'fv-old-app-'));
  OLD = process.env.FV_UPGRADE_FROM || (await oldRelease());
  NEW = join(TMP, 'new');
  execFileSync('bash', ['scripts/build.sh', NEW], {
    stdio: 'pipe',
    env: {
      ...process.env,
      FV_SITE: 'new',
      COMMIT_REF: 'the-new-release',
      SUPABASE_URL: 'https://e2e-test.supabase.co',
      SUPABASE_KEY: 'e2e-test-anon-key',
    },
  });
  server = await startServer();
});
test.afterAll(() => (rmSync(TMP, { recursive: true, force: true }), server?.close()));

const caches_ = page => page.evaluate(() => caches.keys()).catch(() => []); // while the page reloads
const oldCopies = async page => (await caches_(page)).filter(name => /^fullvision-/.test(name)).length;

/** Goes to an address. Never from a page that may be on its way somewhere itself, as the new app is to Sign In: the browser
    then drops the visit, and `goto` waits for ever. Such a page is left for a new tab. */
const visit = (page, at) => page.goto(server.origin + at, { waitUntil: 'commit' });
async function visitInNewTab(page, at) {
  const tab = await page.context().newPage();
  await page.close();
  await visit(tab, at);
  return tab;
}

/** The old app has been opened here: its worker runs the page, its files are saved, and a mark waits to be sent. */
async function leaveTheOldAppHere(page) {
  Object.assign(server.state, { root: OLD, down: false });
  await visit(page, '/login.html?demo=1');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => oldCopies(page), INSTALL).toBe(1);
  await visit(page, '/dashboard');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), INSTALL).toBe(true);
  // By hand, under names of the test's own beside the app's, so either app may do as it likes with its own.
  await page.evaluate(async () => {
    localStorage.setItem('kept-by-the-old-app', 'a class');
    await new Promise((done, fail) => {
      const open = indexedDB.open('kept-by-the-old-app');
      open.onupgradeneeded = () => open.result.createObjectStore('marks', { autoIncrement: true }).add('a mark');
      open.onsuccess = () => (open.result.close(), done());
      open.onerror = fail;
    });
  });
}
const stillKept = page =>
  page.evaluate(async () => {
    const db = await new Promise(done => {
      const open = indexedDB.open('kept-by-the-old-app');
      open.onsuccess = () => done(open.result);
    });
    const marks = await new Promise(done => {
      const all = db.transaction('marks').objectStore('marks').getAll();
      all.onsuccess = () => done(all.result);
    });
    db.close();
    return [localStorage.getItem('kept-by-the-old-app'), marks];
  });

/** The new app drew a page of its own: its sign-in page, or, for someone signed in, any. */
async function expectNewApp(page, { isSignedIn = !!process.env.FV_UPGRADE_FROM } = {}) {
  if (isSignedIn) await expect(page.locator('#root')).not.toBeEmpty();
  else await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
  await expect(page.locator('script[src*="/teacher"], #app-loading')).toHaveCount(0);
  await expect(page).not.toHaveTitle('The Old App');
}

for (const address of ['/dashboard', '/teacher/app.html', '/gradebook', '/student?id=s1', '/login.html'])
  test(`the old app's worker hands over at ${address}`, async ({ page }) => {
    await leaveTheOldAppHere(page);
    server.state.root = NEW;
    await visit(page, address);
    await expectNewApp(page);

    // Its copy goes, and the new release opens from its own with no internet, whatever the address.
    await expect.poll(() => oldCopies(page), INSTALL).toBe(0);
    await page.evaluate(() => navigator.serviceWorker.ready);
    server.state.down = true;
    let tab = page;
    for (const at of [address, '/dashboard']) {
      tab = await visitInNewTab(tab, at);
      await expectNewApp(tab);
    }
    expect(await stillKept(tab)).toEqual(['a class', ['a mark']]);
  });

test('with no internet before the new release has come, the old copy still opens, and the next visit is new', async ({
  page,
}) => {
  await leaveTheOldAppHere(page);
  server.state.root = NEW;
  server.state.down = true;
  await visit(page, '/dashboard');
  await expect(page.locator('meta[name="fv-release"]')).toHaveCount(1); // the new app's page has none
  server.state.down = false;
  await visit(page, '/dashboard');
  await expectNewApp(page);
});

test('a mark the old app left waiting stays until the server has it, and is sent once', async ({ page, context }) => {
  test.skip(!!process.env.FV_UPGRADE_FROM, 'A whole build of the old app opens its class first.');
  const MARK = {
    p_enrollment_id: 'e0000000-0000-4000-8000-000000000001',
    p_assessment_id: 'a0000000-0000-4000-8000-000000000001',
    p_tag_id: 'c0000000-0000-4000-8000-000000000001',
    p_value: 3,
  };
  const user = { id: '0b5e0000-0000-4000-8000-000000000001', email: 'made.up@example.com', aud: 'authenticated' };
  let isUp = false;
  const [tried, taken] = [[], []];
  await context.route('https://e2e-test.supabase.co/**', async route => {
    const [url, headers] = [new URL(route.request().url()), { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }]; // prettier-ignore
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/user') return route.fulfill({ headers, json: user });
    if (!url.pathname.endsWith('/rpc/upsert_tag_score')) return route.fulfill({ status: 503, headers, json: { message: 'down' } }); // prettier-ignore
    (isUp ? taken : tried).push(route.request().postDataJSON());
    return route.fulfill(isUp ? { headers, json: 'ok' } : { status: 503, headers, json: { message: 'down' } });
  });

  await leaveTheOldAppHere(page);
  await page.evaluate(
    async ([mark, who]) => {
      const late = Math.floor(Date.now() / 1000) + 86_400;
      const session = { access_token: 'made.up.token', refresh_token: 'made-up', token_type: 'bearer', expires_in: 86_400, expires_at: late, user: who }; // prettier-ignore
      localStorage.setItem('sb-e2e-test-auth-token', JSON.stringify(session));
      await window.v2Queue.ready();
      window.v2Queue.enqueue('upsert_tag_score', mark, { noFlush: true });
    },
    [MARK, user],
  );
  const waits = async () => (await outboxHeld(page)).entries.map(({ endpoint, payload }) => [endpoint, payload]);
  await expect.poll(waits).toEqual([['upsert_tag_score', MARK]]);

  server.state.root = NEW;
  await visit(page, '/dashboard');
  await expectNewApp(page, { isSignedIn: true });
  await expect.poll(() => tried.length, INSTALL).toBeGreaterThan(0);
  expect(await waits()).toEqual([['upsert_tag_score', MARK]]);
  expect(taken).toEqual([]);

  isUp = true;
  await expect.poll(waits, INSTALL).toEqual([]);
  expect(taken).toEqual([expect.objectContaining(MARK)]);
});
