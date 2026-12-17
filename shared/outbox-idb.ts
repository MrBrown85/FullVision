// @ts-check
/* shared/outbox-idb.js — the outbox's store in IndexedDB (docs/plans/outbox-indexeddb-plan.md, slice 2)
 *
 * shared/outbox-store.js opens this store when the outboxIdb build switch is
 * on and the browser has IndexedDB, and the localStorage one otherwise. Both
 * answer the same writes (see Writes at the top of outbox-store.js); this one
 * answers late, after its transaction commits.
 *
 * Database fv-outbox, version 1:
 *   q     { seq, id, entry }  key seq (auto-increment), unique index id. Order is seq.
 *   dead  { id, at, entry }   key id. Order is at.
 *   meta  'v' (one more for every committed write), 'at' (the last dead place
 *         given), 'last_flush_at'.
 * A readwrite transaction over the three is the lock across tabs. Each write
 * is compare-and-set against the entry as stored. A new entry under an id the
 * store already holds is never stored (lost), so the unique index never
 * aborts a transaction.
 *
 * Every committed transaction is told to the other tabs on the channel
 * fv-outbox-v2 ({ type: 'store', vb, va, writes }: the version before and
 * after, and what it changed). A tab whose copy is at vb takes the writes as
 * they are; one that is not reads everything again. The same check runs in
 * each of this tab's own transactions: when the version is not the one this
 * tab last saw, the answer carries the whole store (`snapshot`) instead of
 * the changes (`effect`).
 *
 * The store itself (load, apply, the notes, other tabs, the old outbox) is
 * shared/outbox-idb-store.js; these are its database and its writes.
 */
