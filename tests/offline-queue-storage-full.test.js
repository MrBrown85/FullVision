/**
 * The outbox when storage fills while a write is out (shared/offline-queue.js,
 * _settleInStorage). Before, a write that landed while localStorage was full
 * threw inside _settle: its caller never heard back and every write waiting
 * on it (a new record's server id) stalled until a reload.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const Q = window.v2Queue;
const QUEUE_KEY = 'fv-sync-queue-v1';

function setOnline(v) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
}

/* Settles in time (a first retry waits 1 s), or reports that it did not. */
function within(p, ms = 200) {
  return Promise.race([p, new Promise(r => setTimeout(() => r('stalled'), ms))]);
}

describe('outbox with storage full', () => {
  var calls, full, realSet, realGetSupabase;

  beforeEach(() => {
    localStorage.clear();
    Q.clear();
    calls = [];
    full = false;
    realSet = localStorage.setItem;
    localStorage.setItem = function (k, v) {
      if (full && k === QUEUE_KEY) {
        var e = new Error('quota');
        e.name = 'QuotaExceededError';
        throw e;
      }
      return realSet.call(this, k, v);
    };
    realGetSupabase = globalThis.getSupabase;
    setOnline(true);
  });

  afterEach(() => {
    localStorage.setItem = realSet;
    globalThis.getSupabase = realGetSupabase;
    setOnline(false);
    Q.clear();
  });

  /* Each call answers with the next result; storage fills while the first is out. */
  function server(results) {
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push({ name, payload });
        if (calls.length === 1) full = true;
        return Promise.resolve(results[Math.min(calls.length, results.length) - 1]);
      },
    });
  }

  it('a write that lands resolves, is not sent again, and the next write goes', async () => {
    server([{ data: 'ok', error: null }]);
    expect(await within(Q.push('update_student', { p_id: 'st-1', p_patch: {} }))).toEqual({
      data: 'ok',
      error: null,
    });
    expect(Q.stats().queued).toBe(0);

    full = false;
    await Q.flush();
    expect(calls).toHaveLength(1);
    // Storage that fits again takes the removal for good.
    expect(await within(Q.push('update_student', { p_id: 'st-2', p_patch: {} }))).toEqual({
      data: 'ok',
      error: null,
    });
    expect(JSON.parse(localStorage.getItem(QUEUE_KEY)).entries).toEqual([]);
  });

  it('a network error still retries and resolves', async () => {
    server([
      { data: null, error: { message: 'TypeError: Failed to fetch' } },
      { data: 'saved', error: null },
    ]);
    var res = await within(Q.push('update_student', { p_id: 'st-1', p_patch: {} }), 2000);
    expect(res).toEqual({ data: 'saved', error: null });
    expect(calls).toHaveLength(2);
  });

  it('a rejected write resolves with its error and is not sent again', async () => {
    server([{ data: null, error: { code: '23514', message: 'violates check constraint' } }]);
    var res = await within(Q.push('upsert_tag_score', { p_enrollment_id: 'e', p_assessment_id: 'a', p_value: 9 }));
    expect(res.error.code).toBe('23514');
    expect(Q.stats()).toMatchObject({ queued: 0, deadLettered: 1 });
    full = false;
    await Q.flush();
    expect(calls).toHaveLength(1);
  });
});
