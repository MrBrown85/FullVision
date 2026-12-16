// @ts-check
/* class-copies.js — the one doorway to the saved copies (docs/plans/class-copies-indexeddb-plan.md, "One doorway").

   A copy is a part of a class, or of the teacher's lists, that a load from the server brings back: scores, rubrics,
   the class list. The parts are COPIES in shared/storage-kinds.js. No other file reads, writes, removes or looks
   through a copy's key; tests/storage-kinds.test.js fails on one that does.

   The copies are kept by a backend. Today there is one, localStorage, with each part as one text under the key it has
   always had (gb-<part>-<class id>). `get`, `set`, `remove` and `has` answer at once, and `get` reads the browser's
   storage each time, because another tab writes there too. A backend that answers late keeps what it has read in
   memory, and `ready(cid)` is its promise that a class's copy is there; with localStorage it always is.

   `set` throws when the copy cannot be kept, as localStorage.setItem does. The data layer saves through _saveCopy
   (shared/data.js), which makes room, keeps the sync dot right and never opens a class from half a copy. */
import { BuildFlags } from './build-flags.js';
import { CACHED_CLASS_COPIES, CACHED_PARTS_NAME, COPIES, storageRowOf } from './storage-kinds.js';

/** What a backend answers. `cid` is the class's id; a teacher's part ('courses') has none.
 * @typedef {{
 *   get: (part: string, cid?: string | null) => string | null,
 *   set: (part: string, cid: string | null | undefined, text: string) => void,
 *   remove: (part: string, cid?: string | null) => void,
 *   classes: (part: string) => string[],
 *   removeClasses: (test: (cid: string) => boolean) => void,
 *   clear: () => void,
 *   ready: (cid: string) => Promise<void>,
 * }} CopiesBackend */

/** @type {Map<string, 'class' | 'teacher'>} */
const PARTS = new Map(COPIES.map(row => [row.part, row.of]));

/** The name a copy is kept under in localStorage, and is known by in the lists of copies that could not be saved
 * (_storageFullKeys, _copyKeysUnsaved). @param {string} part @param {string | null} [cid] */
function key(part, cid) {
  const of = PARTS.get(part);
  if (!of) throw new Error('Not a saved copy: ' + part);
  return 'gb-' + part + (of === 'class' || cid ? '-' + cid : '');
}

/** The copy a localStorage key is, or null. `cid` is '' for a teacher's part.
 * @param {string} name @returns {{ part: string, cid: string } | null} */
function partOf(name) {
  const row = storageRowOf(name);
  return row && row.part ? { part: row.part, cid: name.slice(row.part.length + 4) } : null;
}

/** Every copy in localStorage now, in its order there. */
function localList() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    const copy = name && partOf(name);
    if (copy) out.push({ name: /** @type {string} */ (name), ...copy });
  }
  return out;
}

/** A wipe never throws: what storage will not give up stays, as the callers' own sweeps of every key leave it.
 * @param {{ name: string }[]} copies */
function removeAll(copies) {
  try {
    copies.forEach(copy => localStorage.removeItem(copy.name));
  } catch (e) {
    console.warn('Could not clear saved class data:', e);
  }
}

/* The database the cache will live in (slice B). Slice A, one release ahead, only deletes it: every wipe, and a sweep at
   start-up when no class's bundle-meta names a store (in this build none does, so it always deletes), so a device
   later moved to a build that writes it never keeps student data past a sign-out. Quiet where IndexedDB is missing or
   throws. */
const DB = 'fv-class-copies';

/** Starts the delete; answers when it is done, fails or has waited 2 s on another tab that holds it open. */
function deleteDatabase() {
  return new Promise(resolve => {
    try {
      if (!globalThis.indexedDB) return resolve(undefined);
      const req = globalThis.indexedDB.deleteDatabase(DB);
      req.onsuccess = req.onerror = () => resolve(undefined);
      setTimeout(resolve, 2000);
    } catch (e) {
      resolve(undefined);
    }
  });
}

/** The start-up sweep: deletes the database unless some class's bundle-meta names a store. */
export function sweepDatabase() {
  try {
    for (const cid of ClassCopies.classes('bundle-meta')) {
      /** @type {any} */
      let meta = null;
      try {
        meta = JSON.parse(ClassCopies.get('bundle-meta', cid) || 'null');
      } catch (e) {
        /* unreadable names no store */
      }
      if (meta && meta.store) return Promise.resolve();
    }
  } catch (e) {
    /* storage unreadable: delete anyway */
  }
  return deleteDatabase();
}

