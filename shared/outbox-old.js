// @ts-check
/* shared/outbox-old.js — the old outbox beside the new one
 *
 * docs/plans/outbox-indexeddb-plan.md, "Old tabs beside new ones": a tab of the build before
 * slice 2, a page whose switch is off and a page with no IndexedDB keep the
 * localStorage values fv-sync-queue-v1 and fv-sync-dead-letter-v1 and send
 * them under the lock fv-sync-queue-v1. A tab on IndexedDB sends fv-outbox
 * under fv-outbox-v2. Neither takes the other's entries while a tab holds the
 * other's lock (lockFree): the entries are that tab's to send.
 *
 * shared/outbox-idb-store.js takes the old outbox in (takeOld) when
 * lockFree says no tab holds the old lock; with the switch off,
 * shared/outbox-store.js moves fv-outbox back (moveBack) when no tab holds
 * the new one.
 */
import { OutboxIdb } from './outbox-idb.js';
import { OutboxNotes } from './outbox-notes.js';

export const OutboxOld = (function () {
  'use strict';

  const OLD = {
    q: 'fv-sync-queue-v1',
    dead: 'fv-sync-dead-letter-v1',
    lock: 'fv-sync-queue-v1',
    lease: 'fv-sync-owner-v1',
  };
  const NEW = { lock: 'fv-outbox-v2', lease: 'fv-outbox-v2-owner' };
  const LEASE_STALE_MS = 15000; // as shared/offline-queue.js

  /**
   * Sends Sentry a count, never an entry: entries hold student data.
   * @param {string} message
   */
  function report(message) {
    console.warn('[v2Queue] ' + message);
    const w = /** @type {any} */ (window);
    if (w.Sentry && typeof w.Sentry.captureMessage === 'function')
      w.Sentry.captureMessage('Outbox ' + message, 'warning');
  }

  /**
   * Whether no tab holds `which`'s lock: Web Locks where the browser has them (navigator.locks.query), else its lease
   * gone or stale.
   * @param {{ lock: string, lease: string }} which
   * @param {(free: boolean) => void} cb
   */
  function lockFree(which, cb) {
    const locks = globalThis.navigator ? navigator.locks : null;
    if (locks && typeof locks.query === 'function') {
      locks.query().then(
        function (s) {
          const named = (/** @type {LockInfo[] | undefined} */ l) => (l || []).some(x => x.name === which.lock);
          cb(!named(s.held) && !named(s.pending));
        },
        function () {
          cb(false);
        },
      );
      return;
    }
    if (locks && typeof locks.request === 'function') return cb(false); // held or not, it cannot be told: leave it
    /** @type {{ at?: number } | null} */
    let lease = null;
    try {
      lease = JSON.parse(/** @type {string} */ (localStorage.getItem(which.lease)));
    } catch (e) {
      lease = null;
    }
    cb(!lease || !(Date.now() - (lease.at || 0) < LEASE_STALE_MS));
  }

  /**
   * The old outbox as stored: its two values' text, and their lists. Later entries with an id taken by an earlier one
   * are left out: a build before Dec 10 could store two, and the two went as one, so the later was never sent
   * (docs/plans/outbox-indexeddb-plan.md, "Entry ids repeat").
   * @returns {{ text: { q: string | null, dead: string | null }, entries: QueueEntry[], dead: QueueEntry[], last_flush_at: string | null, repeated: number }}
   */
  function readOld() {
    /** @type {{ q: string | null, dead: string | null }} */
    const text = { q: null, dead: null };
    try {
      text.q = localStorage.getItem(OLD.q);
      text.dead = localStorage.getItem(OLD.dead);
    } catch (e) {
      /* nothing to read */
    }
    /** @param {string | null} t */
    const parse = function (t) {
      try {
        return t ? JSON.parse(t) : null;
      } catch (e) {
        return null;
      }
    };
    const q = parse(text.q);
    const d = parse(text.dead);
    const seen = new Set();
    let repeated = 0;
    const entries = (q && Array.isArray(q.entries) ? q.entries : []).filter(function (/** @type {QueueEntry} */ e) {
      if (!e || seen.has(String(e.id))) return void repeated++;
      seen.add(String(e.id));
      if (e.sent_at) delete e.sent_at; // its sender is gone: no tab holds the old lock
      return true;
    });
    const dead = (Array.isArray(d) ? d : []).filter(Boolean);
    return {
      text: text,
      entries: entries,
      dead: dead,
      last_flush_at: (q && q.last_flush_at) || null,
      repeated: repeated,
    };
  }

  /**
   * Removes the old values, but only if they are still the text read: one an old tab changed since is left.
   * @param {{ q: string | null, dead: string | null }} text
   * @returns {boolean} whether both were as read
   */
  function dropOld(text) {
    try {
      if (localStorage.getItem(OLD.q) !== text.q || localStorage.getItem(OLD.dead) !== text.dead) return false;
      localStorage.removeItem(OLD.q);
      localStorage.removeItem(OLD.dead);
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * The switch is off: whatever an earlier page left in fv-outbox, and each note whose entry it never stored, goes to
   * the localStorage outbox first, so no save is left behind, once no tab on IndexedDB holds its lock. The notes go:
   * left, one would bring its save back, maybe older than one sent since, when the switch is on again. So do the ids
   * takeOld took in: left, the switch on again would skip an entry moved back here and remove it unsent.
   * cb(moved, left): `left` when fv-outbox may still hold saves (its lock held, no room here, or the move failed).
   * @param {(moved: number, left: boolean) => void} cb
   */
  function moveBack(cb) {
    if (!globalThis.indexedDB) return cb(0, false);
    lockFree(NEW, function (free) {
      if (!free) return cb(0, true);
      OutboxIdb.open().then(
        function (d) {
          const t = d.transaction(['q', 'dead', 'meta'], 'readwrite');
          let moved = 0;
          let left = false;
          OutboxIdb.readAll(t, function (all) {
            t.objectStore('meta').delete('took');
            const notes = OutboxNotes.all();
            const ids = new Set((all.entries || []).concat(all.dead || []).map(e => String(e.id)));
            all.entries = (all.entries || []).concat(notes.filter(e => !ids.has(String(e.id))));
            moved = all.entries.length + (all.dead || []).length;
            if (!moved) return;
            if (!putBack(all)) {
              moved = 0;
              left = true; // no room in localStorage: fv-outbox keeps them
              return;
            }
            notes.forEach(e => OutboxNotes.drop(String(e.id))); // in localStorage's outbox now
            t.objectStore('q').clear();
            t.objectStore('dead').clear();
          });
          OutboxIdb.ended(
            t,
            function () {
              d.close();
              cb(moved, left);
            },
            function () {
              d.close();
              cb(0, true);
            },
          );
        },
        () => cb(0, false), // it will not open: this page can neither read nor write it (a private window)
      );
    });
  }

  /**
   * fv-outbox's lists added to the localStorage values, after what they hold, ids they hold left out. False when
   * localStorage had no room: then fv-outbox keeps them.
   * @param {OutboxContents} all
   */
  function putBack(all) {
    const old = readOld();
    const has = new Set(old.entries.map(e => String(e.id)));
    const hasDead = new Set(old.dead.map(e => String(e.id)));
    const entries = old.entries.concat((all.entries || []).filter(e => !has.has(String(e.id))));
    const dead = old.dead.concat((all.dead || []).filter(e => !hasDead.has(String(e.id))));
    try {
      const q = { entries: entries, last_flush_at: old.last_flush_at || all.last_flush_at || null };
      localStorage.setItem(OLD.q, JSON.stringify(q));
      localStorage.setItem(OLD.dead, JSON.stringify(dead));
      return true;
    } catch (e) {
      console.warn('[v2Queue] the outbox could not move back to localStorage:', e);
      return false;
    }
  }

  /**
   * The old outbox's entries into this store, each one whose id it does not hold and never took in, after those it has,
   * in their order. The ids taken are kept in meta ('took') in the same transaction: a page closed before it removed
   * the old values takes them in only once, so an entry sent since is not sent again.
   * @param {{ lastSeen: number, tell: (vb: number, w: null) => void, emit: (c: OutboxChange) => void, reading: IDBTransaction | null, ready: boolean }} store
   * @param {IDBDatabase} db
   * @param {ReturnType<typeof readOld>} old
   * @param {(taken: boolean) => void} done
   */
  function takeOld(store, db, old, done) {
    const t = db.transaction(['q', 'dead', 'meta'], 'readwrite');
    if (!store.ready) store.reading = t; // a page that gives up on IndexedDB first ends it unwritten
    let vb = 0;
    /** @type {OutboxContents | null} */
    let snap = null;
    const meta = t.objectStore('meta');
    const getV = meta.get('v');
    getV.onsuccess = () => {
      vb = getV.result || 0;
      const getAt = meta.get('at');
      const getTook = meta.get('took');
      getTook.onsuccess = () => {
        let at = getAt.result || 0;
        /** @type {Set<string>} */
        const took = new Set(getTook.result || []);
        OutboxIdb.readAll(t, all => {
          const has = new Set((all.entries || []).map(e => String(e.id)).concat([...took]));
          const hasDead = new Set((all.dead || []).map(e => String(e.id)).concat([...took]));
          old.entries.forEach(e => has.has(String(e.id)) || t.objectStore('q').add({ id: String(e.id), entry: e }));
          old.dead.forEach(
            e => hasDead.has(String(e.id)) || t.objectStore('dead').put({ id: String(e.id), at: ++at, entry: e }),
          );
          old.entries.concat(old.dead).forEach(e => took.add(String(e.id)));
          meta.put([...took], 'took');
          if (old.last_flush_at && !(String(all.last_flush_at || '') >= old.last_flush_at))
            meta.put(old.last_flush_at, 'last_flush_at');
          meta.put(at, 'at');
          meta.put(vb + 1, 'v');
          OutboxIdb.readAll(t, got => (snap = got));
        });
      };
    };
    const taken = () => {
      store.lastSeen = vb + 1;
      store.tell(vb, null);
      if (snap) store.emit({ snapshot: snap });
      if (old.repeated) report('took in an older outbox and left out ' + old.repeated + ' repeated id(s)');
      dropOld(old.text); // an old tab that wrote meanwhile keeps its value: it comes in the next time
      done(true);
    };
    OutboxIdb.ended(t, taken, () => done(false));
  }

  return {
    OLD: OLD,
    NEW: NEW,
    lockFree: lockFree,
    readOld: readOld,
    dropOld: dropOld,
    moveBack: moveBack,
    takeOld: takeOld,
    report: report,
  };
})();
