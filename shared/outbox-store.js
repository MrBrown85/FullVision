// @ts-check
/* shared/outbox-store.js — where the outbox keeps its entries (window.OutboxStore)
 *
 * shared/offline-queue.js keeps the queue and its failed list in memory (the
 * mirror, below) and hands every change to a store as small writes
 * (docs/plans/outbox-indexeddb-plan.md, "The shape"). This is slice 1 of that
 * plan: the seam, and the store that keeps today's localStorage values.
 * Nothing a teacher or a test sees changes.
 *
 * A store, from open():
 *   load(cb, list)    cb({ entries, last_flush_at, dead }), at once. With
 *                     list 'q' only the queue's two, with 'dead' only dead.
 *   apply(writes, cb) one transaction. cb({ lost, error }): `lost` names each
 *                     write not applied, with what the store holds in its place.
 *   onChange(fn)      writes another tab applied.
 *   clear()
 *
 * Writes. `store` is 'q' (the queue), 'dead' (the failed list) or 'meta':
 *   { store, op: 'put', id, entry, expect, replaces? }
 *   { store, op: 'del', id, expect }
 *   { store, op: 'save' }            the list is saved even if nothing in it changed
 *   { store: 'meta', last_flush_at }
 *   Compare-and-set: a put or delete is applied only if the store still holds
 *   `expect` (the entry as this tab last saw it; null for a new one) where it
 *   points. Otherwise it is lost: nothing is overwritten, and the answer says
 *   what is there. A new entry that takes an old one's place (coalescing)
 *   names it in `replaces` and expects it.
 *   `id` is the entry's id. One id can be in a list twice (a second save of a
 *   record whose create has not landed reuses the create's id): the second is
 *   named id, NUL, 1, and so on.
 *
 * localStorage: today's values, fv-sync-queue-v1 ({ entries, last_flush_at })
 *   and fv-sync-dead-letter-v1 (the failed list), in today's format. Each list
 *   a write names is written back whole, as one setItem; a save of an
 *   unchanged list writes it too, as every save did before the store. Tabs
 *   share the two values and are not told of each other's writes, so this
 *   store compares with the values as this tab last read them, and the mirror
 *   reads them again before every read, as each read did before. Two tabs
 *   behave exactly as they did, the fault in tests/outbox-no-lost-writes.test.js
 *   included: localStorage has no transaction across tabs. IndexedDB's
 *   transactions (slice 2) remove it, and its onChange tells each tab, so its
 *   mirror needs no reread.
 */
