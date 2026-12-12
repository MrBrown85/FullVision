import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { outboxHeld } from './outbox-read.js';

/* The outbox in IndexedDB (docs/plans/outbox-indexeddb-plan.md, slice 2), in a real browser: Chromium, and WebKit
   through e2e/webkit/teacher/outbox-idb.txt.

   - Two real tabs mark at once: both marks are kept and sent.
   - localStorage filled to its limit (the saved class copies did it on live, Dec 8): a mark is still queued and sent.
   - A tab closed right after a mark, and one whose mark's transaction never committed: the next tab sends it.
   - A page closed right after a list save (shared/data-list-saves.js, Add Module): the next tab sends it.
   - A reload mid-send: the mark goes again from the reloaded page, and nothing is left behind.
   - How long a mark is in the tab's memory and its note before IndexedDB has it.

   Signed in (helpers.js mockAuth). The server can be made unreachable with window.__e2eFailWrites (writes answer as a
   504), so a mark waits in the outbox; navigator.onLine stays true (see e2e/offline-unit-rename-after-reload.spec.js
   for why the network switch is the test's own). FV_SLOW=4 slows the CPU four times (Chromium). Tests only. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'c1a55e00-0000-4000-8000-0000000d1db0';
const SIDS = Array.from({ length: 6 }, (_, i) => 'e0000000-0000-4000-8000-' + String(i + 101).padStart(12, '0'));
const QUIZ = 'a5500000-0000-4000-8000-0000000d1db1';

async function seedClass(page) {
  await page.addInitScript(
    ({ cid, sids, quiz, learningMap }) => {
      if (localStorage.getItem('e2e-outbox-idb-seeded')) return;
      localStorage.setItem('e2e-outbox-idb-seeded', '1');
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
      const a = { id: quiz, title: 'Quiz', type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] };
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([a]));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
      localStorage.setItem('gb-modules-' + cid, JSON.stringify([]));
    },
    { cid: CID, sids: SIDS, quiz: QUIZ, learningMap: TEST_LEARNING_MAP },
  );
}

/* A tab on the class, the server unreachable until the test says. */
async function openTab(context, { down = true } = {}) {
  const page = await context.newPage();
  // FV_SLOW=4 runs these with the CPU slowed four times (Chromium), as docs/testing.md asks of timing tests.
  if (process.env.FV_SLOW && context.browser().browserType().name() === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  if (down) await page.addInitScript(() => (window.__e2eFailWrites = true));
  await page.goto('/gradebook?course=' + CID);
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.waitForFunction(cid => getAssessments(cid).length === 1, CID, { timeout: 15_000 });
  await page.evaluate(() => window.v2Queue.ready());
  return page;
}

async function openScores(page) {
  await page.evaluate(p => window.Router.navigate(p), '/gradebook?course=' + CID);
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await expect(page.locator('#gb-data td.gb-scores-cell').first()).toBeVisible();
}

const cell = (page, sid) => page.locator(`.gb-scores-cell[data-aid="${QUIZ}"][data-sid="${sid}"]`);

async function typeMark(page, sid, digit) {
  await cell(page, sid).focus();
  await expect(cell(page, sid)).toHaveClass(/gb-focus/);
  await page.keyboard.press(digit);
  await expect(cell(page, sid).locator('.gb-scores-input')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cell(page, sid).locator('.gb-scores-input')).toHaveCount(0);
  // Enter opens the next cell's box a moment later on a slow machine: close whichever is open.
  await expect
    .poll(async () => {
      if (await page.locator('.gb-scores-input').count()) await page.keyboard.press('Escape');
      return page.locator('.gb-scores-input').count();
    })
    .toBe(0);
}

// The server is back: every page's writes succeed, and the outbox sends now.
async function serverUp(page) {
  await page.evaluate(() => {
    window.__e2eFailWrites = false;
    window.__e2eOnlineAt = Date.now();
  });
  await page.evaluate(() => window.v2Queue.flush());
}

// The marks waiting, from where the outbox keeps them (the class open queues note_course_opened too).
const marksHeld = async page =>
  (await outboxHeld(page)).entries.filter(e => e.endpoint === 'upsert_score').map(e => e.payload.p_value);
const marksQueued = page => page.evaluate(() => window.v2Queue.queued('upsert_score').length);

// The marks the server took from this page since it came back: student -> value.
const marksSent = page =>
  page.evaluate(quiz => {
    const out = {};
    (window.__e2eRpcLog || [])
      .filter(c => c.at >= (window.__e2eOnlineAt || Infinity) && c.name === 'upsert_score')
      .filter(c => c.params && c.params.p_assessment_id === quiz)
      .forEach(c => (out[c.params.p_enrollment_id] = c.params.p_value));
    return out;
  }, QUIZ);

test('two tabs marking at once keep both marks, in IndexedDB, and both reach the server', async ({ context }) => {
  const a = await openTab(context);
  const b = await openTab(context);
  await openScores(a);
  await openScores(b);
  await Promise.all([typeMark(a, SIDS[0], '6'), typeMark(b, SIDS[1], '7')]);

  await expect.poll(async () => (await marksHeld(a)).sort()).toEqual([6, 7]);
  const held = await outboxHeld(a);
  expect(held.old).toBe(null); // nothing in the old localStorage outbox
  expect(await marksQueued(a)).toBe(2); // the other tab's mark reached this copy
  expect(await marksQueued(b)).toBe(2);

  await serverUp(a);
  await serverUp(b);
  await expect
    .poll(async () => ({ ...(await marksSent(a)), ...(await marksSent(b)) }))
    .toEqual({
      [SIDS[0]]: 6,
      [SIDS[1]]: 7,
    });
  await expect.poll(() => marksHeld(a)).toEqual([]);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test('with localStorage full, a mark is still queued, and sent', async ({ context }) => {
  const page = await openTab(context);
  await openScores(page);
  // Fill localStorage to its limit, as the saved class copies did.
  const filled = await page.evaluate(() => {
    let n = 0;
    for (const size of [1 << 20, 1 << 16, 1 << 12, 1 << 8, 16, 1]) {
      const chunk = 'x'.repeat(size);
      for (;;) {
        try {
          localStorage.setItem('e2e-fill-' + n++, chunk);
        } catch (e) {
          break;
        }
      }
    }
    try {
      localStorage.setItem('e2e-fill-check', 'x');
      return false;
    } catch (e) {
      return true;
    }
  });
  expect(filled).toBe(true);

  await typeMark(page, SIDS[2], '8');
  await expect.poll(() => marksHeld(page)).toEqual([8]);
  expect(await marksQueued(page)).toBe(1);

  await serverUp(page);
  await expect.poll(() => marksSent(page)).toEqual({ [SIDS[2]]: 8 });
  await expect.poll(async () => (await outboxHeld(page)).entries).toEqual([]); // the class open's write went too
});

test('a tab closed right after a mark: the next tab sends it', async ({ context }) => {
  const first = await openTab(context);
  await openScores(first);
  await typeMark(first, SIDS[3], '5');
  await first.close(); // at once: its transaction may not have committed

  const next = await openTab(context);
  expect(await marksQueued(next)).toBe(1);
  await serverUp(next);
  await expect.poll(() => marksSent(next)).toEqual({ [SIDS[3]]: 5 });
  await expect.poll(() => marksHeld(next)).toEqual([]);
  expect((await outboxHeld(next)).notes).toEqual([]);
});

test('a mark whose transaction never committed before its tab closed: its note brings it back', async ({ context }) => {
  const first = await openTab(context);
  await openScores(first);
  // The next write's transaction fails before it commits, as a tab closed in that moment would leave it.
  await first.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    const put = IDBObjectStore.prototype.put;
    const stop = function () {
      if (this.name === 'q') throw new DOMException('the tab closed', 'AbortError');
    };
    IDBObjectStore.prototype.add = function () {
      stop.call(this);
      return add.apply(this, arguments);
    };
    IDBObjectStore.prototype.put = function () {
      stop.call(this);
      return put.apply(this, arguments);
    };
  });
  await typeMark(first, SIDS[4], '9');
  await expect.poll(async () => (await outboxHeld(first)).notes.length).toBe(1);
  expect(await marksHeld(first)).toEqual([]); // never stored: only the note has it
  await first.close();

  const next = await openTab(context);
  expect(await marksQueued(next)).toBe(1);
  expect((await outboxHeld(next)).notes).toEqual([]); // put back, and removed
  await serverUp(next);
  await expect.poll(() => marksSent(next)).toEqual({ [SIDS[4]]: 9 });
  await expect.poll(() => marksHeld(next)).toEqual([]);
});

test('a page closed right after a list save (Add Module): the next tab sends it', async ({ context }) => {
  const first = await openTab(context);
  await first.evaluate(cid => window.Router.navigate('/assignments?course=' + cid), CID);
  await expect(first.locator('[data-action="addModuleInline"]').first()).toBeVisible();
  await first.locator('[data-action="addModuleInline"]').first().click();
  await first.close(); // at once, as the save has just been handed to the outbox

  const next = await openTab(context);
  expect(await next.evaluate(() => window.v2Queue.queued('upsert_module').length)).toBe(1);
  await serverUp(next);
  await expect
    .poll(() =>
      next.evaluate(
        () => (window.__e2eRpcLog || []).filter(c => c.at >= window.__e2eOnlineAt && c.name === 'upsert_module').length,
      ),
    )
    .toBe(1);
});

test('a reload mid-send: the mark goes again from the reloaded page, and nothing is left', async ({ context }) => {
  const page = await openTab(context, { down: false });
  await openScores(page);
  await page.evaluate(() => (window.__e2eWriteDelayMs = 60_000)); // the server takes the mark and never answers
  await typeMark(page, SIDS[5], '4');
  await expect
    .poll(() =>
      page.evaluate(() => (window.__e2eRpcLog || []).filter(c => c.name === 'upsert_score').map(c => c.params.p_value)),
    )
    .toEqual([4]);
  const out = (await outboxHeld(page)).entries.filter(e => e.endpoint === 'upsert_score');
  expect(out.map(e => [e.payload.p_value, !!e.sent_at])).toEqual([[4, true]]); // marked as out, in the store

  await page.reload();
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.evaluate(() => window.v2Queue.ready());
  await page.evaluate(() => (window.__e2eOnlineAt = 1)); // every call since the reload
  await page.evaluate(() => window.v2Queue.flush());
  await expect.poll(() => marksSent(page)).toEqual({ [SIDS[5]]: 4 });
  await expect.poll(async () => (await outboxHeld(page)).entries).toEqual([]);
  expect(page.errors).toEqual([]);
});

test('a mark is in IndexedDB a few milliseconds after it is made; until then in the tab and its note', async ({
  context,
}) => {
  const page = await openTab(context);
  const gaps = await page.evaluate(async () => {
    const out = [];
    const heard = new BroadcastChannel('fv-outbox-v2'); // the store tells every tab each commit
    for (let i = 0; i < 20; i++) {
      const id = 'gap-' + i;
      const committed = new Promise(resolve => {
        heard.onmessage = e => {
          const w = e.data && e.data.type === 'store' && e.data.writes;
          if (w && w.some(x => x.entry && x.entry.id === id)) resolve(performance.now());
        };
      });
      const t0 = performance.now();
      window.v2Queue.enqueue(
        'upsert_score',
        { p_enrollment_id: 'gap', p_assessment_id: 'gap', p_value: i },
        {
          id,
          noFlush: true,
        },
      );
      const noted = localStorage.getItem('fv-oq-j:' + id) !== null;
      out.push({ ms: (await committed) - t0, noted });
    }
    heard.close();
    return out;
  });
  const ms = gaps.map(g => g.ms).sort((x, y) => x - y);
  console.log('[outbox gap] enqueue to IndexedDB commit, ms: median %s, max %s', ms[10].toFixed(1), ms[19].toFixed(1));
  expect(gaps.every(g => g.noted)).toBe(true); // the note covers the gap
  expect(ms[19]).toBeLessThan(1000);
});

/* A page whose IndexedDB answers late (the review of slice 2, finding 4). Until the outbox has loaded, nothing may read
   it as empty: the class is not loaded (initData waits, so the server's copy is not taken over a class with saves
   waiting), a create's record is not forgotten (_prunePendingCreates waits), and the old Undo-held deletes are still
   dropped (dropHeldStudentDeletes waits). The test holds the database's open
   until the page has asked for its class list and had time to load its class, then lets it go. */
async function openTabSlowOutbox(context) {
  const page = await context.newPage();
  if (process.env.FV_SLOW && context.browser().browserType().name() === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    let held = [];
    window.__e2eOutboxOpen = () => {
      const run = held;
      held = null;
      run.forEach(go => go());
    };
    IDBFactory.prototype.open = function (name) {
      if (name !== 'fv-outbox' || !held) return open.apply(this, arguments);
      const args = arguments;
      const req = {}; // stands in for the request until the test lets the open go
      held.push(() => {
        const real = open.apply(this, args);
        ['onupgradeneeded', 'onsuccess', 'onerror'].forEach(k => {
          real[k] = e => {
            req.result = real.result;
            req.error = real.error;
            if (req[k]) req[k](e);
          };
        });
      });
      return req;
    };
  });
  await mockAuth(page);
  await seedClass(page);
  await page.addInitScript(() => (window.__e2eFailWrites = true));
  await page.goto('/gradebook?course=' + CID);
  return page;
}

