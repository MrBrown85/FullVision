/**
 * Two ways the outbox lost a write (shared/offline-queue.ts), each written the way it should pass. On IndexedDB, the
 * store since slice 2 of docs/plans/outbox-indexeddb-plan.md (here on tests/helpers/fake-indexeddb.js), both pass.
 * The same two still fail on the localStorage store, which a device keeps with the outboxIdb switch off or without
 * IndexedDB, and are marked it.fails there, as tests/write-path-audit.test.js does.
 *
 * 1. Two tabs. On localStorage every change to the outbox reads the whole queue, changes it and writes it back. Tabs
 *    are separate processes, so another tab's write can land between one tab's read and its write, and is then
 *    overwritten. Here the sending tab takes a landed write out while a second tab queues a mark. On IndexedDB each
 *    change is its own compare-and-set in a transaction: the sending tab's copy has not heard of the mark yet when it
 *    takes the landed write out, and the mark stays.
 * 2. Storage full. A write the browser has no room to store was refused: not queued, and not sent either, though the
 *    page is online (DECISIONS, "A refused score is not resent; refusals are counted first", 2026-11-13). On IndexedDB
 *    the outbox no longer shares localStorage's 5 MB with the saved class copies: with localStorage full, the mark is
 *    still stored and sent.
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

/* What the outbox meant to send. Mark saves also carry their age (shared/change-age.ts, tests/outbox-made-ago.test.js),
   which depends on the test's timing. */
const noAge = payload => {
  if (!payload || typeof payload !== 'object' || !('p_made_ms_ago' in payload)) return payload;
  const rest = Object.assign({}, payload);
  delete rest.p_made_ms_ago;
  return rest;
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appScript(resolve(root, 'shared/offline-queue.ts'));
const QUEUE_KEY = 'fv-sync-queue-v1';
const CELL = n => ({ p_enrollment_id: 'e' + n, p_assessment_id: 'a1', p_value: n });

function setOnline(v) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
}

function quota() {
  const e = new Error('quota');
  e.name = 'QuotaExceededError';
  return e;
}

describe('the outbox loses no write', () => {
  var tabs, calls, realGet, realSet, realGetSupabase, fake;

  /* A copy of the module with its own memory and the same storage: the first is the sending tab. */
  async function openTab() {
    window.v2Queue = undefined;
    setOnline(false);
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
    tabs.push(window.v2Queue);
    const tab = window.v2Queue;
    await tab.ready();
    return tab;
  }

  /* What the queue holds, from the store the tabs use. */
  const stored = () =>
    fake
      ? fake.dump('fv-outbox', 'q').map(r => r.entry.payload)
      : (JSON.parse(realGet.call(localStorage, QUEUE_KEY) || '{"entries":[]}').entries || []).map(e => e.payload);

  beforeEach(() => {
    if (window.v2Queue && window.v2Queue.release) window.v2Queue.release();
    localStorage.clear();
    tabs = [];
    calls = [];
    fake = null;
    realGet = localStorage.getItem;
    realSet = localStorage.setItem;
    realGetSupabase = globalThis.getSupabase;
  });

  afterEach(async () => {
    localStorage.getItem = realGet;
    localStorage.setItem = realSet;
    globalThis.getSupabase = realGetSupabase;
    tabs.forEach(t => t.release());
    if (fake) await fake.settle();
    delete globalThis.indexedDB;
    setOnline(false);
  });

  describe('on IndexedDB', () => {
    beforeEach(() => {
      fake = createFakeIndexedDB();
      globalThis.indexedDB = fake.indexedDB;
    });

    it('a mark queued in a second tab while the first takes a landed write out stays queued', async () => {
      const first = await openTab();
      const second = await openTab();
      var afterRace = null;
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          // What the queue holds once the first tab's write has committed: its transaction came before this send's.
          if (calls.length > 1) {
            if (afterRace === null) afterRace = stored();
            return Promise.resolve({ data: 'ok', error: null });
          }
          // As the answer arrives, before the first tab has heard of it: the second tab queues a mark, and the first
          // tab takes its landed write out of a copy that does not have the mark yet.
          return {
            then(done) {
              second.enqueue('upsert_score', CELL(2));
              done({ data: 'ok', error: null });
            },
          };
        },
      });
      first.enqueue('upsert_score', CELL(1));
      await fake.settle();
      setOnline(true);
      await first.flush();
      await fake.settle();
      await first.flush();
      await new Promise(r => setTimeout(r, 20));

      // The second tab's mark is still in the queue after the race, and reaches the server.
      expect(afterRace).toEqual([CELL(2)]);
      expect(calls).toEqual([CELL(1), CELL(2)]);
    });

    it('a mark made online with the storage full is still sent', async () => {
      const tab = await openTab();
      // localStorage full: the saved class copies took it.
      localStorage.setItem = function () {
        throw quota();
      };
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          return Promise.resolve({ data: 'ok', error: null });
        },
      });
      setOnline(true);
      const res = await tab.push('upsert_score', CELL(3));

      expect(res.error).toBeNull();
      expect(calls).toEqual([CELL(3)]);
    });
  });

  // With the switch off, or no IndexedDB: the old store, and the old faults.
  describe('on localStorage', () => {
    it.fails('a mark queued in a second tab while the first takes a landed write out stays queued', async () => {
      const first = await openTab();
      const second = await openTab();
      var between = false;
      var afterRace = null;
      // Once: the second tab's write lands after the first tab's read of the queue and before its write.
      localStorage.getItem = function (k) {
        const v = realGet.call(this, k);
        if (between && k === QUEUE_KEY) {
          between = false;
          second.enqueue('upsert_score', CELL(2));
          queueMicrotask(() => (afterRace = stored())); // what the queue holds once the first tab has written
        }
        return v;
      };
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          if (calls.length > 1) return Promise.resolve({ data: 'ok', error: null });
          // Armed as the answer arrives: the next read of the queue is the one that takes this write out.
          return {
            then(done) {
              between = true;
              done({ data: 'ok', error: null });
            },
          };
        },
      });
      first.enqueue('upsert_score', CELL(1));
      setOnline(true);
      await first.flush();
      await new Promise(r => setTimeout(r, 20));

      // The second tab's mark is still in the queue after the race, and reaches the server.
      expect(afterRace).toEqual([CELL(2)]);
      expect(calls).toEqual([CELL(1), CELL(2)]);
    });

    it.fails('a mark made online with the storage full is still sent', async () => {
      const tab = await openTab();
      localStorage.setItem = function (k, v) {
        if (k === QUEUE_KEY) throw quota();
        return realSet.call(this, k, v);
      };
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          return Promise.resolve({ data: 'ok', error: null });
        },
      });
      setOnline(true);
      const res = await tab.push('upsert_score', CELL(3));

      expect(res.error).toBeNull();
      expect(calls).toEqual([CELL(3)]);
    });
  });
});
