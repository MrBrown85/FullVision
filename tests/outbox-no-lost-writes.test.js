/**
 * Two ways the outbox loses a write today (shared/offline-queue.js). Each test is written the way it should pass once
 * the fault is fixed and is marked it.fails, as tests/write-path-audit.test.js does; the fix flips them to it().
 *
 * 1. Two tabs. Every change to the outbox reads the whole queue from localStorage, changes it and writes it back.
 *    Tabs are separate processes, so another tab's write can land between one tab's read and its write, and is then
 *    overwritten. Here the sending tab takes a landed write out while a second tab queues a mark.
 * 2. Storage full. A write the browser has no room to store is refused: not queued, and not sent either, though the
 *    page is online (DECISIONS, "A refused score is not resent; refusals are counted first", 2026-11-13).
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appSource(resolve(root, 'shared/offline-queue.js'));
const QUEUE_KEY = 'fv-sync-queue-v1';
const CELL = n => ({ p_enrollment_id: 'e' + n, p_assessment_id: 'a1', p_value: n });

function setOnline(v) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
}
const stored = () =>
  (JSON.parse(localStorage.getItem(QUEUE_KEY) || '{"entries":[]}').entries || []).map(e => e.payload);

describe('the outbox loses no write', () => {
  var tabs, calls, realGet, realSet, realGetSupabase;

  /* A copy of the module with its own memory and the same localStorage: the first is the sending tab. */
  function openTab() {
    window.v2Queue = undefined;
    setOnline(false);
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.js' });
    tabs.push(window.v2Queue);
    return window.v2Queue;
  }

  beforeEach(() => {
    if (window.v2Queue && window.v2Queue.release) window.v2Queue.release();
    localStorage.clear();
    tabs = [];
    calls = [];
    realGet = localStorage.getItem;
    realSet = localStorage.setItem;
    realGetSupabase = globalThis.getSupabase;
  });

  afterEach(() => {
    localStorage.getItem = realGet;
    localStorage.setItem = realSet;
    globalThis.getSupabase = realGetSupabase;
    tabs.forEach(t => t.release());
    setOnline(false);
  });

  it.fails('a mark queued in a second tab while the first takes a landed write out stays queued', async () => {
    const first = openTab();
    await Promise.resolve();
    const second = openTab();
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
        calls.push(payload);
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
    const tab = openTab();
    await Promise.resolve();
    localStorage.setItem = function (k, v) {
      if (k === QUEUE_KEY) {
        const e = new Error('quota');
        e.name = 'QuotaExceededError';
        throw e;
      }
      return realSet.call(this, k, v);
    };
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push(payload);
        return Promise.resolve({ data: 'ok', error: null });
      },
    });
    setOnline(true);
    const res = await tab.push('upsert_score', CELL(3));

    expect(res.error).toBeNull();
    expect(calls).toEqual([CELL(3)]);
  });
});
