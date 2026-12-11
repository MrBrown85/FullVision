// @ts-check
/* shared/outbox-notes.js — the outbox's notes in localStorage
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
 */
export const OutboxNotes = (function () {
  'use strict';

  const PREFIX = 'fv-oq-j:';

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

  return { PREFIX: PREFIX, put: put, drop: drop, all: all };
})();
