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

  /**
   * @param {unknown} a
   * @param {unknown} b
   */
  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /** @returns {Promise<IDBDatabase>} */
  function openDb() {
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
   * @param {IDBTransaction} t
   * @param {() => void} ok
   * @param {(error: DOMException | null) => void} [fail]
   */
  function ended(t, ok, fail) {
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
   * @param {IDBTransaction} t
   * @param {(all: OutboxContents) => void} cb
   */
  function readAll(t, cb) {
    /** @type {OutboxContents} */
    const out = {};
    const q = t.objectStore('q').getAll();
    q.onsuccess = function () {
      out.entries = /** @type {Array<{ seq: number, entry: QueueEntry }>} */ (q.result).map(r => r.entry);
      const d = t.objectStore('dead').getAll();
      d.onsuccess = function () {
        out.dead = /** @type {Array<{ at: number, entry: QueueEntry }>} */ (d.result)
          .sort((x, y) => x.at - y.at)
          .map(r => r.entry);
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
   * @param {IDBTransaction} t
   * @param {OutboxWrite} w
   * @param {(lost: OutboxLost | null, effect: OutboxWrite | null) => void} done
   */
  function writeQ(t, w, done) {
    const s = t.objectStore('q');
    const entry = /** @type {QueueEntry} */ (w.entry || w.expect);
    const byId = s.index('id').get(String(entry.id));
    byId.onsuccess = function () {
      const holder = /** @type {{ seq: number, id: string, entry: QueueEntry } | undefined} */ (byId.result);
      const at = w.op === 'add' ? undefined : s.index('id').get(/** @type {string} */ (w.name));
      const decide = function (/** @type {{ seq: number, entry: QueueEntry } | undefined} */ place) {
        const fits = !!place && same(place.entry, w.expect);
        const lost = (/** @type {QueueEntry | null} */ stored) =>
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
   * @param {IDBTransaction} t
   * @param {OutboxWrite} w
   * @param {{ at: number }} counter
   * @param {(lost: OutboxLost | null, effect: OutboxWrite | null) => void} done
   */
  function writeDead(t, w, counter, done) {
    const s = t.objectStore('dead');
    const entry = /** @type {QueueEntry} */ (w.entry || w.expect);
    const id = String(entry.id);
    const byId = s.get(id);
    byId.onsuccess = function () {
      /** @type {{ id: string, at: number, entry: QueueEntry } | undefined} */
      const holder = byId.result;
      const at = w.op === 'add' || w.name === id ? null : s.get(/** @type {string} */ (w.name));
      /** @param {{ id: string, at: number, entry: QueueEntry } | undefined} place */
      const decide = function (place) {
        const fits = !!place && same(place.entry, w.expect);
        const fresh = w.op === 'add' || w.op === 'take';
        const lost = (/** @type {QueueEntry | null} */ stored) =>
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
   * @param {IDBTransaction} t
   * @param {OutboxWrite[]} writes
   * @param {number} i
   * @param {{ at: number }} counter
   * @param {{ lost: OutboxLost[], effect: OutboxWrite[] }} out
   * @param {() => void} then
   * @returns {void}
   */
  function writeAll(t, writes, i, counter, out, then) {
    if (i >= writes.length) return then();
    const w = writes[i];
    /** @type {() => void} */
    const next = () => writeAll(t, writes, i + 1, counter, out, then);
    /** @param {OutboxLost | null} l @param {OutboxWrite | null} e */
    const took = (l, e) => {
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