const idmap = page => page.evaluate(() => JSON.parse(localStorage.getItem('fv-idmap-v1') || '{}'));
const asked = (page, re) =>
  page.evaluate(src => (window.__e2eRpcLog || []).filter(c => new RegExp(src).test(c.name)).length, re);

test('a page whose outbox loads late: its class waits for it, and a waiting create keeps its record', async ({
  context,
}) => {
  const first = await openTab(context);
  await openScores(first);
  await typeMark(first, SIDS[0], '6');
  await first.evaluate(cid => window.Router.navigate('/assignments?course=' + cid), CID);
  await first.locator('[data-action="addModuleInline"]').first().click();
  // A student delete an old client held for its Undo toast: start-up drops it (dropHeldStudentDeletes), once loaded.
  await first.evaluate(sid => {
    const opts = { blockedOn: ['undo-window'], noFlush: true };
    window.v2Queue.enqueue('delete_student', { p_enrollment_id: sid }, opts);
  }, SIDS[5]);
  await expect
    .poll(async () => (await outboxHeld(first)).entries.map(e => e.endpoint).filter(n => n !== 'note_course_opened'))
    .toEqual(['upsert_score', 'upsert_module', 'delete_student']);
  const records = (await idmap(first))[CID];
  expect(Object.values(records).some(r => r.kind === 'module' && r.queued)).toBe(true);
  await first.close();

  const next = await openTabSlowOutbox(context);
  await expect.poll(() => asked(next, '^(bootstrap_teacher|list_teacher_courses)$')).toBeGreaterThan(0);
  // Long enough for a page that did not wait to draw its class, with a sync dot that says all is saved.
  await next.waitForTimeout(1000);
  expect(await next.locator('#dock-mount nav').count()).toBe(0);
  expect(await asked(next, '^get_class_bundle$')).toBe(0);
  await next.evaluate(() => window.__e2eOutboxOpen());
  await next.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await next.evaluate(() => window.v2Queue.ready());
  await expect.poll(() => next.evaluate(() => window.v2Queue.queued('upsert_module').length)).toBe(1);
  expect((await idmap(next))[CID]).toEqual(records); // not forgotten
  await expect.poll(() => next.evaluate(() => window.v2Queue.queued('delete_student').length)).toBe(0);
  // Saves wait: the device's copy stays, with the mark, and the server's copy is not asked for over it.
  expect(await next.evaluate(() => window.v2Queue.stats().queued)).toBeGreaterThanOrEqual(2);
  expect(await asked(next, '^get_class_bundle$')).toBe(0);
  await openScores(next);
  await expect(cell(next, SIDS[0])).toContainText('6');
  expect(next.errors).toEqual([]);
});
