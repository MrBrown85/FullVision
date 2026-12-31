// NOT FINISHED (Dec 30 2026): the test below only prints what the live site sent. It checks nothing yet, and has not run to its end.
// What a teacher's own browser still held on Dec 28 2026, the day before FullVision moved to new tables: one waiting save of
// every kind, the photos and files with them, and a class made with no internet. The live site sends each of them to the old
// tables once, in an order they take. This stands in the way of anyone taking that away while a device may still hold some.
// A real browser, as the sender keeps its saves in IndexedDB and takes a Web Lock.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { demoServer } from '../layer/demo/server.ts';
import { oldTables } from './device-dec-28-server.mjs';
import { fillBrowser, readBrowser } from './browser-holds.js';
import { NO_WORKER } from './new-app.js';
import { newAppServer } from './new-app-server.mjs';

const read = name => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'));
const HELD = read('device-dec-28');
const { kinds: KINDS } = read('device-dec-28-kinds');
const rowsOf = (held, database, store) => (held.databases[database]?.stores[store].rows ?? []).map(([row]) => row);
const WAITING = rowsOf(HELD, 'fv-outbox', 'q').map(({ entry }) => entry);
const TEACHER = { id: WAITING[0].owner, email: 'teacher@example.ca', user_metadata: { display_name: 'Sam Teacher' } };
const COURSE = 'e0000000-0000-4000-8000-000000000001';
const session = () => ({
  access_token: 'a.e30.b',
  refresh_token: 'r',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: TEACHER,
});

let server, tables, context, page;

test.beforeEach(async ({ playwright, browserName }) => {
  const local = Object.values(JSON.parse(HELD.localStorage['fv-idmap-v1'])).flatMap(ofClass =>
    Object.values(ofClass).map(({ localId }) => localId),
  );
  tables = oldTables({
    theirs: { course: COURSE, has: id => id.startsWith('e0000000-') },
    localIds: new Set([...local, 'stu_bea', 'stu_ken', 'a_quiz', 'tag_read', 'sec_maps', 'sub_geo']),
  });
  const own = { things: [] };
  const moved = demoServer({ now: () => Date.now(), classIds: () => [], classOf: () => own, isOwn: () => true });
  server = await newAppServer();
  server.supabase = async (name, sent) => {
    if (name === 'token') return { json: session() };
    if (name === 'user') return { json: TEACHER };
    if (name === 'logout') return { json: {} };
    if (name === 'me') return { json: null };
    if (name === 'my_classes') return { json: await moved.classes() };
    if (name === 'exchange')
      return {
        json: await moved.exchange({
          device: sent.p_device,
          classId: sent.p_class,
          since: sent.p_since,
          changes: sent.p_changes,
        }),
      };
    return tables.answer(name, sent);
  };
  server.files = (path, bytes) => tables.file(path, bytes);
  context = await playwright[browserName].launchPersistentContext('', {
    ...NO_WORKER,
    timezoneId: 'America/Vancouver',
  });
  await context.addInitScript(url => {
    Object.defineProperty(window, '__ENV', { value: { SUPABASE_URL: url, SUPABASE_KEY: 'k' }, writable: false });
  }, server.site);
  page = await context.newPage();
  await page.goto(server.site + '/favicon.svg'); // a page of this address that runs nothing
  await page.evaluate(fillBrowser, HELD);
});
test.afterEach(async () => {
  await context.close();
  server.close();
});

test('NOT FINISHED: prints what the live site sends of it', async () => {
  test.setTimeout(120000);
  await page.evaluate(s => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), session());
  page.on('console', m => /warn|err/.test(m.type()) && console.log('C', m.text().slice(0, 200)));
  await page.goto(server.site + '/dashboard');
  await page.waitForTimeout(45000);
  const left = await page.evaluate(readBrowser);
  console.log(
    JSON.stringify(
      {
        n: tables.arrived.length,
        refused: tables.refused,
        files: [...tables.files].map(([p, b]) => [p, b.length, b[0]]),
        q: rowsOf(left, 'fv-outbox', 'q').map(r => [r.entry.endpoint, r.entry.last_error, r.entry.blocked_on]),
        dead: rowsOf(left, 'fv-outbox', 'dead').length,
        photos: rowsOf(left, 'fv-photo-queue', 'meta').length,
        lists: Object.entries(left.localStorage).filter(([k]) => /upload|pending|unsent|picture|idmap/.test(k)),
      },
      null,
      1,
    ),
  );
});
