// What a teacher's own browser still held on Dec 28 2026, the day before FullVision moved to new tables: one waiting save of
// every kind (tests/fixtures/device-dec-28-kinds.json), the photos and files with them, and a class made with no internet.
// The site as it is released sends each of them to the old tables once, in an order they take, and says that none failed.
// The old data layer is there for this alone, so whatever is taken out of the site must leave it working.
// A real browser, as the sender keeps its saves in IndexedDB and takes a Web Lock.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { demoServer } from '../layer/demo/server.ts';
import { fillBrowser, readBrowser } from './browser-holds.js';
import { oldTables } from './device-dec-28-server.mjs';
import { NO_WORKER } from './new-app.js';
import { newAppServer } from './new-app-server.mjs';

const read = name => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'));
const HELD = read('device-dec-28');
const { kinds: KINDS } = read('device-dec-28-kinds');
const rowsOf = (held, database, store) => (held.databases[database]?.stores[store].rows ?? []).map(([row]) => row);
const [CLASS, OTHER_CLASS] = ['e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002'];
const LETTERS = [
  { id: 'e0000000-0000-4000-8000-000000000500', name: 'Work', weight: 100, display_order: 0, calc_mode: 'points' },
];
const OTHERS = [{ id: 'e0000000-0000-4000-8000-000000000501', name: 'Labs', weight: 100, display_order: 0 }];

/* Class Settings queues a list of categories with the one it was made over, and it goes only over that one. The device's own
   (LETTERS) was queued without, and is what the server has already: it is settled with nothing sent. */
const inOrder = HELD.databases['fv-outbox'].stores.q.rows;
const own = inOrder.map(([row]) => row).find(({ entry }) => entry.endpoint === 'save_categories');
const guarded = structuredClone(own);
guarded.id = guarded.entry.id = '00000000-0000-4000-8000-0000000000ca';
Object.assign(guarded.entry, {
  key: `course:${OTHER_CLASS}`,
  payload: { p_course_id: OTHER_CLASS, p_categories: [{ ...OTHERS[0], name: 'Labs and Projects' }] },
  guard: { expected: [{ ...OTHERS[0], displayOrder: 0, calcMode: 'points' }] },
});
if ('seq' in guarded) guarded.seq = Math.max(...inOrder.map(([row]) => row.seq)) + 1;
inOrder.push([guarded]);

/* A quiz's picture chosen with no internet. It waits in a list of its own, and asks for its place itself (`resume`,
   shared/data-quiz-pictures-send.ts). */
const PICTURE = 'e0000000-0000-4000-8000-000000000971';
const QUIZ = 'e0000000-0000-4000-8000-000000000317';
const photos = HELD.databases['fv-photo-queue'].stores;
const pictureFile = { id: 'pquizpicture01', batch: '00000000-0000-4000-8000-0000000000cb', mime: 'image/jpeg' };
photos.meta.rows.push([
  {
    ...photos.meta.rows[1][0],
    ...pictureFile,
    ids: { course: CLASS, assessment: QUIZ, resource: PICTURE, file: pictureFile.id },
  },
]);
photos.blobs.rows.push([{ ...photos.blobs.rows[1][0], type: 'image/jpeg' }, pictureFile.id]);
const pictures = `gb-quiz-pictures-${CLASS}`;
HELD.localStorage[pictures] = JSON.stringify({
  ...JSON.parse(HELD.localStorage[pictures]),
  [PICTURE]: {
    ...{ id: PICTURE, aid: QUIZ, description: 'A map of the harbour', sent: null, mime: 'image/jpeg', bytes: 60 },
    ...{ status: 'waiting', file: `photo-queue:${pictureFile.id}`, key: pictureFile.batch, qids: [pictureFile.id] },
  },
});

const WAITING = rowsOf(HELD, 'fv-outbox', 'q').map(({ entry }) => entry);
const SENT = WAITING.filter(({ id }) => id !== own.id);
const TEACHER = { id: WAITING[0].owner, email: 'teacher@example.ca', user_metadata: { display_name: 'Sam Teacher' } };
const LOCAL = new Set([
  ...Object.values(JSON.parse(HELD.localStorage['fv-idmap-v1'])).flatMap(ofClass =>
    Object.values(ofClass).map(({ localId }) => localId),
  ),
  ...['stu_bea', 'stu_ken', 'a_quiz', 'tag_read', 'sec_maps', 'sub_geo'],
]);
/** What follows a waiting save once it is answered. The files it started are all there; a PDF's own file, after its pages
    (one waits as a save already); and what a class made with no internet had in it (gb-*-cmy7l2i8zyeg). */
