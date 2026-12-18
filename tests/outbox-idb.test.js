/**
 * The outbox on IndexedDB (docs/plans/outbox-indexeddb-plan.md, slice 2), on an IndexedDB kept in memory
 * (tests/helpers/fake-indexeddb.js): transactions one at a time across tabs, each request a task later, all or
 * nothing. Each test loads shared/offline-queue.ts once per tab, as the other outbox tests do.
 *
 * - A claim the store refuses sends nothing; a replacement that loses its place is still stored and sent.
 * - Notes: a mark whose tab closed before its transaction committed is put back by the next tab and sent; a note whose
 *   entry is stored or was sent is not put back.
 * - The old localStorage outbox is taken in only when no tab holds its lock, and never twice.
 * - A full device keeps the mark in the tab and sends it; a page without the store's files still has an outbox; the
 *   switch off moves IndexedDB's entries back to localStorage; a browser whose IndexedDB will not open keeps them there.
 * - From the review of slice 2: an older tab's saves count as waiting, read only; a first read that cannot put a note
 *   back still loads; an IndexedDB that never answers leaves the page on localStorage in time; the switch off takes
 *   the notes too; the old outbox is taken in once.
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
const OLD_Q = 'fv-sync-queue-v1';
const OLD_DEAD = 'fv-sync-dead-letter-v1';
const CELL = (n, v = n) => ({ p_enrollment_id: 'e' + n, p_assessment_id: 'a1', p_value: v });

function setOnline(v) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
}

describe('the outbox on IndexedDB', () => {
  let fake, tabs, conns, calls, realLocks, realGetSupabase, realSet, realRemove;

  /* A copy of the queue with its own memory, on the shared IndexedDB and localStorage: a tab. */
  async function openTab({ ready = true } = {}) {
    const before = new Set(fake.connections('fv-outbox'));
    window.v2Queue = undefined;
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
    const tab = window.v2Queue;
    tabs.push(tab);
    if (ready) await tab.ready();
    conns.set(
      tab,
      fake.connections('fv-outbox').find(c => !before.has(c)),
    );
    return tab;
  }

  /* The page is gone: it sends nothing more, and what it had not committed never commits. Its store hears nothing more
     either (a page left in memory here would still hear other tabs, and write notes as it asked its store again). */
  function closeTab(tab) {
    tab.release();
    const conn = conns.get(tab);
    if (!conn) return;
    fake.closeTab(conn);
    if (conn.onversionchange) conn.onversionchange({});
  }

  const stored = () => fake.dump('fv-outbox', 'q').map(r => r.entry.payload);
  const notes = () => Object.keys(localStorage._store).filter(k => k.startsWith('fv-oq-j:'));

  function answerAll() {
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push(noAge(payload));
        return Promise.resolve({ data: 'ok', error: null });
      },
    });
  }

  beforeEach(() => {
    if (window.v2Queue && window.v2Queue.release) window.v2Queue.release();
    fake = createFakeIndexedDB();
    globalThis.indexedDB = fake.indexedDB;
    localStorage.clear();
    tabs = [];
    conns = new Map();
    calls = [];
    realLocks = navigator.locks;
    realGetSupabase = globalThis.getSupabase;
    realSet = localStorage.setItem;
    realRemove = localStorage.removeItem;
    setOnline(false);
  });

  afterEach(async () => {
    tabs.forEach(closeTab); // gone: a tab of this test must not answer the next test's tabs
    await fake.settle();
    delete globalThis.indexedDB;
    navigator.locks = realLocks;
    globalThis.getSupabase = realGetSupabase;
    localStorage.setItem = realSet;
    localStorage.removeItem = realRemove;
    setOnline(false);
    localStorage.clear();
  });

  it('keeps a mark in IndexedDB, not in localStorage, and sends it from there', async () => {
    const tab = await openTab();
    tab.enqueue('upsert_score', CELL(1));
    expect(tab.stats().queued).toBe(1); // read at once, from the tab's copy
    await fake.settle();
    expect(stored()).toEqual([CELL(1)]);
    expect(localStorage.getItem(OLD_Q)).toBe(null);
    expect(notes()).toEqual([]); // removed once its transaction committed
    answerAll();
    setOnline(true);
    await tab.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1)]);
    expect(stored()).toEqual([]);
  });

  it('two tabs marking at once keep both marks, and the sending tab sends both', async () => {
    const first = await openTab();
    const second = await openTab();
    fake.pause(); // both transactions wait, as two tabs' writes landing together
    first.enqueue('upsert_score', CELL(1));
    second.enqueue('upsert_score', CELL(2));
    fake.resume();
    await fake.settle();
    expect(stored()).toEqual([CELL(1), CELL(2)]);
    expect(first.stats().queued).toBe(2); // the second tab's mark reached the first's copy
    answerAll();
    setOnline(true);
    await first.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1), CELL(2)]);
  });

  it('a lost claim: an entry another tab replaced first is not sent; its replacement is', async () => {
    const owner = await openTab();
    const other = await openTab();
    other.enqueue('upsert_score', CELL(1, 5));
    await fake.settle();
    answerAll();
    fake.pause();
    // The other tab replaces the waiting mark (its transaction first), then the owner claims the one it saw.
    expect(other.enqueue('upsert_score', CELL(1, 6)).replaced).toBeTruthy();
    setOnline(true);
    const flushed = owner.flush();
    fake.resume();
    await flushed;
    await fake.settle();
    await owner.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1, 6)]);
    expect(stored()).toEqual([]);
  });

  // The second review of slice 1: a new entry in a freed place was a put whose compare was with the entry that left.
  it('a lost replacement: a mark whose place the sender claimed first is still stored, and sent after it', async () => {
    const owner = await openTab();
    const other = await openTab();
    other.enqueue('upsert_score', CELL(1, 5));
    await fake.settle();
    let land;
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push(noAge(payload));
        return calls.length > 1 ? Promise.resolve({ data: 'ok', error: null }) : new Promise(r => (land = r));
      },
    });
    fake.pause();
    setOnline(true);
    const flushed = owner.flush(); // the owner's claim is asked first
    await new Promise(r => setTimeout(r, 0));
    setOnline(false);
    // The other tab has not heard of the claim: it replaces the mark in place.
    expect(other.enqueue('upsert_score', CELL(1, 6), { noFlush: true }).replaced).toBeTruthy();
    fake.resume();
    await fake.settle();
    expect(stored().map(p => p.p_value)).toEqual([5, 6]); // the claimed mark stays; the new one went to the end
    setOnline(true);
    land({ data: 'ok', error: null });
    await flushed;
    await owner.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1, 5), CELL(1, 6)]);
    expect(stored()).toEqual([]);
  });

  it('a note put back: a mark whose tab closed before its transaction committed is sent from the next tab', async () => {
    const first = await openTab();
    fake.pause();
    first.enqueue('upsert_score', CELL(1));
    first.enqueue('upsert_score', CELL(2));
    expect(notes()).toHaveLength(2); // at once, in localStorage
    closeTab(first); // before either committed
    fake.resume();
    await fake.settle();
    expect(stored()).toEqual([]);
    const next = await openTab();
    expect(next.stats().queued).toBe(2);
    expect(stored()).toEqual([CELL(1), CELL(2)]); // oldest first
    expect(notes()).toEqual([]);
    answerAll();
    setOnline(true);
    await next.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1), CELL(2)]);
  });

  it('a note not put back: one whose entry is stored stays one entry, and one whose entry was sent is never resent', async () => {
    const first = await openTab();
    first.enqueue('upsert_score', CELL(1));
    first.enqueue('upsert_score', CELL(2));
    await fake.settle();
    // A tab that closed after the commit and before it removed the note leaves both.
    const [one] = fake.dump('fv-outbox', 'q');
    localStorage.setItem('fv-oq-j:' + one.id, JSON.stringify(one.entry));
    answerAll();
    setOnline(true);
    await first.flush(); // the second mark is sent and deleted; its note goes with it
    await fake.settle();
    expect(calls).toEqual([CELL(1), CELL(2)]);
    closeTab(first);
    calls = [];
    const next = await openTab();
    await fake.settle();
    expect(stored()).toEqual([]);
    expect(notes()).toEqual([]);
    await next.flush();
    expect(calls).toEqual([]);
  });

  it('a mark under an id another tab stored first at the same moment: the same write joins it, another is refused', async () => {
    const first = await openTab();
    const second = await openTab();
    answerAll();
    fake.pause();
    const a = first.push('upsert_rubric', { p_id: 'r1', p_name: 'Lab' }, { id: 'x' });
    const same = second.push('upsert_rubric', { p_id: 'r1', p_name: 'Lab' }, { id: 'x' });
    const other = second.push('upsert_rubric', { p_id: 'r1', p_name: 'Lab 2' }, { id: 'y' });
    const clash = first.push('upsert_rubric', { p_id: 'r2', p_name: 'Quiz' }, { id: 'y' });
    fake.resume();
    await fake.settle();
    // Refused where its caller hears it, never left waiting for a write that is not stored.
    expect((await clash).error).toMatchObject({ refused: 'id_taken' });
    expect(stored().map(p => p.p_name)).toEqual(['Lab', 'Lab 2']);
    setOnline(true);
    await first.flush();
    await fake.settle();
    expect((await a).error).toBe(null);
    expect((await same).error).toBe(null);
    expect((await other).error).toBe(null);
    expect(calls.map(p => p.p_name)).toEqual(['Lab', 'Lab 2']);
  });

  describe('the old outbox in localStorage', () => {
    const OLD = [
      { id: 'o1', created_at: '2026-12-10T10:00:00Z', key: 'cell:e1:a1', endpoint: 'upsert_score', payload: CELL(1) },
      { id: 'o2', created_at: '2026-12-10T10:01:00Z', key: 'cell:e2:a1', endpoint: 'upsert_score', payload: CELL(2) },
    ];
    let held;
    beforeEach(() => {
      held = new Set();
      // Web Locks with query(): the old build's tab holds fv-sync-queue-v1 while `held` says so.
      navigator.locks = {
        request: realLocks.request,
        query: () => Promise.resolve({ held: [...held].map(name => ({ name })), pending: [] }),
      };
      localStorage.setItem(OLD_Q, JSON.stringify({ entries: OLD, last_flush_at: null }));
    });

    it('is taken in only when no tab holds its lock, then removed', async () => {
      held.add('fv-sync-queue-v1');
      const tab = await openTab();
      expect(stored()).toEqual([]); // an old tab's to send
      expect(JSON.parse(localStorage.getItem(OLD_Q)).entries).toHaveLength(2);
      expect(tab.stats().queued).toBe(2); // they wait, though this tab will not send them
      held.clear(); // the old tab closed: the next time this tab becomes the sender, it takes them
      tab.release();
      tab.claim();
      await fake.settle();
      expect(stored()).toEqual([CELL(1), CELL(2)]);
      expect(localStorage.getItem(OLD_Q)).toBe(null);
      expect(tab.stats().queued).toBe(2);
    });

    // The release evening (the review of slice 2): a tab of the build before still open beside a new one. The new tab
    // must see the old tab's saves as waiting, or it forgets a create's record (shared/data.ts _prunePendingCreates)
    // and the saves behind that create never get its server id.
    it('while an old tab holds them: they count as waiting, read only, so a create there keeps its record', async () => {
      held.add('fv-sync-queue-v1');
      const create = {
        id: 'o3',
        created_at: '2026-12-10T10:02:00Z',
        key: 'module:cL',
        endpoint: 'upsert_module',
        payload: { p_course_id: 'c1', p_name: 'Unit 1' },
      };
      localStorage.setItem(OLD_Q, JSON.stringify({ entries: [...OLD, create], last_flush_at: null }));
      const rec = { entryId: 'o3', cid: 'c1', kind: 'module', localId: 'cL', endpoint: 'upsert_module', queued: true };
      localStorage.setItem('fv-idmap-v1', JSON.stringify({ c1: { 'module:cL': { ...rec, at: Date.now() } } }));
      const tab = await openTab();
      expect(tab.has('o3')).toBe(true);
      expect(tab.queued('upsert_module').map(e => e.id)).toEqual(['o3']);
      expect(tab.stats().queued).toBe(3);
      globalThis._prunePendingCreates(tab);
      expect(JSON.parse(localStorage.getItem('fv-idmap-v1')).c1['module:cL']).toMatchObject(rec);
      expect(globalThis._createQueued('module', 'cL')).toBe(true); // a save of the unit goes behind its create
      answerAll();
      setOnline(true);
      await tab.flush();
      await fake.settle();
      expect(calls).toEqual([]); // the old tab's to send
      expect(stored()).toEqual([]);
      expect(JSON.parse(localStorage.getItem(OLD_Q)).entries).toHaveLength(3); // never changed from here
      localStorage.setItem(OLD_Q, JSON.stringify({ entries: [], last_flush_at: null })); // the old tab sent them
      expect(tab.has('o3')).toBe(false);
      expect(tab.stats().queued).toBe(0);
    });

    it('at start, with no old tab, before the outbox is ready; a later entry with a taken id is left out', async () => {
      const repeated = { ...OLD[1], id: 'o1' }; // two entries under one id, as a build before Dec 10 could leave
      localStorage.setItem(OLD_Q, JSON.stringify({ entries: [OLD[0], repeated], last_flush_at: null }));
      localStorage.setItem(OLD_DEAD, JSON.stringify([{ ...OLD[1], id: 'd1', last_error: 'no' }]));
      const tab = await openTab();
      expect(tab.stats().queued).toBe(1);
      expect(tab.stats().deadLettered).toBe(1);
      expect(stored()).toEqual([CELL(1)]);
      expect(localStorage.getItem(OLD_Q)).toBe(null);
      expect(localStorage.getItem(OLD_DEAD)).toBe(null);
    });

    // The review of slice 2 (finding 8): a page closed between the take-in's commit and removing the old values.
    it('is taken in once: an entry sent since is not taken in again from old values left behind', async () => {
      localStorage.removeItem = function (k) {
        if (k === OLD_Q) throw new Error('the page closed first');
        return realRemove.call(this, k);
      };
      const tab = await openTab();
      expect(stored()).toEqual([CELL(1), CELL(2)]);
      expect(JSON.parse(localStorage.getItem(OLD_Q)).entries).toHaveLength(2); // left behind
      answerAll();
      setOnline(true);
      await tab.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1), CELL(2)]);
      closeTab(tab);
      localStorage.removeItem = realRemove;
      const next = await openTab();
      await next.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1), CELL(2)]); // not again
      expect(stored()).toEqual([]);
      expect(localStorage.getItem(OLD_Q)).toBe(null);
    });

    // The second review of slice 2, finding 1: the switch off put an entry taken in from the old outbox back there,
    // but the ids taken in stayed in meta, so the switch on again skipped it and removed the old outbox: the mark was
    // lost.
    it('the switch off and on again keeps an entry taken in from it, and sends it once', async () => {
      const first = await openTab();
      expect(stored()).toEqual([CELL(1), CELL(2)]);
      closeTab(first);
      localStorage.setItem('fv-build-outboxIdb', '0');
      const off = await openTab();
      await fake.settle();
      expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(1), CELL(2)]);
      expect(stored()).toEqual([]);
      off.release();
      localStorage.removeItem('fv-build-outboxIdb');
      const on = await openTab();
      await fake.settle();
      expect(on.stats().queued).toBe(2);
      answerAll();
      setOnline(true);
      await on.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1), CELL(2)]);
      expect(stored()).toEqual([]);
    });

    it('without Web Locks: only once the old lease is stale', async () => {
      navigator.locks = undefined;
      localStorage.setItem('fv-sync-owner-v1', JSON.stringify({ tab: 'old', at: Date.now() }));
      const tab = await openTab();
      expect(stored()).toEqual([]);
      tab.release();
      localStorage.setItem('fv-sync-owner-v1', JSON.stringify({ tab: 'old', at: Date.now() - 60000 }));
      tab.claim();
      await fake.settle();
      expect(stored()).toEqual([CELL(1), CELL(2)]);
    });
  });

  it('a full device keeps the mark in the tab, says so, and sends it', async () => {
    const tab = await openTab();
    fake.failNextCommit('QuotaExceededError');
    tab.enqueue('upsert_score', CELL(1));
    await fake.settle();
    expect(stored()).toEqual([]);
    expect(tab.stats()).toMatchObject({ queued: 1, storageFull: true });
    expect(notes()).toHaveLength(1); // localStorage had room: a close now would not lose it
    answerAll();
    setOnline(true);
    await tab.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1)]);
    expect(tab.stats()).toMatchObject({ queued: 0, storageFull: false });
  });

  it('with localStorage full, a mark still goes to IndexedDB and is sent', async () => {
    const tab = await openTab();
    localStorage.setItem = () => {
      const e = new Error('quota');
      e.name = 'QuotaExceededError';
      throw e;
    };
    expect(tab.enqueue('upsert_score', CELL(1)).ok).toBe(true);
    await fake.settle();
    expect(stored()).toEqual([CELL(1)]);
    answerAll();
    setOnline(true);
    await tab.flush();
    expect(calls).toEqual([CELL(1)]);
  });

  it('the switch off moves what IndexedDB holds back to localStorage first', async () => {
    const first = await openTab();
    first.enqueue('upsert_score', CELL(1));
    await fake.settle();
    closeTab(first);
    localStorage.setItem('fv-build-outboxIdb', '0');
    navigator.locks = { request: realLocks.request, query: () => Promise.resolve({ held: [], pending: [] }) };
    const tab = await openTab();
    await fake.settle();
    expect(tab.stats().queued).toBe(1);
    expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(1)]);
    expect(stored()).toEqual([]);
  });

  // The review of slice 2 (finding 7): a note left behind when the switch went off brought an old mark back when it
  // went on again, over one sent since.
  it('the switch off takes the notes too, so turning it on again brings back no old mark', async () => {
    const first = await openTab();
    fake.pause();
    first.enqueue('upsert_score', CELL(1, 5));
    closeTab(first); // before it committed: only its note has it
    fake.resume();
    await fake.settle();
    expect(notes()).toHaveLength(1);
    localStorage.setItem('fv-build-outboxIdb', '0');
    navigator.locks = { request: realLocks.request, query: () => Promise.resolve({ held: [], pending: [] }) };
    const off = await openTab();
    await fake.settle();
    expect(notes()).toEqual([]);
    expect(off.queued('upsert_score').map(e => e.payload)).toEqual([CELL(1, 5)]);
    off.enqueue('upsert_score', CELL(1, 6)); // the cell marked again, on localStorage
    answerAll();
    setOnline(true);
    await off.flush();
    expect(calls).toEqual([CELL(1, 6)]); // one entry for the cell: the later mark replaced it
    off.release();
    localStorage.removeItem('fv-build-outboxIdb');
    const on = await openTab();
    await on.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1, 6)]); // the old mark never comes back
  });

  it('a browser whose IndexedDB will not open keeps the outbox in localStorage', async () => {
    fake.failOpen('UnknownError');
    const tab = await openTab();
    tab.enqueue('upsert_score', CELL(1));
    expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(1)]);
    answerAll();
    setOnline(true);
    await tab.flush();
    expect(calls).toEqual([CELL(1)]);
  });

  // The review of slice 2: a first read that failed started the tab as if the outbox were empty.
  it('a first read that cannot put a note back (a full device) still loads what is stored, and keeps the note', async () => {
    const first = await openTab();
    first.enqueue('upsert_score', CELL(1));
    await fake.settle();
    closeTab(first);
    // A mark whose transaction never committed: only its note has it.
    const lost = { id: 'n2', created_at: new Date().toISOString(), key: 'cell:e2:a1', endpoint: 'upsert_score' };
    localStorage.setItem('fv-oq-j:n2', JSON.stringify({ ...lost, payload: CELL(2), attempts: 0 }));
    fake.failNextCommit('QuotaExceededError'); // putting it back grows the store
    const next = await openTab();
    expect(next.stats().queued).toBe(2);
    await fake.settle();
    expect(stored()).toEqual([CELL(1), CELL(2)]); // asked again once ready, and kept
    expect(notes()).toEqual([]);
    answerAll();
    setOnline(true);
    await next.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1), CELL(2)]);
  });

  // The review of slice 2: an IndexedDB that never answers held the app's start for good.
  it.each([
    ['opening', () => fake.hangOpen()],
    ['reading', () => fake.pause()],
  ])('an IndexedDB that never answers %s: the page opens on localStorage, and leaves it alone', async (_, hang) => {
    const first = await openTab();
    first.enqueue('upsert_score', CELL(1));
    await fake.settle();
    closeTab(first);
    const id = fake.dump('fv-outbox', 'q')[0].id;
    const rec = { entryId: id, cid: 'c1', kind: 'module', localId: 'cL', endpoint: 'upsert_module', queued: true };
    localStorage.setItem('fv-idmap-v1', JSON.stringify({ c1: { 'module:cL': { ...rec, at: Date.now() } } }));
    const { OutboxIdb } = await globalThis.loadModule('shared/outbox-idb.ts');
    const limit = OutboxIdb.LIMIT_MS;
    OutboxIdb.LIMIT_MS = 30;
    hang();
    let slow;
    try {
      slow = await openTab(); // ready() resolves
    } finally {
      OutboxIdb.LIMIT_MS = limit;
    }
    expect(slow.stats()).toMatchObject({ loaded: true, unread: true, queued: 0 });
    slow.enqueue('upsert_score', CELL(2));
    expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(2)]);
    globalThis._prunePendingCreates(slow);
    expect(JSON.parse(localStorage.getItem('fv-idmap-v1')).c1['module:cL']).toMatchObject(rec); // it may be there
    answerAll();
    setOnline(true);
    await slow.flush();
    expect(calls).toEqual([CELL(2)]);
    fake.hangOpen(false);
    fake.resume();
    await fake.settle();
    expect(stored()).toEqual([CELL(1)]); // nothing read or written from that page
    slow.release();
    calls.length = 0;
    const next = await openTab();
    await next.flush();
    await fake.settle();
    expect(calls).toEqual([CELL(1)]); // the next page sends it, once
    expect(stored()).toEqual([]);
  });

  describe('from the second review of slice 2', () => {
    // Finding 2a: a note went only when its entry's transaction committed. With the device refusing every commit, a
    // mark sent and taken out kept its note, and the next page sent it again; a one-cell score write carries no
    // idempotency key, so a resend lands over anything newer.
    it('a mark sent while the device refuses every commit is not sent again by the next page', async () => {
      const tab = await openTab();
      fake.failCommits('QuotaExceededError');
      tab.enqueue('upsert_score', CELL(1));
      expect(notes()).toHaveLength(1);
      answerAll();
      setOnline(true);
      await tab.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1)]);
      expect(tab.stats().queued).toBe(0);
      expect(notes()).toEqual([]);
      closeTab(tab);
      fake.failCommits(null);
      const next = await openTab();
      await next.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1)]);
      expect(stored()).toEqual([]);
    });

    // Finding 2b: a mark made before IndexedDB gave up went to localStorage and was sent from there, but its note
    // stayed, and the next page on IndexedDB put it back and sent it again.
    it('a mark made before IndexedDB gave up is sent once from localStorage, and not again by the next page', async () => {
      const { OutboxIdb } = await globalThis.loadModule('shared/outbox-idb.ts');
      const limit = OutboxIdb.LIMIT_MS;
      OutboxIdb.LIMIT_MS = 30;
      fake.hangOpen();
      let slow;
      try {
        slow = await openTab({ ready: false });
        slow.enqueue('upsert_score', CELL(1)); // before the store has loaded: it waits, with its note
        expect(notes()).toHaveLength(1);
        await slow.ready();
      } finally {
        OutboxIdb.LIMIT_MS = limit;
      }
      expect(slow.stats()).toMatchObject({ unread: true, queued: 1 });
      expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(1)]);
      expect(notes()).toEqual([]); // handed to localStorage's outbox, as a commit would have
      answerAll();
      setOnline(true);
      await slow.flush();
      expect(calls).toEqual([CELL(1)]);
      slow.release();
      fake.hangOpen(false);
      const next = await openTab();
      await next.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1)]);
      expect(stored()).toEqual([]);
    });

    // Finding 3: a page that cannot read fv-outbox counted nothing waiting, so the dot said All changes saved, class
    // loads took the server's copy and Sign Out deleted the database without a word. The switch off, with a tab on
    // IndexedDB still holding its lock, is one such page: it cannot move the saves back.
    it('a page whose switch is off and cannot move the saves back says saves may wait', async () => {
      const first = await openTab();
      first.enqueue('upsert_score', CELL(1));
      await fake.settle();
      navigator.locks = {
        request: realLocks.request,
        query: () => Promise.resolve({ held: [{ name: 'fv-outbox-v2' }], pending: [] }),
      };
      localStorage.setItem('fv-build-outboxIdb', '0');
      const off = await openTab();
      await fake.settle();
      expect(stored()).toEqual([CELL(1)]); // still the IndexedDB tab's
      expect(off.stats()).toMatchObject({ queued: 0, unread: true });
      expect(globalThis.getSyncDotState().title).toBe('Some changes may be waiting on this device');
    });

    // The third review, on finding 2: a mark the server refused goes to the failed list, then leaves the queue. With
    // every commit refused, the new rule 3 dropped its note on the leave, while the failed list's record never
    // committed: the next page had it nowhere, and nothing said so.
    it('a mark the server refused while the device refuses every commit is not lost', async () => {
      const tab = await openTab();
      fake.failCommits('QuotaExceededError');
      tab.enqueue('upsert_score', CELL(1));
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          return Promise.resolve({ data: null, error: { code: '22023', status: 400, message: 'refused' } });
        },
      });
      setOnline(true);
      await tab.flush();
      await fake.settle();
      expect(calls).toEqual([CELL(1)]);
      expect(tab.stats()).toMatchObject({ queued: 0, deadLettered: 1 });
      expect(notes()).toHaveLength(1); // its failed-list record has not committed: the note still has it
      closeTab(tab);
      fake.failCommits(null);
      setOnline(false);
      const next = await openTab();
      const st = next.stats();
      expect(st.queued + st.deadLettered).toBe(1);
    });

    it('a mark the server refused, once its failed-list record commits, leaves no note', async () => {
      const tab = await openTab();
      tab.enqueue('upsert_score', CELL(1));
      await fake.settle();
      globalThis.getSupabase = () => ({
        rpc(name, payload) {
          calls.push(noAge(payload));
          return Promise.resolve({ data: null, error: { code: '22023', status: 400, message: 'refused' } });
        },
      });
      setOnline(true);
      await tab.flush();
      await fake.settle();
      expect(tab.stats()).toMatchObject({ queued: 0, deadLettered: 1 });
      expect(notes()).toEqual([]);
      expect(fake.dump('fv-outbox', 'dead').map(r => r.entry.payload)).toEqual([CELL(1)]);
    });

    // The fourth review: dropBlockedOn (an assessment's create failed, so the scores waiting on it fail too) wrote the
    // queue before the failed list, so the notes went before `moving` knew of the move. With every commit refused the
    // scores were on no page and nothing said so.
    it('scores failed with their create while the device refuses every commit are not lost', async () => {
      const tab = await openTab();
      fake.failCommits('QuotaExceededError');
      tab.enqueue('upsert_score', CELL(1), { blockedOn: ['cLOCAL'] });
      expect(tab.dropBlockedOn('cLOCAL', { deadLetter: true })).toBe(1);
      await fake.settle();
      expect(notes()).toHaveLength(1);
      closeTab(tab);
      fake.failCommits(null);
      const next = await openTab();
      const st = next.stats();
      expect(st.queued + st.deadLettered).toBe(1);
    });

    // The fourth review: a tab whose first read runs after another tab's failed-list write and queue delete commit,
    // but before that tab drops the note, found the entry in neither place it looked and put it back in the queue.
    it('a first read does not put back a note whose entry is in the failed list', async () => {
      const tab = await openTab();
      tab.enqueue('upsert_score', CELL(1));
      await fake.settle();
      const entry = fake.dump('fv-outbox', 'q')[0].entry;
      // As another tab leaves it in that moment: the entry failed and committed there, its note not yet dropped.
      await tab.flush();
      closeTab(tab);
      const db = await new Promise(r => {
        const o = indexedDB.open('fv-outbox');
        o.onsuccess = () => r(o.result);
      });
      await new Promise(r => {
        const t = db.transaction(['q', 'dead'], 'readwrite');
        t.objectStore('q').clear();
        t.objectStore('dead').put({ id: String(entry.id), entry: entry });
        t.oncomplete = r;
      });
      db.close();
      localStorage.setItem('fv-oq-j:' + entry.id, JSON.stringify(entry));
      const next = await openTab();
      await fake.settle();
      expect(next.stats()).toMatchObject({ queued: 0, deadLettered: 1 });
    });

    it('a page whose switch is off and moved every save back reads them all', async () => {
      const first = await openTab();
      first.enqueue('upsert_score', CELL(1));
      await fake.settle();
      closeTab(first);
      navigator.locks = { request: realLocks.request, query: () => Promise.resolve({ held: [], pending: [] }) };
      localStorage.setItem('fv-build-outboxIdb', '0');
      const off = await openTab();
      await fake.settle();
      expect(off.stats()).toMatchObject({ queued: 1, unread: false });
    });

    // Finding 5: a move within a list asked the store for the add before the delete. The add was refused (its id was
    // still stored), then the delete removed the entry.
    it.each(['q', 'dead'])('a move within the %s list keeps both entries, in the new order', async list => {
      const store = window.OutboxStore.open();
      await new Promise(r => store.whenReady(r));
      const A = { id: 'a', key: 'cell:e1:a1', endpoint: 'upsert_score', payload: CELL(1) };
      const B = { id: 'b', key: 'cell:e2:a1', endpoint: 'upsert_score', payload: CELL(2) };
      const apply = writes => new Promise(r => store.apply(writes, r));
      expect((await apply(window.OutboxStore.diff(list, [], [A, B]))).error).toBe(null);
      const moved = await apply(window.OutboxStore.diff(list, [A, B], [B, A]));
      expect(moved.lost).toEqual([]);
      const rows = fake.dump('fv-outbox', list).sort((x, y) => (list === 'q' ? x.seq - y.seq : x.at - y.at));
      expect(rows.map(r => r.entry.id)).toEqual(['b', 'a']);
    });
  });

  it('a mark made before the store has loaded waits for it, keeps what was stored first, and is sent after', async () => {
    const first = await openTab();
    first.enqueue('upsert_score', CELL(1));
    await fake.settle();
    closeTab(first);
    const next = await openTab({ ready: false });
    next.enqueue('upsert_score', CELL(2));
    expect(next.stats().loaded).toBe(false);
    await next.ready();
    await fake.settle();
    expect(stored()).toEqual([CELL(1), CELL(2)]);
    answerAll();
    setOnline(true);
    await next.flush();
    expect(calls).toEqual([CELL(1), CELL(2)]);
  });
});

