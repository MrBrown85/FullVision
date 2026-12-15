// @ts-check
/* shared/outbox-store.js — where the outbox keeps its entries (window.OutboxStore)
 *
 * shared/offline-queue.js keeps the queue and its failed list in memory (the
 * mirror, shared/outbox-mirror.js) and hands every change to a store as small
 * writes (docs/plans/outbox-indexeddb-plan.md, "The shape").
 *
 * open() picks the store: IndexedDB (shared/outbox-idb-store.js) when the
 * build switch outboxIdb is on and the browser has it, else localStorage. A
 * device can turn the switch off ('fv-build-outboxIdb' is '0'); its pages
 * then use localStorage, after moving back anything an earlier page left in
 * IndexedDB.
 *
 * A store, from open():
 *   load(cb, list)    cb(part): { entries, last_flush_at } (list 'q'),
 *                     { dead } (list 'dead') or all three. The lists are the
 *                     caller's own; `text` is the value as stored, for the
 *                     mirror (localStorage only; it reads one list again).
 *   apply(writes, cb) one transaction. cb({ lost, error }): `lost` names each
 *                     write not applied, with what the store holds in its place.
 *   onChange(fn)      writes another tab applied (IndexedDB).
 *   whenReady(cb)     loaded, with the old outbox taken in or moved back.
 *   adopt(cb)         takes the old outbox in, when it may (IndexedDB).
 *   clear()
 *   kind, sync        'local' answers at once (sync); 'idb' after its commit.
 *   unread            IndexedDB may hold saves this page cannot read (see outbox-idb-store.js and moveBack).
 *
 * Writes. `store` is 'q' (the queue), 'dead' (the failed list) or 'meta'.
 * `name` points at an entry of the list as this tab last saw it: its id, or
 * for a later entry with the same id, the id, NUL and which one (1, 2...).
 * Only an outbox a build before Dec 10 wrote can hold one id twice; the
 * IndexedDB store never does (the old outbox is taken in without the later
 * one, which went as one with the first).
 *   { store, op: 'put', name, entry, expect }  that place now holds `entry`
 *   { store, op: 'take', name, entry, expect } a new entry at that place, if it
 *                     still holds `expect`; else at the end. Never lost for
 *                     that: a new entry is never refused because another
 *                     entry changed (the second review of slice 1)
 *   { store, op: 'del', name, expect }
 *   { store, op: 'add', entry }                 at the end of the list
 *   { store, op: 'save' }                       saved even if nothing changed
 *   { store: 'meta', last_flush_at }
 *   Compare-and-set: a put or delete is applied only if its place still holds
 *   `expect` (the entry as this tab last saw it). Otherwise it is lost:
 *   nothing is overwritten, and the answer says what is there. An add or take
 *   is lost only when its id is stored already (IndexedDB).
 *
 * localStorage: fv-sync-queue-v1 ({ entries, last_flush_at }) and
 *   fv-sync-dead-letter-v1 (the failed list), in today's format. Each list a
 *   write names is written back whole, as one setItem, even when unchanged,
 *   as every save did before the store. Tabs share the two values and are not
 *   told of each other's writes, so this store compares with the values as
 *   this tab last read them, and the mirror reads them again before every
 *   read, as each read did before. localStorage has no transaction across
 *   tabs, so two tabs on it can still lose a write between one's read and its
 *   write (tests/outbox-no-lost-writes.test.js runs both faults on each store).
 */
import { BuildFlags } from './build-flags.js';
import { idbStore } from './outbox-idb-store.js';
import { OutboxOld } from './outbox-old.js';