const FOLLOWS = [
  ...['bulletin_file', 'handout_file', 'handout_original', 'handout_original'].map(file => `finish_${file}`),
  ...['handout_upload', 'handout_upload', 'work_upload', 'work_upload'].map(file => `finish_${file}`),
  ...['start_handout_original', 'start_quiz_picture_upload', 'finish_quiz_picture_upload'],
  ...['upsert_subject', 'upsert_section', 'upsert_tag', 'create_assessment', 'update_assessment'],
  ...['create_student_and_enroll', 'create_student_and_enroll', 'create_observation', 'upsert_tag_score'],
].sort();

const session = () => ({
  access_token: 'a.e30.b',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: TEACHER,
});

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
/** What the send adds or takes off: how long ago it was made, the key a second send goes by, and a mark of the app's own. */
const ADDED = new Set(['p_made_ms_ago', 'p_idempotency_key', '_changed_only']);
/** The same save, but for the ids the device made up, which have become the server's. */
function isSame(held, sent) {
  if (LOCAL.has(held)) return UUID.test(sent);
  if (!held || typeof held !== 'object') return held === sent;
  if (!sent || typeof sent !== 'object') return false;
  const names = new Set([...Object.keys(held), ...Object.keys(sent)]);
  return [...names].every(name => {
    const [key, at] = LOCAL.has(name) ? [Object.keys(sent).find(each => UUID.test(each)), name] : [name, name];
    return ADDED.has(name) || !(at in held || held === sent) || isSame(held[at], sent[key]);
  });
}
const saidOf = ({ endpoint, payload }) =>
  `${endpoint} (${KINDS[endpoint]?.what}) ${JSON.stringify(payload)}`.slice(0, 220);

let site, server, tables, context, page, broke;

test.beforeAll(() => {
  test.setTimeout(240_000);
  site = mkdtempSync(join(tmpdir(), 'fv-dec-28-'));
  execFileSync('bash', ['scripts/build.sh', site], {
    stdio: 'pipe',
    env: { ...process.env, FV_SITE: 'new', SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'k' },
  });
});
test.afterAll(() => rmSync(site, { recursive: true, force: true }));

test.beforeEach(async ({ playwright, browserName }) => {
  tables = oldTables({
    theirs: { course: CLASS, has: id => id.startsWith('e0000000-') },
    localIds: LOCAL,
    categories: classId => (classId === CLASS ? LETTERS : OTHERS),
  });
  const things = { things: [] };
  const moved = demoServer({ now: () => Date.now(), classIds: () => [], classOf: () => things, isOwn: () => true });
  server = await newAppServer();
  server.folder = site;
  server.supabase = async (name, sent) => {
    if (name === 'token') return { json: session() };
    if (name === 'user') return { json: TEACHER };
    if (name === 'logout') return { json: {} };
    if (name === 'me') return { json: null };
    if (name === 'my_classes') return { json: await moved.classes() };
    if (name === 'exchange') {
      const { p_device: device, p_class: classId, p_since: since, p_changes: changes } = sent;
      return { json: await moved.exchange({ device, classId, since, changes }) };
    }
    return tables.answer(name, sent);
  };
  server.files = (path, bytes) => tables.file(path, bytes);
  context = await playwright[browserName].launchPersistentContext('', {
    ...NO_WORKER,
    bypassCSP: true, // the site's own comes from Netlify
    timezoneId: 'America/Vancouver',
  });
  await context.addInitScript(url => {
    Object.defineProperty(window, '__ENV', { value: { SUPABASE_URL: url, SUPABASE_KEY: 'k' }, writable: false });
  }, server.site);
  page = await context.newPage();
  broke = [];
  page.on('pageerror', error => {
    // The phone's Grade tab says this of a teacher with no class in the new tables, whatever waits.
    if (error.message !== 'A class came without its id.') broke.push(String(error.stack ?? error));
  });
  await page.goto(server.site + '/favicon.svg'); // a page of this address that runs nothing
  await page.evaluate(fillBrowser, HELD);
});
test.afterEach(async () => {
  await context.close();
  server.close();
});