(function () {
  'use strict';

  const KEYS = { q: 'fv-sync-queue-v1', dead: 'fv-sync-dead-letter-v1' };
  // localStorage has about 5 MB in all: a queue bigger than this is refused (enqueue answers storage_full).
  const MAX_BYTES = 5 * 1024 * 1024;

  /**
   * Each entry's name in writes (see Writes, above).
   * @param {QueueEntry[]} entries
   * @returns {string[]}
   */
  function names(entries) {
    /** @type {Map<string, number>} */
    const seen = new Map();
    return entries.map(function (entry) {
      const id = String(entry.id);
      const n = seen.get(id) || 0;
      seen.set(id, n + 1);
      return n ? id + '\u0000' + n : id;
    });
  }

  /**
   * @param {unknown} a
   * @param {unknown} b
   */
  function same(a, b) {
    return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  }

  /**
   * The writes that turn `before` (the list as this tab last saw it) into `after`, entry by entry by name. An entry keeps
   * its place; a new one where an old one went takes its place; any other new one goes last. Each written entry is a
   * copy, so the caller can go on changing its own.
   * @param {'q' | 'dead'} store
   * @param {QueueEntry[]} before
   * @param {QueueEntry[]} after
   * @returns {OutboxWrite[]}
   */
  function diff(store, before, after) {
    const was = names(before);
    const now = names(after);
    const at = new Map(
      was.map(function (name, i) {
        return [name, i];
      }),
    );
    const kept = new Set(
      now.filter(function (name) {
        return at.has(name);
      }),
    );
    /** @type {Set<number>} */
    const taken = new Set(); // places in `before` a new entry took
    /** @type {OutboxWrite[]} */
    const writes = [];
    let last = -1; // the place in `before` of the entry before this one
    after.forEach(function (entry, i) {
      const json = JSON.stringify(entry);
      const old = at.get(now[i]);
      if (old !== undefined) {
        last = old;
        if (json !== JSON.stringify(before[old]))
          writes.push({ store: store, op: 'put', id: now[i], entry: JSON.parse(json), expect: before[old] });
        return;
      }
      /** @type {OutboxWrite} */
      const put = { store: store, op: 'put', id: now[i], entry: JSON.parse(json), expect: null };
      const next = last + 1;
      if (next < was.length && !kept.has(was[next]) && !taken.has(next)) {
        taken.add(next);
        last = next;
        put.replaces = was[next];
        put.expect = before[next];
      }
      writes.push(put);
    });
    was.forEach(function (name, i) {
      if (!kept.has(name) && !taken.has(i)) writes.push({ store: store, op: 'del', id: name, expect: before[i] });
    });
    writes.push({ store: store, op: 'save' });
    return writes;
  }

  /**
   * `list` with the puts and deletes for `store` applied in order. Without `told`, each is compared with `list` first,
   * and one that does not match is left out and reported in `lost` (the store's own check). With `told` (the store's
   * answer), the writes it names are left out and their place takes what the store holds (the mirror's update).
   * @param {QueueEntry[]} list
   * @param {OutboxWrite[]} writes
   * @param {'q' | 'dead'} store
   * @param {OutboxLost[]} [told]
   * @returns {{ list: QueueEntry[], lost: OutboxLost[] }}
   */
  function applied(list, writes, store, told) {
    const at = new Map(
      names(list).map(function (name, i) {
        return [name, i];
      }),
    );
    const held = new Map(
      (told || []).map(function (l) {
        return [l.id, l.stored];
      }),
    );
    /** @type {Array<QueueEntry | null>} */
    const out = list.slice();
    /** @type {QueueEntry[]} */
    const added = [];
    /** @type {OutboxLost[]} */
    const lost = [];
    writes.forEach(function (w) {
      if (w.store !== store || (w.op !== 'put' && w.op !== 'del')) return;
      const id = /** @type {string} */ (w.id); // a put or delete always names its entry
      const i = at.get(w.replaces || id);
      const stored = i === undefined ? null : list[i];
      let next = w.op === 'put' ? /** @type {QueueEntry} */ (w.entry) : null;
      if (told ? held.has(id) : !same(stored, w.expect)) {
        if (!told) return void lost.push({ id: id, stored: stored });
        next = held.get(id) || null;
      }
      if (i !== undefined) out[i] = next;
      else if (next) added.push(next);
    });
    const left = /** @type {QueueEntry[]} */ (out.filter(Boolean));
    return { list: left.concat(added), lost: lost };
  }

  /** @returns {QueueFile} */
  function emptyQueue() {
    return { entries: [], last_flush_at: null };
  }

  /** @returns {QueueFile} */
  function readQueue() {
    try {
      const raw = localStorage.getItem(KEYS.q);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && Array.isArray(obj.entries) ? obj : emptyQueue();
    } catch (e) {
      console.warn('[v2Queue] read parse failed, resetting:', e);
      try {
        localStorage.removeItem(KEYS.q);
      } catch (_) {}
      return emptyQueue();
    }
  }

  /** @returns {QueueEntry[]} */
  function readDead() {
    try {
      const raw = localStorage.getItem(KEYS.dead);
      const arr = raw ? JSON.parse(raw) : null;
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      console.warn('[v2Queue] dead-letter parse failed, resetting:', e);
      try {
        localStorage.removeItem(KEYS.dead);
      } catch (_) {}
      return [];
    }
  }

  /**
   * The queue's value with its writes applied, written back; `error` when it could not be.
   * @param {QueueFile} queue
   * @param {OutboxWrite[]} writes
   * @returns {{ value: QueueFile, lost: OutboxLost[], error?: unknown }}
   */
  function writeQueue(queue, writes) {
    const r = applied(queue.entries, writes, 'q');
    // A copy whose keys keep their order: the value is written as before, byte for byte.
    const value = Object.assign({}, queue, { entries: r.list });
    writes.forEach(function (w) {
      if (w.store === 'meta') value.last_flush_at = /** @type {string | null} */ (w.last_flush_at);
    });
    const text = JSON.stringify(value);
    if (text.length > MAX_BYTES) return { value: queue, lost: [], error: new Error('queue over size cap') };
    try {
      localStorage.setItem(KEYS.q, text);
    } catch (e) {
      console.warn('[v2Queue] write failed (storage full?):', e);
      return { value: queue, lost: [], error: e };
    }
    return { value: value, lost: r.lost };
  }

  /**
   * @param {QueueEntry[]} dead
   * @param {OutboxWrite[]} writes
   * @returns {{ value: QueueEntry[], lost: OutboxLost[], error?: unknown }}
   */
  function writeDead(dead, writes) {
    const r = applied(dead, writes, 'dead');
    try {
      localStorage.setItem(KEYS.dead, JSON.stringify(r.list));
    } catch (e) {
      console.warn('[v2Queue] dead-letter write failed:', e);
      return { value: dead, lost: [], error: e };
    }
    return { value: r.list, lost: r.lost };
  }

  /* The store on localStorage (see the header). */
  /** @returns {OutboxBackend} */
  function localStore() {
    // The two values as this tab last read or wrote them.
    const held = { queue: emptyQueue(), dead: /** @type {QueueEntry[]} */ ([]) };
    return {
      load: function (cb, list) {
        /** @type {OutboxContents} */
        const part = {};
        if (list !== 'dead') {
          held.queue = readQueue();
          part.entries = held.queue.entries;
          part.last_flush_at = held.queue.last_flush_at;
        }
        if (list !== 'q') part.dead = held.dead = readDead();
        cb(part);
      },
      apply: function (writes, cb) {
        /** @type {OutboxLost[]} */
        const lost = [];
        const stores = writes.map(function (w) {
          return w.store;
        });
        if (stores.indexOf('q') >= 0 || stores.indexOf('meta') >= 0) {
          const r = writeQueue(held.queue, writes);
          if (r.error) return cb({ lost: lost, error: r.error });
          held.queue = r.value;
          lost.push.apply(lost, r.lost);
        }
        if (stores.indexOf('dead') >= 0) {
          const r = writeDead(held.dead, writes);
          if (r.error) return cb({ lost: lost, error: r.error });
          held.dead = r.value;
          lost.push.apply(lost, r.lost);
        }
        cb({ lost: lost, error: null });
      },
      // Never called here: no tab is told of another's writes on localStorage, so the mirror reads again instead.
      onChange: function () {},
      clear: function () {
        try {
          localStorage.removeItem(KEYS.q);
        } catch (_) {}
        try {
          localStorage.removeItem(KEYS.dead);
        } catch (_) {}
        held.queue = emptyQueue();
        held.dead = [];
      },
    };
  }

  /**
   * Hands the store the writes that turn the mirror's list into `after`, and takes its answer into the mirror: what
   * was applied, and for a write that was not, what the store holds.
   * @param {OutboxCopy} copy
   * @param {OutboxBackend} store
   * @param {'q' | 'dead'} list
   * @param {QueueEntry[]} after
   * @param {string | null | undefined} flushedAt
   * @returns {OutboxAnswer}
   */
  function save(copy, store, list, after, flushedAt) {
    const before = list === 'q' ? copy.entries : copy.dead;
    const writes = diff(list, before, after);
    const meta = list === 'q' && flushedAt !== copy.lastFlushAt;
    if (meta) writes.push({ store: 'meta', last_flush_at: flushedAt });
    /** @type {OutboxAnswer} */
    let answer = { lost: [], error: null };
    store.apply(writes, function (a) {
      answer = a; // localStorage answers at once
    });
    if (answer.error) return answer;
    const now = applied(before, writes, list, answer.lost).list;
    if (list === 'dead') copy.dead = now;
    else copy.entries = now;
    if (meta) copy.lastFlushAt = flushedAt;
    return answer;
  }

  /**
   * The tab's copy of a store's lists (the mirror). Reads hand out copies, so a caller can change what it read and give
   * it to save(), which sends the store the difference. A write the store did not apply puts what the store holds into
   * the mirror, and onLost runs so the queue can look again.
   * @param {OutboxBackend} store
   * @param {() => void} onLost
   * @returns {OutboxMirror}
   */
  function mirror(store, onLost) {
    /** @type {OutboxCopy} */
    const copy = { entries: [], lastFlushAt: null, dead: [] };

    /** @param {'q' | 'dead'} list */
    function load(list) {
      // Read again each time: on localStorage this is how a tab sees another tab's writes (see the header).
      store.load(function (part) {
        if (part.entries) copy.entries = part.entries;
        if (list === 'q') copy.lastFlushAt = part.last_flush_at;
        if (part.dead) copy.dead = part.dead;
      }, list);
    }

    return {
      queue: function () {
        load('q');
        const entries = JSON.parse(JSON.stringify(copy.entries));
        return { entries: entries, last_flush_at: /** @type {string | null} */ (copy.lastFlushAt) };
      },
      failed: function () {
        load('dead');
        return JSON.parse(JSON.stringify(copy.dead));
      },
      save: function (list, after, flushedAt) {
        const answer = save(copy, store, list, after, flushedAt);
        if (answer.lost.length) onLost();
        return answer;
      },
      clear: function () {
        store.clear();
        copy.entries = [];
        copy.lastFlushAt = null;
        copy.dead = [];
      },
    };
  }

  window.OutboxStore = {
    // The localStorage store. IndexedDB comes in slice 2 of docs/plans/outbox-indexeddb-plan.md.
    open: localStore,
    mirror: mirror,
    diff: diff,
  };
})();
