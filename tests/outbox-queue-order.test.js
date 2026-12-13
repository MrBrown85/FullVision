/**
 * The outbox (shared/offline-queue.js) through its copy and store (shared/outbox-mirror.js, shared/outbox-store.js):
 *
 * 1. Every save stores exactly the list the queue asked for, in its order, byte for byte, as the queue's direct write
 *    did before the store. Seeded runs of two tabs queueing, holding, dropping, removing, sending, rejecting, queueing
 *    again under the same id and reloading, checked after every save.
 * 2. An entry is sent only once the store has its sent mark: a claim the store refuses sends nothing, a second entry
 *    with the same id included.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUEUE_SOURCE = appSource(resolve(root, 'shared/offline-queue.js'));
const KEYS = { q: 'fv-sync-queue-v1', dead: 'fv-sync-dead-letter-v1' };

function setOnline(v) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
}
const turn = () => new Promise(r => setTimeout(r, 0));

function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the outbox through its store', () => {
  let tabs, realMirror, realStore, realGetSupabase;

  /* A copy of the queue with its own memory and the same localStorage, as a tab. `wrap` changes its copy or store. */
  function openTab(wrap) {
    window.v2Queue = undefined;
    if (wrap && wrap.mirror) window.OutboxMirror.open = wrap.mirror;
    if (wrap && wrap.store) window.OutboxStore.open = wrap.store;
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.js' });
    window.OutboxMirror.open = realMirror;
    window.OutboxStore.open = realStore;
    tabs.push(window.v2Queue);
    return window.v2Queue;
  }

  beforeEach(() => {
    localStorage.clear();
    tabs = [];
    realMirror = window.OutboxMirror.open;
    realStore = window.OutboxStore.open;
    realGetSupabase = globalThis.getSupabase;
    // Signed in, so entries carry an owner and a reload sends the failed ones once more.
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: 'teacher-1' } }));
    setOnline(false);
  });

  afterEach(() => {
    tabs.forEach(t => t.release());
    window.OutboxMirror.open = realMirror;
    window.OutboxStore.open = realStore;
    globalThis.getSupabase = realGetSupabase;
    setOnline(false);
    localStorage.clear();
  });

  it('stores exactly the list asked for after every save: seeded runs with ids used again', async () => {
    const problems = [];
    for (let seed = 1; seed <= 40; seed++) {
      localStorage.removeItem(KEYS.q);
      localStorage.removeItem(KEYS.dead);
      tabs.forEach(t => t.release());
      tabs = [];
      const rand = prng(seed);
      const pick = list => list[Math.floor(rand() * list.length)];
      let step = 0;
      // What the queue's direct write stored before the store: the list it asked for, as given.
      const watch = (store, onLost) => {
        const copy = realMirror(store, onLost);
        return {
          ...copy,
          save(list, after, flushedAt, done) {
            const want = JSON.stringify(list === 'q' ? { entries: after, last_flush_at: flushedAt } : after);
            const answer = copy.save(list, after, flushedAt, done);
            const got = localStorage.getItem(KEYS[list]);
            if (!answer.error && got !== want) problems.push({ seed, step, list, want, got });
            return answer;
          },
        };
      };
      const open = () => openTab({ mirror: watch });
      const live = [open(), open()];
      globalThis.getSupabase = () => ({
        rpc: () =>
          Promise.resolve(
            rand() < 0.5 ? { data: 'ok', error: null } : { data: null, error: { message: 'no', code: '22023' } },
          ),
      });
      for (step = 0; step < 60; step++) {
        const tab = pick(live);
        const id = pick(['x', 'y', 'z', null]);
        const op = rand();
        if (op < 0.4) {
          // A rubric save under a fixed id (its pending create's), or a cell score that coalesces.
          if (id && rand() < 0.7) tab.push('upsert_rubric', { p_id: 'rub-' + id, p_name: String(step) }, { id });
          else tab.push('upsert_score', { p_enrollment_id: pick(['s1', 's2']), p_assessment_id: 'a1', p_value: step });
        } else if (op < 0.5) tab.hold();
        else if (op < 0.58) tab.unhold();
        else if (op < 0.64) tab.dropHeld();
        else if (op < 0.7 && id) tab.remove(id);
        else if (op < 0.74 && id) tab.dismissDeadLetter(id);
        else if (op < 0.9) {
          setOnline(true);
          await tab.flush();
          setOnline(false);
        } else {
          // A reload of this tab: the failed writes go once more.
          tab.release();
          live[live.indexOf(tab)] = open();
        }
        await turn();
      }
    }
    expect(problems.slice(0, 3)).toEqual([]);
  });

  it('sends nothing whose sent mark the store refused, a second entry with the same id included', async () => {
    let refuse = true;
    const calls = [];
    const refusing = () => {
      const store = realStore();
      return {
        ...store,
        apply(writes, cb) {
          const claims = writes.filter(w => w.op === 'put' && w.entry.sent_at && !(w.expect && w.expect.sent_at));
          if (!refuse || !claims.length) return store.apply(writes, cb);
          cb({ lost: claims.map(w => ({ name: w.name, id: w.entry.id, stored: w.expect })), error: null });
        },
      };
    };
    // Two entries with one id, on two records, so both may go at once: the second is named x, NUL, 1 in writes.
    // The queue no longer stores a second entry under a taken id (the next test), so these are put in storage as
    // a build before that left them.
    const older = openTab();
    older.enqueue('upsert_rubric', { p_id: 'rub-1' }, { id: 'x', noFlush: true });
    older.enqueue('upsert_rubric', { p_id: 'rub-2' }, { id: 'x2', noFlush: true });
    older.release();
    const left = JSON.parse(localStorage.getItem(KEYS.q));
    left.entries[1].id = 'x';
    localStorage.setItem(KEYS.q, JSON.stringify(left));
    const tab = openTab({ store: refusing });
    await turn();
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push(payload.p_id);
        return Promise.resolve({ data: 'ok', error: null });
      },
    });
    setOnline(true);
    await tab.flush();
    for (let i = 0; i < 5; i++) await turn(); // the pump looks again, and is refused again
    expect(calls).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEYS.q)).entries.map(e => !!e.sent_at)).toEqual([false, false]);

    // Once the store takes the mark, the first goes. The two share an id, so they go as one, as they did before the
    // store: the queue keeps an entry's new state by id, and both leave when it lands.
    refuse = false;
    await tab.flush();
    expect(calls).toEqual(['rub-1']);
    expect(JSON.parse(localStorage.getItem(KEYS.q)).entries).toEqual([]);
  });

  // Changed on purpose (Dec 10, 2026): before, a second write under a taken id was stored beside the first, and
  // the two went as one, so the second was never sent and nothing said so. An id is one write's idempotency key.
  it('keeps one entry for an id: the same write asked again joins it, another write is refused', async () => {
    const tab = openTab();
    await turn();
    const calls = [];
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push(payload.p_name);
        return Promise.resolve({ data: 'ok', error: null });
      },
    });
    const first = tab.push('upsert_rubric', { p_id: 'rub-1', p_name: 'Lab Report' }, { id: 'x' });
    const again = tab.push('upsert_rubric', { p_id: 'rub-1', p_name: 'Lab Report' }, { id: 'x' });
    const other = tab.push('upsert_rubric', { p_id: 'rub-1', p_name: 'Lab Report (Revised)' }, { id: 'x' });

    // Refused at once, where the caller can see it; never stored, so never dropped unsent.
    expect(other.refused).toBe('id_taken');
    expect((await other).error.refused).toBe('id_taken');
    expect(JSON.parse(localStorage.getItem(KEYS.q)).entries.map(e => [e.id, e.payload.p_name])).toEqual([
      ['x', 'Lab Report'],
    ]);

    setOnline(true);
    await tab.flush();
    expect(calls).toEqual(['Lab Report']);
    expect((await first).data).toBe('ok');
    expect((await again).data).toBe('ok');
    expect(JSON.parse(localStorage.getItem(KEYS.q)).entries).toEqual([]);
    // Once it has landed the id is free: a failed write queued again keeps its id.
    expect(tab.enqueue('upsert_rubric', { p_id: 'rub-1', p_name: 'Again' }, { id: 'x', noFlush: true }).ok).toBe(true);
  });
});