// The second review of slice 1: a claim the store refused while holding just what the tab expected ran the pump again
// every tick. On localStorage, through a store that refuses every claim.
describe('a refused claim', () => {
  let realOpen;
  beforeEach(() => {
    realOpen = window.OutboxStore.open;
    localStorage.clear();
    setOnline(false);
  });
  afterEach(() => {
    if (window.v2Queue && window.v2Queue.release) window.v2Queue.release();
    window.OutboxStore.open = realOpen;
    setOnline(false);
    localStorage.clear();
  });

  it('does not set the pump going again every tick', async () => {
    let claims = 0;
    window.OutboxStore.open = () => {
      const store = realOpen();
      return {
        ...store,
        apply(writes, cb) {
          const claim = writes.filter(w => w.op === 'put' && w.entry.sent_at && !(w.expect && w.expect.sent_at));
          if (!claim.length) return store.apply(writes, cb);
          claims++;
          cb({ lost: claim.map(w => ({ name: w.name, id: w.entry.id, stored: w.expect })), error: null });
        },
      };
    };
    window.v2Queue = undefined;
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
    window.OutboxStore.open = realOpen;
    const q = window.v2Queue;
    await q.ready();
    q.enqueue('upsert_score', CELL(1), { noFlush: true });
    const real = globalThis.getSupabase;
    globalThis.getSupabase = () => ({ rpc: () => Promise.resolve({ data: 'ok', error: null }) });
    setOnline(true);
    await q.flush();
    for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0));
    globalThis.getSupabase = real;
    expect(claims).toBe(1);
  });
});

