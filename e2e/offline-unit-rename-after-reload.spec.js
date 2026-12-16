import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { needsServiceWorker } from '../scripts/e2e-build.mjs';

needsServiceWorker(test);

/* A unit added offline, then renamed after a reload, still offline.

   What a teacher lost (Dec 10, 2026): offline, Add Module on Assignments;
   reload; type the unit's name; reconnect. The server got one unit with the
   first name, the outbox emptied, the sync dot showed nothing waiting and
   nothing failed, and the name was gone at the next load. The rename had been
   queued under the create's own entry id, and the outbox sent the first of
   the two and dropped both (tests/queued-create-then-edit.test.js has the
   unit tests, one per kind of record).

   Signed in with helpers.js mockAuth, a class with a real id (a class with
   Demo Mode's short id sends no unit writes), and a small server for units
   that outlasts the reload: it answers upsert_module as the database does
   (a key it has seen gets the first answer again, an id that is not a uuid is
   refused), lists its units in the class bundle, and cannot be reached while
   the test has the network down (goOffline, below). Tests only.

   Whether the server can be reached is the test's own switch, not
   navigator.onLine. Chromium's offline emulation is an override the page can
   lose for a moment: on a reload the page going away gets an "online" event,
   and with a second DevTools session attached the reloaded page reads
   navigator.onLine as true for good. The outbox sends on that event when
   navigator.onLine reads true. A server that trusted navigator.onLine then
   took the create while the test was "offline", and the count below read 0
   (GitHub, Dec 11, 2026, both tries, twice). A real server could not have
   been reached, so this one cannot be either. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'c1a55e00-0000-4000-8000-0000000d0a11';

async function seedClass(page) {
  await page.addInitScript(
    ({ cid, learningMap }) => {
      if (localStorage.getItem('e2e-offline-unit-seeded')) return;
      localStorage.setItem('e2e-offline-unit-seeded', '1');
      const courses = {};
      courses[cid] = { id: cid, name: 'Grade 9 Science', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify([]));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([]));
      localStorage.setItem('gb-modules-' + cid, JSON.stringify([]));
    },
    { cid: CID, learningMap: TEST_LEARNING_MAP },
  );
}

// The server's units, kept where a reload leaves them. Added after mockAuth,
// so window._supabase is the fake client it made.
async function unitServer(page) {
  await page.addInitScript(cid => {
    const KEY = 'e2e-offline-unit-server';
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const read = () => JSON.parse(localStorage.getItem(KEY) || '{"units":[],"answers":{},"calls":[],"refused":[]}');
    const write = db => localStorage.setItem(KEY, JSON.stringify(db));
    const ask = window._supabase.rpc;
    const unreachable = () => Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    const down = () => localStorage.getItem('e2e-offline-unit-down') === '1' || !navigator.onLine;

    function upsertUnit(p) {
      const db = read();
      db.calls.push({ id: p.p_id, name: p.p_name, key: p.p_idempotency_key });
      let res;
      if (p.p_idempotency_key && db.answers[p.p_idempotency_key]) {
        res = { data: db.answers[p.p_idempotency_key], error: null };
      } else if (p.p_id && !UUID.test(p.p_id)) {
        res = { data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid: "' + p.p_id + '"' } };
        db.refused.push(p.p_id);
      } else {
        const id = p.p_id || 'd0000000-0000-4000-8000-' + String(db.units.length + 1).padStart(12, '0');
        const unit = { id, name: p.p_name, color: p.p_color || null, display_order: p.p_display_order || 0 };
        const at = db.units.findIndex(u => u.id === id);
        if (at < 0) db.units.push(unit);
        else db.units[at] = unit;
        if (p.p_idempotency_key) db.answers[p.p_idempotency_key] = id;
        res = { data: id, error: null };
      }
      write(db);
      return Promise.resolve(res);
    }

    window._supabase.rpc = function (name, params) {
      if (down()) return unreachable();
      if (name === 'upsert_module') return upsertUnit(params || {});
      return Promise.resolve(ask(name, params)).then(res => {
        if (name === 'get_class_bundle' && res && res.data && res.data.gradebook) {
          res.data.gradebook.modules = read().units.map(u => Object.assign({ course_id: cid }, u));
        }
        return res;
      });
    };
  }, CID);
}

const server = page => page.evaluate(() => JSON.parse(localStorage.getItem('e2e-offline-unit-server') || 'null'));
// What the server has been sent so far.
const sent = async page => ((await server(page)) || { calls: [] }).calls;

// The network goes: the server's switch first, then the browser, and the page has heard.
async function goOffline(page, context) {
  // The class's once-a-day opened note (note_course_opened) goes out after its load is checked. Sent first, so the
  // outbox's count below is the unit's saves alone: queued just before the switch it waited offline too, and the
  // count read 3 (Dec 12, about one run in three on a busy Mac).
  await expect
    .poll(() => page.evaluate(() => !!localStorage.getItem('gb-class-opened') && window.v2Queue.stats().queued === 0), {
      timeout: 10_000,
    })
    .toBe(true);
  await page.evaluate(() => localStorage.setItem('e2e-offline-unit-down', '1'));
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
}
async function goOnline(page, context) {
  await page.evaluate(() => localStorage.removeItem('e2e-offline-unit-down'));
  await context.setOffline(false);
}
const waiting = page => page.evaluate(() => window.v2Queue.stats().queued);
const unitNames = page => page.locator('.mod-folder .mod-folder-name-input');

async function openAssignments(page) {
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.evaluate(cid => window.Router.navigate('/assignments?course=' + cid), CID);
  await expect(page.locator('[data-action="addModuleInline"]').first()).toBeVisible();
}

test('a unit added offline and renamed after a reload reaches the server with its new name, once', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000); // the wait for cloud sync to come back, below
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await unitServer(page);

  await page.goto('/dashboard');
  await openAssignments(page);
  // The service worker holds the app before the network goes: the reload below is a real offline start.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });

  await goOffline(page, context);
  await page.locator('[data-action="addModuleInline"]').first().click();
  await expect(unitNames(page)).toHaveValue('Module 1');
  // Its name box opens ready to type over; the teacher leaves it as it is.
  await page.keyboard.press('Tab');
  await expect.poll(() => waiting(page)).toBe(1);

  await page.reload();
  await openAssignments(page);
  await expect(unitNames(page)).toHaveValue('Module 1');
  // The create still waits, and the server was sent nothing. A create that is gone reads { waiting: 0, sent: [] }.
  expect({ waiting: await waiting(page), sent: await sent(page) }).toEqual({ waiting: 1, sent: [] });

  await unitNames(page).fill('Unit 1: Cells');
  await unitNames(page).blur();
  await expect.poll(() => page.evaluate(cid => getModules(cid).map(m => m.name), CID)).toEqual(['Unit 1: Cells']);
  // The rename waits behind the create, as its own write.
  await expect.poll(() => waiting(page)).toBe(2);
  expect(await sent(page)).toEqual([]);

  await goOnline(page, context);
  // The page started offline, so cloud sync is paused; the page asks the server again every 30 seconds.
  await expect.poll(() => waiting(page), { timeout: 60_000 }).toBe(0);

  const after = await server(page);
  expect(after.units.map(u => u.name)).toEqual(['Unit 1: Cells']);
  expect(after.refused).toEqual([]);
  // One create, then the rename by the id the create was given: no key sent twice.
  expect(after.calls.map(c => [c.id, c.name])).toEqual([
    [null, 'Module 1'],
    [after.units[0].id, 'Unit 1: Cells'],
  ]);
  expect(new Set(after.calls.map(c => c.key)).size).toBe(2);
  expect(await page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
  expect(await page.evaluate(cid => getModules(cid).map(m => m.id), CID)).toEqual([after.units[0].id]);

  // The next load reads the server's units: the new name is still there.
  await page.reload();
  await openAssignments(page);
  await expect(unitNames(page)).toHaveValue('Unit 1: Cells');
  expect(errors).toEqual([]);
});

// The second loss: no reload between the two saves. The name typed after Add
// Module used to wait in memory for the create to land, so closing the tab
// offline lost it and the server kept "Module 1".
test('a unit added offline and named before the tab closes reaches the server with its name', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000); // the wait for cloud sync to come back, below
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await unitServer(page);

  await page.goto('/dashboard');
  await openAssignments(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });

  await goOffline(page, context);
  await page.locator('[data-action="addModuleInline"]').first().click();
  await expect(unitNames(page)).toHaveValue('Module 1');
  await unitNames(page).fill('Unit 1: Cells');
  await unitNames(page).blur();
  await expect.poll(() => page.evaluate(cid => getModules(cid).map(m => m.name), CID)).toEqual(['Unit 1: Cells']);
  // Both saves are in the outbox, as storage holds it, while the first still waits.
  expect(await waiting(page)).toBe(2);

  // The tab closes and opens again, still offline.
  await page.reload();
  await openAssignments(page);
  await expect(unitNames(page)).toHaveValue('Unit 1: Cells');
  expect(await waiting(page)).toBe(2);

  await goOnline(page, context);
  await expect.poll(() => waiting(page), { timeout: 60_000 }).toBe(0);

  const after = await server(page);
  expect(after.units.map(u => u.name)).toEqual(['Unit 1: Cells']);
  expect(after.refused).toEqual([]);
  expect(after.calls.map(c => [c.id, c.name])).toEqual([
    [null, 'Module 1'],
    [after.units[0].id, 'Unit 1: Cells'],
  ]);
  expect(await page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
  expect(errors).toEqual([]);
});