export const OutboxStore = (function () {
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
   * For each entry of `after`, the place in `before` it stays in, or -1 for a new one. Entries keep their order, so
   * places only rise: an entry with the same id earlier than the last place kept is new (deleted and added).
   * @param {QueueEntry[]} before
   * @param {QueueEntry[]} after
   * @returns {number[]}
   */
  function places(before, after) {
    /** @type {Map<string, number[]>} */
    const byId = new Map();
    before.forEach(function (entry, i) {
      const id = String(entry.id);
      byId.set(id, (byId.get(id) || []).concat(i));
    });
    let last = -1;
    return after.map(function (entry) {
      const at = (byId.get(String(entry.id)) || []).find(function (i) {
        return i > last;
      });
      if (at === undefined) return -1;
      last = at;
      return at;
    });
  }

  /**
   * The writes that turn `before` (the list as this tab last saw it) into exactly `after`, in its order. An entry keeps
   * its place; a new one takes a free place between the entries around it (a coalesced write, its old one's); once one
   * has none, it and every entry after it go to the end, so the stored order is always the one asked for. A new entry
   * in a free place is a take, not a put: the entry that left it is not the new one's to compare with. The deletes come
   * first: an entry that moves is deleted and added, and IndexedDB refuses an add under an id it still holds.
   * @param {'q' | 'dead'} store
   * @param {QueueEntry[]} before
   * @param {QueueEntry[]} after
   * @returns {OutboxWrite[]}
   */
  function diff(store, before, after) {
    const was = names(before);
    const kept = places(before, after);
    /** @type {Set<number>} */
    const used = new Set();
    /** @type {OutboxWrite[]} */
    const writes = [];
    let last = -1;
    let atEnd = false;
    after.forEach(function (entry, i) {
      const json = JSON.stringify(entry);
      let at = atEnd ? -1 : kept[i];
      if (at < 0 && !atEnd) {
        const next = kept.slice(i + 1).find(p => p >= 0);
        if (last + 1 < (next === undefined ? before.length : next)) at = last + 1;
        else atEnd = true;
      }
      if (at < 0) return void writes.push({ store: store, op: 'add', entry: JSON.parse(json) });
      used.add(at);
      last = at;
      // A new entry in a place another left is a take: if that place changed meanwhile, it goes to the end instead.
      if (kept[i] < 0)
        writes.push({ store: store, op: 'take', name: was[at], entry: JSON.parse(json), expect: before[at] });
      else if (json !== JSON.stringify(before[at]))
        writes.push({ store: store, op: 'put', name: was[at], entry: JSON.parse(json), expect: before[at] });
    });
    /** @type {OutboxWrite[]} */
    const dels = [];
    before.forEach(function (entry, i) {
      if (!used.has(i)) dels.push({ store: store, op: 'del', name: was[i], expect: entry });
    });
    return dels.concat(writes, [{ store: store, op: 'save' }]);
  }

  /**
   * `list` with the writes for `store` applied. Without `told`, each put and delete is compared with `list` first, and
   * one that does not match is left out and reported in `lost` (the store's own check). With `told` (the store's
   * answer), the writes it names are left out and their place takes what the store holds (the mirror's update).
   * @param {QueueEntry[]} list
   * @param {OutboxWrite[]} writes
   * @param {'q' | 'dead'} store
   * @param {OutboxLost[]} [told]
   * @returns {{ list: QueueEntry[], lost: OutboxLost[] }}
   */
  function applied(list, writes, store, told) {
    const at = new Map(names(list).map((name, i) => [name, i]));
    const held = new Map((told || []).map(l => [l.name, l.stored]));
    /** @type {Array<QueueEntry | null>} */
    const out = list.slice();
    /** @type {QueueEntry[]} */
    const added = [];
    /** @type {OutboxLost[]} */
    const lost = [];
    writes.forEach(function (w) {
      if (w.store !== store) return;
      if (w.op === 'add') return void added.push(/** @type {QueueEntry} */ (w.entry));
      if (w.op !== 'put' && w.op !== 'del' && w.op !== 'take') return;
      const name = /** @type {string} */ (w.name); // a put, take or delete always names its place
      const i = at.get(name);
      const stored = i === undefined ? null : list[i];
      // A take is never lost on localStorage: in its place if that place still holds what it expects, else at the end.
      if (w.op === 'take') {
        if (i !== undefined && JSON.stringify(stored) === JSON.stringify(w.expect)) out[i] = w.entry || null;
        else added.push(/** @type {QueueEntry} */ (w.entry));
        return;
      }
      let next = w.op === 'put' ? /** @type {QueueEntry} */ (w.entry) : null;
      if (told ? held.has(name) : JSON.stringify(stored) !== JSON.stringify(w.expect)) {
        const id = String(/** @type {QueueEntry} */ (w.entry || w.expect).id);
        if (!told) return void lost.push({ name: name, id: id, stored: stored });
        next = held.get(name) || null;
      }
      if (i !== undefined) out[i] = next;
      else if (next) added.push(next);
    });
    const left = /** @type {QueueEntry[]} */ (out.filter(Boolean));
    return { list: left.concat(added), lost: lost };
  }

  /**
   * The queue's value from its text; a missing or unreadable one is empty.
   * @param {string | null} text
   * @returns {QueueFile}
   */
  function queueOf(text) {
    const obj = text ? JSON.parse(text) : null;
    return obj && Array.isArray(obj.entries) ? obj : { entries: [], last_flush_at: null };
  }

  /**
   * @param {string | null} text
   * @returns {QueueEntry[]}
   */
  function deadOf(text) {
    const arr = text ? JSON.parse(text) : null;
    return Array.isArray(arr) ? arr : [];
  }

  /**
   * One value, parsed once, with its text: null when it is missing or unreadable (removed, as before).
   * @param {'q' | 'dead'} list
   * @returns {{ text: string | null, value: any }}
   */
  function readText(list) {
    const parse = list === 'q' ? queueOf : deadOf;
    try {
      const text = localStorage.getItem(KEYS[list]);
      return { text: text, value: parse(text) };
    } catch (e) {
      console.warn(
        list === 'q' ? '[v2Queue] read parse failed, resetting:' : '[v2Queue] dead-letter parse failed, resetting:',
        e,
      );
      try {
        localStorage.removeItem(KEYS[list]);
      } catch (_) {}
      return { text: null, value: parse(null) };
    }
  }

  /**
   * The value with its writes applied, written back; `error` when it could not be.
   * @param {'q' | 'dead'} list
   * @param {string | null} text the value as this tab last read or wrote it
   * @param {OutboxWrite[]} writes
   * @returns {{ text: string | null, lost: OutboxLost[], error?: unknown }}
   */
  function writeList(list, text, writes) {
    /** @type {any} */
    let value;
    let r;
    if (list === 'q') {
      const queue = queueOf(text);
      r = applied(queue.entries, writes, 'q');
      // A copy whose keys keep their order: the value is written as before, byte for byte.
      value = Object.assign({}, queue, { entries: r.list });
      writes.forEach(w => {
        if (w.store === 'meta') value.last_flush_at = w.last_flush_at;
      });
    } else {
      r = applied(deadOf(text), writes, 'dead');
      value = r.list;
    }
    const next = JSON.stringify(value);
    if (list === 'q' && next.length > MAX_BYTES)
      return { text: text, lost: [], error: new Error('queue over size cap') };
    try {
      localStorage.setItem(KEYS[list], next);
    } catch (e) {
      console.warn(list === 'q' ? '[v2Queue] write failed (storage full?):' : '[v2Queue] dead-letter write failed:', e);
      return { text: text, lost: [], error: e };
    }
    return { text: next, lost: r.lost };
  }

  /**
   * whenReady for a store: at once, or once `first` has called back. `then` hears what `first` said before anyone waits.
   * @param {((cb: (left?: boolean) => void) => void) | undefined} first
   * @param {(left: boolean) => void} then
   * @returns {(cb: () => void) => void}
   */
  function readiness(first, then) {
    let ready = !first;
    /** @type {Array<() => void>} */
    let waiting = [];
    if (first)
      first(function (left) {
        then(!!left);
        ready = true;
        const run = waiting;
        waiting = [];
        run.forEach(fn => fn());
      });
    return cb => (ready ? cb() : void waiting.push(cb));
  }

  /**
   * The localStorage store's two values removed, and the text it held of them.
   * @param {{ q: string | null, dead: string | null }} held
   */
  function clearLocal(held) {
    for (const list of /** @type {Array<'q' | 'dead'>} */ (['q', 'dead'])) {
      try {
        localStorage.removeItem(KEYS[list]);
      } catch (_) {}
      held[list] = null;
    }
  }

  /* The store on localStorage (see the header). It keeps each value's text as this tab last read or wrote it, and
     parses it only when a write needs it, so a read costs one parse, as before. `first`: what must happen before it is
     ready (the switch is off: moving back what IndexedDB holds); `unread` when it says IndexedDB may still hold saves. */
  /**
   * @param {(cb: (left?: boolean) => void) => void} [first]
   * @returns {OutboxBackend}
   */
  function localStore(first) {
    /** @type {{ q: string | null, dead: string | null }} */
    const held = { q: null, dead: null };
    /** @type {OutboxBackend} */
    const store = {
      kind: 'local',
      sync: true,
      unread: false,
      whenReady: cb => whenReady(cb),
      adopt: cb => cb && cb(false), // this store is the old outbox
      load: function (cb, list) {
        /** @type {OutboxContents} */
        const part = {};
        if (list !== 'dead') {
          const read = readText('q');
          held.q = read.text;
          part.entries = read.value.entries;
          part.last_flush_at = read.value.last_flush_at;
        }
        if (list !== 'q') {
          const read = readText('dead');
          held.dead = read.text;
          part.dead = read.value;
        }
        part.text = { q: held.q, dead: held.dead };
        cb(part);
      },
      apply: function (writes, cb) {
        /** @type {OutboxLost[]} */
        const lost = [];
        const stores = writes.map(w => (w.store === 'meta' ? 'q' : w.store));
        for (const list of /** @type {Array<'q' | 'dead'>} */ (['q', 'dead'])) {
          if (stores.indexOf(list) < 0) continue;
          const r = writeList(list, held[list], writes);
          if (r.error) return cb({ lost: lost, error: r.error });
          held[list] = r.text;
          lost.push.apply(lost, r.lost);
        }
        cb({ lost: lost, error: null });
      },
      onChange: () => {}, // no tab is told of another's writes on localStorage: the mirror reads again instead
      clear: () => clearLocal(held),
    };
    const whenReady = readiness(first, left => (store.unread = left)); // `first` may answer at once
    return store;
  }

  /**
   * The store for one tab (each loaded copy of the queue: a unit test's "tab" gets its own). IndexedDB when the switch
   * is on and the browser has it; localStorage otherwise, after moving back anything left in IndexedDB.
   * @returns {OutboxBackend}
   */
  function open() {
    const store = early;
    early = null;
    if (store) return store;
    const idb = !!globalThis.indexedDB;
    if (idb && BuildFlags.on('outboxIdb')) return idbStore(() => localStore());
    return localStore(idb ? done => OutboxOld.moveBack((moved, left) => done(left)) : undefined);
  }

  // A page with the outbox opens its IndexedDB store as this file loads, and shared/offline-queue.js, which loads near
  // the end, takes it. On the phone and the desktop this file is an early one (scripts/modules/entry-page.mjs EARLY),
  // which the guard starts: the database opens as soon as this file, its five imports and the guard have arrived. On a
  // bandwidth-limited cold load that is still near the end (Fast 3G: 34.4 s, as every file); the request order is
  // left for Vite (docs/plans/es-modules-plan.md, "Early files"). Where a page has no early list it opens once every
  // file has arrived.
  /** @type {OutboxBackend | null} */
  let early = globalThis.indexedDB && BuildFlags.on('outboxIdb') ? idbStore(() => localStore()) : null;

  return {
    open: open,
    diff: diff,
    applied: applied,
    queueOf: queueOf,
    deadOf: deadOf,
  };
})();

window.OutboxStore = OutboxStore; // bridge until the classic files that read it import it