const left = async () => {
  const held = await page.evaluate(readBrowser);
  return {
    waiting: rowsOf(held, 'fv-outbox', 'q').map(({ entry }) => `${entry.endpoint}: ${entry.last_error}`),
    failed: rowsOf(held, 'fv-outbox', 'dead').map(row => JSON.stringify(row).slice(0, 300)),
    files: rowsOf(held, 'fv-photo-queue', 'meta').map(
      ({ ids, state, last_error }) => `${JSON.stringify(ids)}: ${state} ${last_error}`,
    ),
  };
};

/** Each one lands, once, and its files; the device keeps none; nothing says it failed. */
async function allArrive() {
  await expect(async () => {
    expect(await left()).toEqual({ waiting: [], failed: [], files: [] });
    // Between two of them the device can hold none for a moment.
    expect(tables.arrived).toHaveLength(SENT.length + FOLLOWS.length);
  }).toPass({ timeout: 100_000, intervals: [1000] });
  expect(tables.refused).toEqual([]);

  const arrived = [...tables.arrived];
  const missing = SENT.filter(entry => {
    const key = entry.payload.p_idempotency_key;
    const at = arrived.findIndex(
      ({ name, sent }) =>
        name === entry.endpoint && (!key || sent.p_idempotency_key === key) && isSame(entry.payload, sent),
    );
    if (at >= 0) arrived.splice(at, 1);
    return at < 0;
  });
  expect(missing.map(saidOf)).toEqual([]);
  // What is over but those was sent twice, or is nothing the teacher did.
  expect(arrived.map(({ name }) => name).sort()).toEqual(FOLLOWS);
  expect([...new Set(SENT.map(({ endpoint }) => endpoint))].sort()).toEqual(Object.keys(KINDS).sort());

  // Every photo and file that waited, whole, and none of them twice.
  const bytes = rowsOf(HELD, 'fv-photo-queue', 'blobs').length;
  expect(new Set([...tables.files.keys()].map(path => path.replace('-thumb', ''))).size).toBe(bytes);
  expect(tables.again).toEqual([]);
  expect(broke).toEqual([]);
  // With none of the old grade math in the page (docs/decisions/2026-12-30-one-place-for-grade-math.md).
  expect(await page.evaluate(() => ['Calc', 'getOverallProficiency'].filter(name => name in window))).toEqual([]);
}
const signedIn = () =>
  page.evaluate(s => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), session());

test.describe('a browser from Dec 28 2026', () => {
  test.describe.configure({ timeout: 180_000 }); // about 170 saves, one at a time, with the queue's own waits
  test('opened on the computer, sends each kind of waiting save once', async () => {
    await signedIn();
    await page.goto(server.site + '/dashboard');
    await allArrive();
    await expect(page.getByTitle('All changes saved')).toBeAttached();
  });

  test('signed in again on the computer, sends each kind once', async () => {
    await page.goto(server.site + '/login.html');
    await page.getByLabel('Email').fill(TEACHER.email);
    await page.getByLabel('Password', { exact: true }).fill('a-made-up-word');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await allArrive();
  });

  test('opened on a phone, sends each kind once', async () => {
    await signedIn();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(server.site + '/teacher-mobile/');
    await allArrive();
  });

  test('keeps the photos the old tables turn down on this computer', async () => {
    tables.refusesWork = true;
    await signedIn();
    await page.goto(server.site + '/dashboard');
    const students = rowsOf(HELD, 'fv-photo-queue', 'meta').filter(({ ids }) => ids.enrollment);
    await expect
      .poll(() => tables.arrived.filter(({ name }) => name === 'start_work_upload').length, { timeout: 60_000 })
      .toBe(2);
    await expect.poll(async () => (await left()).waiting, { timeout: 60_000 }).toEqual([]);
    const held = await page.evaluate(readBrowser);
    const kept = rowsOf(held, 'fv-photo-queue', 'meta').map(({ id }) => id);
    expect(kept.sort()).toEqual(students.map(({ id }) => id).sort());
    expect(rowsOf(held, 'fv-photo-queue', 'blobs')).toHaveLength(students.length);
  });
});
