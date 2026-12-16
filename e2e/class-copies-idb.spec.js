import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';

/* The saved class copies in IndexedDB (docs/plans/class-copies-indexeddb-plan.md, slice B), in a real browser: Chromium,
   and WebKit through e2e/webkit/teacher/class-copies-idb.txt (Safari's red dot was the reason for all of it).

   - A device whose localStorage is full of other classes' copies: the class opens from IndexedDB after a reload, the
     server is asked only whether it changed (not modified) and the sync dot stays green.
   - A class with no usable copy whose load fails, offline: one plain sentence, no class drawn, and the class opens once
     the server answers.

   Signed in (helpers.js mockAuth), with the classCopiesIdb build switch on. The server's copy of the class is the
   localStorage seed the fake server reads; the new build never reads those keys. Tests only. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'c1a55e00-0000-4000-8000-0000000c0b1e';
const SIDS = Array.from({ length: 4 }, (_, i) => 'e0000000-0000-4000-8000-' + String(i + 201).padStart(12, '0'));

async function seedClass(page) {
  await page.addInitScript(
    ({ cid, sids, learningMap }) => {
      localStorage.setItem('fv-build-classCopiesIdb', '1');
      if (localStorage.getItem('e2e-class-copies-seeded')) return;
      localStorage.setItem('e2e-class-copies-seeded', '1');
      const students = sids.map((id, i) => {
        const last = 'Student' + String(i + 1).padStart(2, '0');
        return {
          id,
          personId: id.replace(/^e/, 'f'),
          firstName: 'Pat',
          lastName: last,
          preferred: '',
          pronouns: '',
          studentNumber: '',
          email: '',
          dateOfBirth: '',
          designations: [],
          attendance: [],
          sortName: last + ' Pat',
        };
      });
      const course = { id: cid, name: 'Grade 9 Science', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify(students));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([]));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
      localStorage.setItem('gb-modules-' + cid, JSON.stringify([]));
    },
    { cid: CID, sids: SIDS, learningMap: TEST_LEARNING_MAP },
  );
}

/* Other classes' copies have used up localStorage's 5 MB: what is left holds a few hundred characters. */
async function fillLocalStorage(page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('e2e-class-copies-filled')) return;
    let n = 0;
    for (let size = 200000; size >= 4000; size = Math.floor(size / 2)) {
      for (;;) {
        try {
          localStorage.setItem('gb-e2e-filler-' + n++, 'x'.repeat(size));
        } catch (e) {
          break;
        }
      }
    }
    // Room for the small values kept only here (a few hundred characters each), none for a class's copies.
    for (let k = 1; k <= 3; k++) localStorage.removeItem('gb-e2e-filler-' + (n - k - 1));
    localStorage.setItem('e2e-class-copies-filled', '1');
  });
}

async function openClass(page) {
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.goto('/gradebook?course=' + CID);
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
}

// What the cache holds for the class: its stamp and how many parts.
const held = page =>
  page.evaluate(
    cid =>
      new Promise(resolve => {
        const req = indexedDB.open('fv-class-copies', 1);
        req.onerror = () => resolve(null);
        req.onupgradeneeded = () => req.transaction.abort();
        req.onsuccess = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('stamp')) return resolve(null);
          const t = d.transaction(['part', 'stamp'], 'readonly');
          const stamp = t.objectStore('stamp').get(cid);
          const keys = t.objectStore('part').getAllKeys();
          t.oncomplete = () => {
            d.close();
            resolve({ stamp: stamp.result || null, parts: keys.result.filter(k => k[0] === cid).length });
          };
        };
      }),
    CID,
  );

const bundleCalls = page =>
  page.evaluate(() =>
    window.__e2eRpcLog.filter(r => r.name === 'get_class_bundle').map(r => (r.params || {}).p_if_version ?? null),
  );

test('a class past what localStorage holds opens after a reload from IndexedDB, with the dot green', async ({
  page,
}) => {
  await mockAuth(page);
  await seedClass(page);
  await fillLocalStorage(page);
  await openClass(page);
  await page.waitForFunction(cid => getStudents(cid).length === 4, CID, { timeout: 15_000 });
  await expect.poll(() => held(page).then(h => h && h.parts)).toBe(14);
  expect((await held(page)).stamp).toMatchObject({ version: 1 });
  expect(await bundleCalls(page)).toEqual([null]); // downloaded once
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);

  await page.reload();
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.waitForFunction(cid => getStudents(cid).length === 4, CID, { timeout: 15_000 });
  // The copy opened, and the server was asked only whether it changed: no second download.
  await expect.poll(() => bundleCalls(page)).toEqual([1]);
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);
  await expect(page.locator('body')).not.toHaveClass(/fv-class-unavailable/);
});

test('with no usable copy and no connection a class shows one sentence, draws nothing, and opens when the server answers', async ({
  page,
}) => {
  await mockAuth(page);
  await seedClass(page);
  await page.addInitScript(() => {
    window.__e2eFailReads = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !window.__e2eFailReads });
  });
  await openClass(page);
  const message = 'This class needs a connection to open the first time after the update.';
  await expect(page.locator('body')).toHaveClass(/fv-class-unavailable/);
  await expect(page.locator('body')).toHaveAttribute('data-class-state', message);
  expect(await page.evaluate(() => getStudents(window.getActiveCourse()).length)).toBe(0);
  await expect(page.locator('#main')).toHaveJSProperty('inert', true);
  await expect(page.locator('.gb-scores-cell')).toHaveCount(0);

  await page.evaluate(() => {
    window.__e2eFailReads = false;
    window.dispatchEvent(new Event('online')); // the device is back: the outbox sends, then the class loads
    window.retryActiveCourseLoad();
  });
  await page.waitForFunction(cid => getStudents(cid).length === 4, CID, { timeout: 15_000 });
  await expect(page.locator('body')).not.toHaveClass(/fv-class-unavailable/);
  await expect(page.locator('#main')).toHaveJSProperty('inert', false);
});
