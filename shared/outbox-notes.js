// @ts-check
/* shared/outbox-notes.js — the outbox's notes in localStorage
 *
 * Notes (docs/plans/outbox-indexeddb-plan.md, "The note in localStorage"):
 * IndexedDB commits a few milliseconds after a write is asked, so a new entry
 * is first written to localStorage as fv-oq-j:<id>. Four rules:
 *   1. A new entry's note is written at once; with localStorage full it is
 *      skipped, and the entry still goes to IndexedDB.
 *   2. When the transaction that stores it commits, the note is removed; so
 *      it is when the write goes to localStorage's outbox instead (IndexedDB
 *      gave up on this page).
 *   3. Whoever deletes an entry also removes its note, when it asks for the
 *      delete, whether or not the entry's own write has committed: a device
 *      that refuses every commit still sends the entry, and a note left then
 *      would have the next page send it again. So a note that exists means
 *      its entry was never deleted. One that moves to the failed list keeps
 *      its note until the failed list's write commits (`moving`): the note is
 *      all a device refusing every commit has of it.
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

  /**
   * The ids of the new entries in `writes` (an add, or a take: a new entry in a place another left).
   * @param {OutboxWrite[]} writes
   * @returns {string[]}
   */
  function added(writes) {
    return writes
      .filter(w => w.store === 'q' && (w.op === 'add' || w.op === 'take'))
      .map(w => String(/** @type {QueueEntry} */ (w.entry).id));
  }

  /**
   * The ids of the entries `writes` puts in the failed list.
   * @param {OutboxWrite[]} writes
   * @returns {string[]}
   */
  function failed(writes) {
    return writes
      .filter(w => w.store === 'dead' && (w.op === 'add' || w.op === 'take' || w.op === 'put'))
      .map(w => String(/** @type {QueueEntry} */ (w.entry).id));
  }

  /**
   * Rules 1 and 3, before a transaction: each new entry's note is written (its id into `mine`, until its commit), and
   * a deleted or replaced entry's removed, even if its own add has not committed; not one this same transaction adds
   * again (an entry that moves is deleted and added), nor one whose move to the failed list has not committed (in
   * `moving`, until it does).
   * @param {OutboxWrite[]} writes
   * @param {Set<string>} mine
   * @param {Set<string>} moving
   */
  function before(writes, mine, moving) {
    const again = new Set(added(writes));
    failed(writes).forEach(id => moving.add(id));
    writes.forEach(w => {
      if (w.store !== 'q') return;
      const gone = w.op === 'del' || (w.op === 'take' && w.expect) ? /** @type {QueueEntry} */ (w.expect) : null;
      if (gone && !again.has(String(gone.id)) && !moving.has(String(gone.id))) {
        mine.delete(String(gone.id));
        drop(String(gone.id));
      }
      if (w.op === 'add' || w.op === 'take') {
        const e = /** @type {QueueEntry} */ (w.entry);
        if (put(e)) mine.add(String(e.id));
      }
    });
  }

  /**
   * Rules 2 and 3: the writes are kept (committed, or handed to localStorage's outbox), so their new entries' notes go,
   * and those of entries they put in the failed list.
   * @param {OutboxWrite[]} writes
   * @param {Set<string>} mine
   * @param {Set<string>} moving
   */
  function kept(writes, mine, moving) {
    added(writes).forEach(id => {
      mine.delete(id);
      drop(id);
    });
    failed(writes).forEach(id => {
      if (!moving.delete(id)) return;
      mine.delete(id);
      drop(id);
    });
  }

  return { PREFIX: PREFIX, put: put, drop: drop, all: all, before: before, kept: kept };
})();
