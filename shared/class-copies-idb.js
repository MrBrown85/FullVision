// @ts-check
/* class-copies-idb.js — the saved class copies in IndexedDB (docs/plans/class-copies-indexeddb-plan.md, "The shape").

   The 14 parts a class download writes (CACHED_CLASS_COPIES) are kept here, not in localStorage, when the
   classCopiesIdb build switch is on. shared/class-copies.js routes to this file; nothing else reaches it.

   Database fv-class-copies, version 1: `part` (key [class id, part], the text) and `stamp` (key class id, value
   { owner, version }). A class's parts and stamp are read into memory once (`ready`); `get` answers from memory, `set`
   changes memory at once and queues one write for the part, sent when idle and on pagehide.

   It is a cache: a copy that is wrong, missing or unreadable is thrown away and the class is downloaded again. A
   download is begin, then commit or abort (the plan's "A download"): between begin and commit nothing is written, and
   commit takes every part's text from the caller, writing all 14 and the stamp in one transaction. A write that fails
   drops the class's cache and keeps its parts in memory, so the open class goes on working; the data layer is told
   (onDrop) to make the class unopenable. Nothing here throws to a caller, and nothing here touches the outbox. */
import { CACHED_CLASS_COPIES, CACHED_PARTS_NAME } from './storage-kinds.js';
import { Db, quiet, removeClass, tx, withDb } from './class-copies-db.js';

const IDLE_MS = 150;

/** @typedef {{ owner: string, version: number }} Stamp */
/** @typedef {{ owner: string, version: number, parts: string }} Store */
/** @typedef {{
 *   parts: Map<string, string>, stamp: Stamp | null, ready: boolean, readyP: Promise<void>, stored: boolean,
 *   dropped: boolean, corrupt: boolean, downloading: boolean, queued: Set<string>, timer: any,
 *   chain: Promise<unknown>,
 * }} ClassState */

/** @type {Map<string, ClassState>} */
const states = new Map();
/** @type {(cid: string) => void} */
let told = () => {};
/** @type {(cid: string) => boolean} the class's bundle-meta names a store */
let named = () => false;

Db.wire({
  pageHide: () => flushNow(),
  closed: () =>
    states.forEach(s => {
      s.queued.clear();
      clearTimeout(s.timer);
      s.timer = null;
    }),
  keeps: cid => named(cid) || states.has(cid),
});

/** @returns {ClassState} */
function newState() {
  return {
    parts: new Map(),
    stamp: null,
    ready: false,
    readyP: Promise.resolve(),
    stored: false,
    dropped: false,
    corrupt: false,
    downloading: false,
    queued: new Set(),
    timer: null,
    chain: Promise.resolve(),
  };
}

/** @param {string} cid */
function stateOf(cid) {
  let s = states.get(cid);
  if (!s) {
    s = newState();
    s.ready = true;
    states.set(cid, s);
  }
  return s;
}

/** The class's cache is dropped: its parts stay in memory and it is made unopenable (the data layer's onDrop). Nothing
 * is shown and nothing else is touched. `theirs`: another tab saved a newer copy, which stays. @param {string} cid
 * @param {boolean} [theirs] */
function drop(cid, theirs) {
  const s = states.get(cid);
  if (!s) return;
  s.dropped = true;
  s.stored = false;
  s.queued.clear();
  clearTimeout(s.timer);
  s.timer = null;
  quiet(() => told(cid));
  if (!Db.closed() && !theirs)
    withDb(d => tx(d, ['part', 'stamp'], 'readwrite', t => removeClass(t, cid))).catch(() => {});
}

/** The class's parts and stamp, in one read. @param {string} cid
 * @returns {Promise<{ parts: Map<string, string>, stamp: Stamp | null }>} */