/** @type {CopiesBackend} */
const inLocalStorage = {
  get: (part, cid) => localStorage.getItem(key(part, cid)),
  set: (part, cid, text) => localStorage.setItem(key(part, cid), text),
  remove: (part, cid) => localStorage.removeItem(key(part, cid)),
  classes: part =>
    localList()
      .filter(copy => copy.part === part && PARTS.get(part) === 'class')
      .map(copy => copy.cid),
  removeClasses: test => removeAll(localList().filter(copy => PARTS.get(copy.part) === 'class' && test(copy.cid))),
  clear: () => {
    removeAll(localList());
    deleteDatabase();
  },
  ready: () => Promise.resolve(),
};

/* The cache (slice B). With the classCopiesIdb build switch on, signed in for real (not Demo Mode), the 14 parts of a
   class that has a server id are kept in IndexedDB (shared/class-copies-idb.js) and never in localStorage: `get`,
   `set`, `remove` and `has` answer from memory, once `ready(cid)` has read the class. A class with no `store` in its
   bundle-meta has no copy. The old keys for the 14 parts are never read, written or removed through this route
   (`hasLocal`, `removeLocal` reach them, for the 14-day purge and quota eviction). The switch is read when the page
   starts signed in; off, every part is in localStorage as before. */
const CACHED = new Set(CACHED_CLASS_COPIES);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let cacheOn = false;
/** The cache's code is loaded when it is first needed (enable), not with every page that has this doorway: the login page
 * and the student page never use it. @type {typeof import('./class-copies-idb.js').ClassCache} */
let ClassCache = /** @type {any} */ (null);
/** @type {(cid: string) => void} */
let dropHeard = () => {};

/** @param {string | null | undefined} cid */
const cachedClass = cid => cacheOn && !!cid && UUID.test(cid);
/** @param {string} part @param {string | null | undefined} cid */
const routed = (part, cid) => cachedClass(cid) && CACHED.has(part);

/** The class's record in localStorage, which stays there: it answers at once, before IndexedDB opens. @param {string} cid
 * @returns {any} */
function metaOf(cid) {
  try {
    return JSON.parse(inLocalStorage.get('bundle-meta', cid) || 'null');
  } catch (e) {
    return null;
  }
}
/** @param {string} cid */
const namesStore = cid => !!(metaOf(cid) || {}).store;

/** The class's state exists, and reads the cache if its record names a store. @param {string} cid */
const ensure = cid => ClassCache.ready(cid, namesStore(cid));

/** @param {string} part @param {string} cid @returns {string | null} */
function cacheGet(part, cid) {
  const known = ClassCache.state(cid);
  if (!known && !namesStore(cid)) return null; // no copy yet: the class downloads
  const text = known ? ClassCache.get(part, cid) : undefined;
  if (text !== undefined) return text;
  // Cached, and not read yet: never the old key's stale value, and never an empty class.
  if (/** @type {any} */ (globalThis).__FV_COPIES_STRICT)
    throw new Error('The saved ' + part + ' is read before ready()');
  return null;
}

const backend = {
  /** @type {CopiesBackend['get']} */
  get: (part, cid) => (routed(part, cid) ? cacheGet(part, /** @type {string} */ (cid)) : inLocalStorage.get(part, cid)),
  /** @type {CopiesBackend['set']} */
  set: (part, cid, text) => {
    if (!routed(part, cid)) return inLocalStorage.set(part, cid, text);
    ensure(/** @type {string} */ (cid));
    ClassCache.set(part, /** @type {string} */ (cid), text); // never throws: a failed write drops the class's cache
  },
  /** The class's cache goes whole: a part alone is never left out of it. @type {CopiesBackend['remove']} */
  remove: (part, cid) => {
    if (!routed(part, cid)) return inLocalStorage.remove(part, cid);
    ClassCache.forget(/** @type {string} */ (cid));
  },
  /** The old keys are never read for a cached part. @type {CopiesBackend['classes']} */
  classes: part => (cacheOn && CACHED.has(part) ? [] : inLocalStorage.classes(part)),
  /** @type {CopiesBackend['removeClasses']} */
  removeClasses: test => {
    const held = cacheOn ? new Set([...ClassCache.classes(), ...inLocalStorage.classes('bundle-meta')]) : new Set();
    inLocalStorage.removeClasses(test);
    held.forEach(cid => {
      if (UUID.test(cid) && test(cid)) ClassCache.forget(cid);
    });
  },
  /** @type {CopiesBackend['clear']} */
  clear: () => {
    if (ClassCache) ClassCache.reset();
    inLocalStorage.clear();
  },
  /** @type {CopiesBackend['ready']} */
  ready: cid => (cachedClass(cid) ? ensure(cid) : Promise.resolve()),
};