// The second review of slice 1: a page cached before the store's files existed threw at load, and saves went to the
// server once, with no retry.
describe('a page without the store files', () => {
  let saved;
  beforeEach(() => {
    saved = { mirror: window.OutboxMirror, store: window.OutboxStore };
    delete window.OutboxMirror;
    delete window.OutboxStore;
    localStorage.clear();
    setOnline(false);
  });
  afterEach(() => {
    if (window.v2Queue && window.v2Queue.release) window.v2Queue.release();
    window.OutboxMirror = saved.mirror;
    window.OutboxStore = saved.store;
    localStorage.clear();
  });

  // The second review of slice 2, finding 3: this page cannot read fv-outbox, which an earlier page may have left.
  it('says saves may wait where IndexedDB may hold some', async () => {
    globalThis.indexedDB = createFakeIndexedDB().indexedDB;
    try {
      window.v2Queue = undefined;
      runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
      await window.v2Queue.ready();
      expect(window.v2Queue.stats()).toMatchObject({ queued: 0, unread: true });
    } finally {
      delete globalThis.indexedDB;
    }
  });

  it('still has an outbox: it keeps the mark in localStorage as before the store, and sends it', async () => {
    window.v2Queue = undefined;
    runInThisContext(QUEUE_SOURCE, { filename: 'shared/offline-queue.ts' });
    const q = window.v2Queue;
    expect(q && typeof q.push).toBe('function');
    await q.ready();
    q.enqueue('upsert_score', CELL(1));
    expect(JSON.parse(localStorage.getItem(OLD_Q)).entries.map(e => e.payload)).toEqual([CELL(1)]);
    const calls = [];
    const real = globalThis.getSupabase;
    globalThis.getSupabase = () => ({
      rpc: (n, p) => (calls.push(noAge(p)), Promise.resolve({ data: 'ok', error: null })),
    });
    setOnline(true);
    await q.flush();
    globalThis.getSupabase = real;
    setOnline(false);
    expect(calls).toEqual([CELL(1)]);
    expect(JSON.parse(localStorage.getItem(OLD_Q)).entries).toEqual([]);
  });
});