function readClass(cid) {
  return withDb(
    d =>
      new Promise((resolve, reject) => {
        const t = d.transaction(['part', 'stamp'], 'readonly');
        /** @type {Map<string, string>} */
        const parts = new Map();
        /** @type {Stamp | null} */
        let stamp = null;
        CACHED_CLASS_COPIES.forEach(part => {
          const r = t.objectStore('part').get([cid, part]);
          r.onsuccess = () => {
            if (typeof r.result === 'string') parts.set(part, r.result);
          };
        });
        const r = t.objectStore('stamp').get(cid);
        r.onsuccess = () => (stamp = r.result || null);
        t.oncomplete = () => resolve({ parts, stamp });
        t.onabort = t.onerror = () => reject(t.error || new Error('The saved copy could not be read'));
      }),
  );
}

/** One write after another for a class. @param {string} cid @param {() => Promise<unknown>} job */
function chained(cid, job) {
  const s = stateOf(cid);
  s.chain = s.chain.then(job).catch(e => drop(cid, !!e && e.name === 'NewerCopy'));
}

/** Sends the part writes queued for `cid`. @param {string} cid */
function flushClass(cid) {
  const s = states.get(cid);
  if (!s) return;
  s.timer = null;
  if (!s.ready || !s.stored || s.dropped || s.downloading || !s.queued.size) return;
  const out = [...s.queued].map(part => /** @type {[string, string | undefined]} */ ([part, s.parts.get(part)]));
  s.queued.clear();
  chained(cid, () =>
    withDb(d =>
      tx(d, ['part'], 'readwrite', t =>
        out.forEach(([part, text]) => {
          if (typeof text === 'string') t.objectStore('part').put(text, [cid, part]);
        }),
      ),
    ),
  );
}

/** The page is going: what waits is written now, on the connection already open, and never reopens one. */
function flushNow() {
  const d = Db.current();
  if (!d) return;
  states.forEach((s, cid) => {
    if (!s.ready || !s.stored || s.dropped || s.downloading || !s.queued.size) return;
    quiet(() => {
      const t = d.transaction(['part'], 'readwrite');
      s.queued.forEach(part => {
        const text = s.parts.get(part);
        if (typeof text === 'string') t.objectStore('part').put(text, [cid, part]);
      });
      s.queued.clear();
    });
  });
}