export const ClassCopies = {
  key,
  partOf,
  get: backend.get,
  set: backend.set,
  remove: backend.remove,
  /** @param {string} part @param {string | null} [cid] */
  has: (part, cid) => backend.get(part, cid) !== null,
  /** The copy's value, or `fallback` when it is missing, null or unreadable.
   * @param {string} part @param {string | null} cid @param {any} fallback @returns {any} */
  parsed: (part, cid, fallback) => {
    try {
      const value = JSON.parse(backend.get(part, cid) || 'null');
      return value == null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  },
  /** Saves, and answers false instead of throwing when the browser will not keep it.
   * @param {string} part @param {string | null} cid @param {string} text */
  trySet: (part, cid, text) => {
    try {
      backend.set(part, cid, text);
      return true;
    } catch (e) {
      return false;
    }
  },
  /** The ids a part is saved for: classes('bundle-meta') is every class with a record. */
  classes: backend.classes,
  /** Every copy of the classes `test` says yes to. Values that are only here stay: they are not copies. */
  removeClasses: backend.removeClasses,
  /** Every copy on this device: sign-out, another teacher, Demo Mode. */
  clear: backend.clear,
  ready: backend.ready,
  /** Another tab changed this browser's storage: `heard` gets its storage event.
   * @param {(e: StorageEvent) => void} heard */
  onOtherTab: heard => window.addEventListener('storage', heard),

  /** Signed in for real (not Demo Mode): the 14 parts go to the cache when the build switch is on and the browser has
   * IndexedDB. Read once a page: a page that started off stays off. @param {boolean} signedIn */
  enable: async signedIn => {
    cacheOn = false;
    if (!signedIn || !globalThis.indexedDB || !BuildFlags.on('classCopiesIdb')) return false;
    ClassCache = (await import('./class-copies-idb.js')).ClassCache;
    ClassCache.wire(namesStore, cid => dropHeard(cid));
    cacheOn = true;
    return true;
  },
  /** This class's 14 parts are kept in the cache. @param {string | null | undefined} cid */
  cached: cid => cachedClass(cid),
  /** The class's record in localStorage names a store, so there may be a copy to read. */
  namesStore,
  /** A write that fails for lack of room turns the sync dot red only for a value kept only here (or one this app does
   * not know); a copy or a view setting is never red once the copies are in IndexedDB. @param {string} key */
  turnsDotRed: key => {
    const row = storageRowOf(key);
    return !cacheOn || !row || row.kind === 'only-here';
  },
  /** The old localStorage key of a part, read or removed only for the 14-day purge and quota eviction.
   * @param {string} part @param {string | null} [cid] */
  hasLocal: (part, cid) => inLocalStorage.get(part, cid) !== null,
  /** @param {string} part @param {string | null} [cid] */
  removeLocal: (part, cid) => inLocalStorage.remove(part, cid),
  /** The class's copy is whole and is the one its record names, for `owner`. @param {string} cid @param {string | null | undefined} owner */
  usable: (cid, owner) => {
    const meta = metaOf(cid);
    // A top-level owner or version is an older build's: its old keys may be newer than the cache.
    if (!cachedClass(cid) || !meta || meta.owner != null || meta.version != null) return false;
    return ClassCache.usable(cid, meta.store, owner);
  },
  /** The class's cache is thrown away: deleted, unlisted, or unused for 14 days. @param {string} cid */
  dropClass: cid => cacheOn && UUID.test(cid) && ClassCache.forget(cid),
  /** A download of the class begins, and ends in commit or abort (shared/data.js, _doInitData). @param {string} cid */
  beginDownload: cid => {
    if (!cachedClass(cid)) return;
    ensure(cid);
    ClassCache.begin(cid);
  },
  /** @param {string} cid */
  abortDownload: cid => ClassCache && ClassCache.abort(cid),
  /** The download finished: all 14 parts from `texts`, and `store` for the class's record; null when nothing was
   * committed, and then the record must hold no owner, version or store. @param {string} cid
   * @param {{ owner: string, version: number, texts: Record<string, string | undefined>, unsent: boolean }} what */
  commit: (cid, what) => (cachedClass(cid) ? ClassCache.commit(cid, what) : null),
  /** The class's cache was dropped (a write refused, the database gone): `heard` makes it unopenable.
   * @param {(cid: string) => void} heard */
  onDrop: heard => (dropHeard = heard),
  PARTS_NAME: CACHED_PARTS_NAME,
};

window.ClassCopies = ClassCopies;
sweepDatabase();
