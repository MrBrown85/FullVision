import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';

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
   the browser is offline. Tests only. */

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
      if (!navigator.onLine) return unreachable();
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

  await context.setOffline(true);
  await page.locator('[data-action="addModuleInline"]').first().click();
  await expect(unitNames(page)).toHaveValue('Module 1');
  // Its name box opens ready to type over; the teacher leaves it as it is.
  await page.keyboard.press('Tab');
  await expect.poll(() => waiting(page)).toBe(1);

  await page.reload();
  await openAssignments(page);
  await expect(unitNames(page)).toHaveValue('Module 1');
  expect(await waiting(page)).toBe(1);

  await unitNames(page).fill('Unit 1: Cells');
  await unitNames(page).blur();
  await expect.poll(() => page.evaluate(cid => getModules(cid).map(m => m.name), CID)).toEqual(['Unit 1: Cells']);
  // The rename waits behind the create, as its own write.
  await expect.poll(() => waiting(page)).toBe(2);
  expect((await server(page)) || { calls: [] }).toMatchObject({ calls: [] });

  await context.setOffline(false);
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

  await context.setOffline(true);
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

  await context.setOffline(false);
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