/** The cache. Every method answers at once, and none throws. */
export const ClassCache = {
  /** The class's bundle-meta names a store: sweepOrphans asks, so a class downloading is never swept.
   * @param {(cid: string) => boolean} isNamed @param {(cid: string) => void} onDrop the class's cache dropped */
  wire(isNamed, onDrop) {
    named = isNamed;
    told = onDrop;
  },

  /** The class's parts and stamp are in memory. `stored`: its bundle-meta names a store, so there is something to
   * read; a class with none has no copy and is ready at once. @param {string} cid @param {boolean} stored */
  ready(cid, stored) {
    const had = states.get(cid);
    if (had) return had.readyP;
    const s = newState();
    states.set(cid, s);
    if (!stored) {
      s.ready = true;
      return s.readyP;
    }
    s.stored = true;
    s.readyP = readClass(cid).then(
      read => {
        read.parts.forEach((text, part) => {
          if (!s.parts.has(part)) s.parts.set(part, text); // a part set before the read finished is newer
        });
        s.stamp = read.stamp;
        s.corrupt = [...read.parts.values()].some(text => {
          try {
            JSON.parse(text);
            return false;
          } catch (e) {
            return true;
          }
        });
        s.ready = true;
        if (s.queued.size && !s.timer) s.timer = setTimeout(() => flushClass(cid), IDLE_MS); // set before the read ended
      },
      () => {
        s.ready = true;
        drop(cid); // would not open, was closed, or lost: the class downloads at its next opening
      },
    );
    return s.readyP;
  },

  /** @param {string} cid */
  state: cid => states.get(cid) || null,

  /** The text, or null when this class has none; undefined when it is cached and not read yet.
   * @param {string} part @param {string} cid */
  get(part, cid) {
    const s = states.get(cid);
    if (!s) return null;
    if (!s.ready && !s.parts.has(part)) return undefined;
    const text = s.parts.get(part);
    return text === undefined ? null : text;
  },

  /** @param {string} part @param {string} cid @param {string} text */
  set(part, cid, text) {
    const s = stateOf(cid);
    s.parts.set(part, text);
    if (s.downloading || !s.stored || s.dropped || Db.closed()) return; // memory only, until a download commits
    s.queued.add(part);
    if (!s.timer) s.timer = setTimeout(() => flushClass(cid), IDLE_MS);
  },

  /** A download of the class is starting. @param {string} cid */
  begin(cid) {
    stateOf(cid).downloading = true;
  },

  /** The download is over without a copy: skipped, failed, or done in another way. @param {string} cid */
  abort(cid) {
    const s = states.get(cid);
    if (s) s.downloading = false;
  },

  /** The download finished. Writes all 14 parts and the stamp in one transaction, from `texts`, which the caller
   * takes from what the download put in memory. Answers the class's `store`, or null when nothing is committed: no
   * begin, a part missing, unsent writes waiting, the class's cache dropped, or the database closed for good.
   * @param {string} cid @param {{ owner: string, version: number, texts: Record<string, string | undefined>, unsent: boolean }} what
   * @returns {Store | null} */
  commit(cid, what) {
    const s = states.get(cid);
    if (!s || !s.downloading) return null;
    s.downloading = false;
    if (what.unsent || s.dropped || Db.closed() || CACHED_CLASS_COPIES.some(p => typeof what.texts[p] !== 'string')) {
      s.stored = false; // memory only until a later download commits
      return null;
    }
    CACHED_CLASS_COPIES.forEach(p => s.parts.set(p, /** @type {string} */ (what.texts[p])));
    /** @type {Stamp} */
    const stamp = { owner: what.owner, version: what.version };
    s.stamp = stamp;
    s.corrupt = false;
    s.stored = true;
    s.queued.clear();
    clearTimeout(s.timer);
    s.timer = null;
    chained(cid, () =>
      withDb(
        d =>
          new Promise((resolve, reject) => {
            let lost = false;
            const t = d.transaction(['part', 'stamp'], 'readwrite');
            const r = t.objectStore('stamp').get(cid);
            r.onsuccess = () => {
              const had = r.result;
              // A download never replaces a stamp with an older version: the tab that loses downloads again.
              if (had && Number(had.version) > stamp.version) {
                lost = true;
                return;
              }
              CACHED_CLASS_COPIES.forEach(p => t.objectStore('part').put(s.parts.get(p), [cid, p]));
              t.objectStore('stamp').put(stamp, cid);
            };
            t.oncomplete = () => {
              if (!lost) return resolve(undefined);
              const e = new Error('A newer copy is saved');
              e.name = 'NewerCopy';
              reject(e);
            };
            t.onabort = t.onerror = () => reject(t.error || new Error('The saved copy could not be written'));
          }),
      ),
    );
    return { parts: CACHED_PARTS_NAME, owner: what.owner, version: what.version };
  },

  /** Is the class's copy whole and the one `store` names, for `owner`? `store` is bundle-meta's.
   * @param {string} cid @param {Store | undefined} store @param {string | null | undefined} owner */
  usable(cid, store, owner) {
    const s = states.get(cid);
    return !!(
      s &&
      s.ready &&
      !s.dropped &&
      !s.corrupt &&
      s.stamp &&
      store &&
      owner &&
      store.parts === CACHED_PARTS_NAME &&
      store.owner === owner &&
      s.stamp.owner === store.owner &&
      s.stamp.version === store.version &&
      CACHED_CLASS_COPIES.every(p => s.parts.has(p))
    );
  },

  /** The class's cache is gone for good (deleted, unlisted, unused 14 days): memory and records. @param {string} cid */
  forget(cid) {
    const s = states.get(cid);
    if (s) clearTimeout(s.timer);
    states.delete(cid);
    if (!Db.closed() && globalThis.indexedDB) {
      withDb(d => tx(d, ['part', 'stamp'], 'readwrite', t => removeClass(t, cid))).catch(() => {});
    }
  },

  /** Every wipe: memory is dropped and the connection closed; the caller deletes the database. */
  reset() {
    states.forEach(s => clearTimeout(s.timer));
    states.clear();
    Db.reset();
  },

  /** The ids of the classes held in memory. */
  classes: () => [...states.keys()],
};