export const OutboxIdb = (function () {
  'use strict';

  const DB = 'fv-outbox';
  const CHANNEL = 'fv-outbox-v2';

  function same(a: unknown, b: unknown) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function openDb(): Promise<IDBDatabase> {
    return new Promise(function (resolve, reject) {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains('q'))
          db.createObjectStore('q', { keyPath: 'seq', autoIncrement: true }).createIndex('id', 'id', { unique: true });
        if (!db.objectStoreNames.contains('dead')) db.createObjectStore('dead', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('The outbox store could not be opened'));
      };
    });
  }

  /**
   * `ok` once `t` commits, or `fail` (else `ok`) once it fails: once, though a failed request fires error, then abort.
   *
   */
  function ended(t: IDBTransaction, ok: () => void, fail?: (error: DOMException | null) => void) {
    let over = false;
    t.oncomplete = function () {
      if (over) return;
      over = true;
      ok();
    };
    t.onabort = t.onerror = function () {
      if (over) return;
      over = true;
      if (fail) fail(t.error);
      else ok();
    };
  }

  /**
   * Everything in the store, read in `t`: entries in seq order, failed ones in at order.
   **/
  function readAll(t: IDBTransaction, cb: (all: OutboxContents) => void) {
    const out: OutboxContents = {};
    const q = t.objectStore('q').getAll();
    q.onsuccess = function () {
      out.entries = (q.result as Array<{ seq: number; entry: QueueEntry }>).map(r => r.entry);
      const d = t.objectStore('dead').getAll();
      d.onsuccess = function () {
        out.dead = (d.result as Array<{ at: number; entry: QueueEntry }>).sort((x, y) => x.at - y.at).map(r => r.entry);
        const f = t.objectStore('meta').get('last_flush_at');
        f.onsuccess = function () {
          out.last_flush_at = f.result === undefined ? null : f.result;
          cb(out);
        };
      };
    };
  }

  /**
   * One write in `t`, compare-and-set. `done(lost, effect)`: what was not applied, or what was.
   **/
  function writeQ(
    t: IDBTransaction,
    w: OutboxWrite,
    done: (lost: OutboxLost | null, effect: OutboxWrite | null) => void,
  ) {
    const s = t.objectStore('q');
    const entry = (w.entry || w.expect) as QueueEntry;
    const byId = s.index('id').get(String(entry.id));
    byId.onsuccess = function () {
      const holder = byId.result as { seq: number; id: string; entry: QueueEntry } | undefined;
      const at = w.op === 'add' ? undefined : s.index('id').get(w.name as string);
      const decide = function (place: { seq: number; entry: QueueEntry } | undefined) {
        const fits = !!place && same(place.entry, w.expect);
        const lost = (stored: QueueEntry | null) =>
          done(
            {
              name: w.op === 'add' || w.op === 'take' ? String(entry.id) : String(w.name),
              id: String(entry.id),
              stored: stored,
              op: w.op,
              expect: w.expect,
              entry: w.entry,
            },
            null,
          );
        if (w.op === 'del') {
          if (!fits || !place) return lost(place ? place.entry : null);
          s.delete(place.seq);
          return done(null, { store: 'q', op: 'del', name: w.name });
        }
        // A new entry under an id stored elsewhere is not stored (the unique index): lost, with what holds the id.
        if ((w.op !== 'put' || entry.id !== w.name) && holder && (!place || holder.seq !== place.seq))
          return lost(holder.entry);
        if (w.op === 'put' && !fits) return lost(place ? place.entry : null);
        if ((w.op === 'put' || w.op === 'take') && fits && place) {
          s.put({ seq: place.seq, id: String(entry.id), entry: entry });
          return done(null, { store: 'q', op: 'put', name: w.name, entry: entry });
        }
        // An add, or a take whose place changed: at the end.
        s.add({ id: String(entry.id), entry: entry });
        return done(null, { store: 'q', op: 'add', entry: entry });
      };
      if (!at) return decide(undefined);
      at.onsuccess = function () {
        decide(at.result);
      };
    };
  }

  /**
   * One write to the failed list in `t`, compare-and-set, as writeQ. Its order is `at`: a new place takes the next one.
   **/
  function writeDead(
    t: IDBTransaction,
    w: OutboxWrite,
    counter: { at: number },
    done: (lost: OutboxLost | null, effect: OutboxWrite | null) => void,
  ) {
    const s = t.objectStore('dead');
    const entry = (w.entry || w.expect) as QueueEntry;
    const id = String(entry.id);
    const byId = s.get(id);
    byId.onsuccess = function () {
      const holder: { id: string; at: number; entry: QueueEntry } | undefined = byId.result;
      const at = w.op === 'add' || w.name === id ? null : s.get(w.name as string);
      const decide = function (place: { id: string; at: number; entry: QueueEntry } | undefined) {
        const fits = !!place && same(place.entry, w.expect);
        const fresh = w.op === 'add' || w.op === 'take';
        const lost = (stored: QueueEntry | null) =>
          done(
            { name: fresh ? id : String(w.name), id: id, stored: stored, op: w.op, expect: w.expect, entry: w.entry },
            null,
          );
        if (w.op === 'del') {
          if (!fits || !place) return lost(place ? place.entry : null);
          s.delete(place.id);
          return done(null, { store: 'dead', op: 'del', name: w.name });
        }
        if (fresh && holder && (!place || holder.id !== place.id)) return lost(holder.entry);
        if (w.op === 'put' && !fits) return lost(place ? place.entry : null);
        if (fits && place) {
          if (place.id !== id) s.delete(place.id);
          s.put({ id: id, at: place.at, entry: entry });
          return done(null, { store: 'dead', op: 'put', name: w.name, entry: entry });
        }
        s.put({ id: id, at: ++counter.at, entry: entry });
        return done(null, { store: 'dead', op: 'add', entry: entry });
      };
      if (!at) return decide(w.op === 'add' ? undefined : holder);
      at.onsuccess = function () {
        decide(at.result);
      };
    };
  }

  /**
   * The writes from `i` on, one after another in `t` (writeQ, writeDead, or the last flush in meta), then `then`.
   **/
  function writeAll(
    t: IDBTransaction,
    writes: OutboxWrite[],
    i: number,
    counter: { at: number },
    out: { lost: OutboxLost[]; effect: OutboxWrite[] },
    then: () => void,
  ): void {
    if (i >= writes.length) return then();
    const w = writes[i];
    const next: () => void = (): void => writeAll(t, writes, i + 1, counter, out, then);
    const took = (l: OutboxLost | null, e: OutboxWrite | null) => {
      if (l) out.lost.push(l);
      else if (e) out.effect.push(e);
      next();
    };
    if (w.store === 'meta') {
      t.objectStore('meta').put(w.last_flush_at, 'last_flush_at');
      return took(null, { store: 'meta', last_flush_at: w.last_flush_at });
    }
    if (w.op === 'save' || !w.op) return next();
    if (w.store === 'q') writeQ(t, w, took);
    else writeDead(t, w, counter, took);
  }

  return {
    open: openDb,
    writeAll: writeAll,
    ended: ended,
    readAll: readAll,
    writeQ: writeQ,
    writeDead: writeDead,
    same: same,
    DB: DB,
    CHANNEL: CHANNEL,
    // The open and the first load, at most: then the page keeps its outbox in localStorage (shared/outbox-idb-store.js).
    LIMIT_MS: 4000,
  };
})();
