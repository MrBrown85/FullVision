// @ts-check
/* shared/outbox-notes.js — the outbox's notes in localStorage, and the old outbox beside the new one
 *
 * Notes (docs/plans/outbox-indexeddb-plan.md, "The note in localStorage"):
 * IndexedDB commits a few milliseconds after a write is asked, so a new entry
 * is first written to localStorage as fv-oq-j:<id>. Four rules:
 *   1. A new entry's note is written at once; with localStorage full it is
 *      skipped, and the entry still goes to IndexedDB.
 *   2. When the transaction that stores it commits, the note is removed.
 *   3. Whoever deletes an entry also removes its note, before the delete
 *      commits. So a note that exists means its entry was never deleted.
 *   4. load() puts back any note whose entry is not stored, oldest first,
 *      then removes the note.
 * Sign Out removes them with every other fv- key (shared/supabase.js).
 *
 * The old outbox ("Old tabs beside new ones"): a tab of the build before
 * slice 2, a page whose switch is off and a page with no IndexedDB keep the
 * localStorage values fv-sync-queue-v1 and fv-sync-dead-letter-v1 and send
 * them under the lock fv-sync-queue-v1. A tab on IndexedDB sends fv-outbox
 * under fv-outbox-v2. Neither takes the other's entries while a tab holds the
 * other's lock (lockFree): the entries are that tab's to send.
 */
export const OutboxNotes = (function () {
  'use strict';

  const PREFIX = 'fv-oq-j:';
  const OLD = {
    q: 'fv-sync-queue-v1',
    dead: 'fv-sync-dead-letter-v1',
    lock: 'fv-sync-queue-v1',
    lease: 'fv-sync-owner-v1',
  };
  const NEW = { lock: 'fv-outbox-v2', lease: 'fv-outbox-v2-owner' };
  const LEASE_STALE_MS = 15000; // as shared/offline-queue.js

  /**
   * Rule 1. False when localStorage had no room.
   * @param {QueueEntry} entry
   */
  function put(entry) {
    try {
      localStorage.setItem(PREFIX + entry.id, JSON.stringify(entry));
      return true;
    } catch (e) {
      return false;
    }
  }

  /** @param {string} id */
  function drop(id) {
    try {
      localStorage.removeItem(PREFIX + id);
    } catch (e) {
      /* nothing to remove */
    }
  }

  /**
   * Every note, oldest first. One that cannot be read is removed: it never named a whole entry.
   * @returns {QueueEntry[]}
   */
  function all() {
    /** @type {QueueEntry[]} */
    const out = [];
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0) keys.push(k);
      }
      keys.forEach(function (k) {
        try {
          const e = JSON.parse(/** @type {string} */ (localStorage.getItem(k)));
          if (e && e.id && e.endpoint) out.push(e);
          else localStorage.removeItem(k);
        } catch (_) {
          localStorage.removeItem(k);
        }
      });
    } catch (e) {
      /* no storage: no notes */
    }
    return out.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  }

  /**
   * Whether no tab holds `which`'s lock: Web Locks where the browser has them (navigator.locks.query), else its lease
   * gone or stale.
   * @param {{ lock: string, lease: string }} which
   * @param {(free: boolean) => void} cb
   */
  function lockFree(which, cb) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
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

  return {
    PREFIX: PREFIX,
    OLD: OLD,
    NEW: NEW,
    put: put,
    drop: drop,
    all: all,
    lockFree: lockFree,
    readOld: readOld,
    dropOld: dropOld,
  };
})();
