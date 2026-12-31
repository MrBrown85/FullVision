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
import { CACHED_CLASS_COPIES, COPIES, storageRowOf } from './storage-kinds.ts';

/** What a backend answers. `cid` is the class's id; a teacher's part ('courses') has none.
 */
export type CopiesBackend = {
  get: (part: string, cid?: string | null) => string | null;
  set: (part: string, cid: string | null | undefined, text: string) => void;
  remove: (part: string, cid?: string | null) => void;
  classes: (part: string) => string[];
  removeClasses: (test: (cid: string) => boolean) => void;
  clear: () => void;
  ready: (cid: string) => Promise<void>;
};

const PARTS: Map<string, 'class' | 'teacher'> = new Map(COPIES.map(row => [row.part, row.of]));

/** The name a copy is kept under in localStorage, and is known by in the lists of copies that could not be saved
 * (_storageFullKeys, _copyKeysUnsaved). */
function key(part: string, cid: string | null | undefined) {
  const of = PARTS.get(part);
  if (!of) throw new Error('Not a saved copy: ' + part);
  return 'gb-' + part + (of === 'class' || cid ? '-' + cid : '');
}

/** The copy a localStorage key is, or null. `cid` is '' for a teacher's part.
 **/
function partOf(name: string): { part: string; cid: string } | null {
  const row = storageRowOf(name);
  return row && row.part ? { part: row.part, cid: name.slice(row.part.length + 4) } : null;
}

/** Every copy in localStorage now, in its order there. */
function localList() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    const copy = name && partOf(name);
    if (copy) out.push({ name: name as string, ...copy });
  }
  return out;
}

/** A wipe never throws: what storage will not give up stays, as the callers' own sweeps of every key leave it.
 **/
function removeAll(copies: { name: string }[]) {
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
    for (const cid of inLocalStorage.classes('bundle-meta')) if ((metaOf(cid) || {}).store) return Promise.resolve();
  } catch (e) {
    /* storage unreadable: delete anyway */
  }
  return deleteDatabase();
}

const inLocalStorage: CopiesBackend = {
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

/* The cache (slice B). With the classCopiesIdb switch on and a signed-in page, a server-id class's 14 parts live in
   IndexedDB (shared/class-copies-idb.js), never in localStorage: `get` and `has` answer from memory once `ready(cid)`
   has read the class; a class whose record names no `store` has no copy. The old keys for the 14 are never read or
   written through this route (`hasLocal` and `removeLocal` reach them). Off, every part is in localStorage as before. */
const CACHED = new Set(CACHED_CLASS_COPIES);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let cacheOn = false;
let ClassCache: typeof import('./class-copies-idb.ts').ClassCache = null!;
let dropHeard: (cid: string) => void = (): void => {};

const cachedClass = (cid: string | null | undefined) => cacheOn && !!cid && UUID.test(cid);
const routed = (part: string, cid: string | null | undefined) => cachedClass(cid) && CACHED.has(part);

/**
 * The class's record, which stays in localStorage: it answers before IndexedDB opens.
 **/
function metaOf(
  cid: string,
): { store?: import('./class-copies-idb.ts').Store; owner?: unknown; version?: unknown } | null {
  try {
    return JSON.parse(inLocalStorage.get('bundle-meta', cid) || 'null');
  } catch (e) {
    return null;
  }
}
const namesStore = (cid: string) => !!(metaOf(cid) || {}).store;

/** The class's state exists, and reads the cache if its record names a store.*/
const ensure = (cid: string) => ClassCache.ready(cid, namesStore(cid));

function cacheGet(part: string, cid: string): string | null {
  const known = ClassCache.state(cid);
  if (!known && !namesStore(cid)) return null; // no copy yet: the class downloads
  const text = known ? ClassCache.get(part, cid) : undefined;
  if (text !== undefined) return text;
  // Cached, and not read yet: never the old key's stale value, and never an empty class.
  if (globalThis.__FV_COPIES_STRICT) throw new Error('The saved ' + part + ' is read before ready()');
  return null;
}

const backend = {
  /** @type {CopiesBackend['get']} */
  get: (part: string, cid?: string | null | undefined) =>
    routed(part, cid) ? cacheGet(part, cid as string) : inLocalStorage.get(part, cid),
  /** @type {CopiesBackend['set']} */
  set: (part: string, cid: string | null | undefined, text: string) => {
    if (!routed(part, cid)) return inLocalStorage.set(part, cid, text);
    ensure(cid as string);
    ClassCache.set(part, cid as string, text); // never throws: a failed write drops the class's cache
  },
  /** A cached part goes with its class's whole cache and old key. @type {CopiesBackend['remove']} */
  remove: (part: string, cid: string | null | undefined) => {
    inLocalStorage.remove(part, cid);
    if (routed(part, cid)) ClassCache.forget(cid as string);
  },
  /** The old keys are never read for a cached part. @type {CopiesBackend['classes']} */
  classes: (part: string) => (cacheOn && CACHED.has(part) ? [] : inLocalStorage.classes(part)),
  /** @type {CopiesBackend['removeClasses']} */
  removeClasses: (test: (cid: string) => boolean) => {
    const held = cacheOn
      ? new Set([...ClassCache.classes(), ...inLocalStorage.classes('bundle-meta')])
      : new Set<string>();
    inLocalStorage.removeClasses(test);
    held.forEach(cid => {
      if (UUID.test(cid) && test(cid)) ClassCache.forget(cid);
    });
  },
  clear: () => {
    if (ClassCache) ClassCache.reset();
    inLocalStorage.clear();
  },
  /** @type {CopiesBackend['ready']} */
  ready: (cid: string) => (cachedClass(cid) ? ensure(cid) : Promise.resolve()),
};

/** A copy straight from the database, for a page that never turned the cache on: null when there is none, or in 4 s. */
function fromDatabase(part: string, cid: string): Promise<string | null> {
  return new Promise(resolve => {
    setTimeout(resolve, 4000, null);
    try {
      const ask = globalThis.indexedDB.open(DB);
      ask.onupgradeneeded = () => ask.transaction!.abort(); // it isn't there, and isn't made
      ask.onerror = () => resolve(null);
      ask.onsuccess = () => {
        const database = ask.result;
        const get = database.transaction('part').objectStore('part').get([cid, part]);
        get.onsuccess = () => resolve(typeof get.result === 'string' ? get.result : null);
        get.onerror = () => resolve(null);
        database.close(); // once the read is done
      };
    } catch (e) {
      resolve(null);
    }
  });
}

/** The copy as this device kept it, whether or not the page has read the class. */
async function kept(part: string, cid: string): Promise<string | null> {
  if (cacheOn) await backend.ready(cid);
  else if (CACHED.has(part) && namesStore(cid)) return (await fromDatabase(part, cid)) ?? inLocalStorage.get(part, cid);
  return backend.get(part, cid);
}

export const ClassCopies = {
  kept,
  key,
  partOf,
  get: backend.get,
  set: backend.set,
  remove: backend.remove,
  has: (part: string, cid: string | null) => backend.get(part, cid) !== null,
  /** The copy's value, or `fallback` when it is missing, null or unreadable.
   **/
  parsed: <T = unknown>(part: string, cid: string | null, fallback: unknown): T => {
    try {
      const value = JSON.parse(backend.get(part, cid) || 'null');
      return value == null ? (fallback as T) : value;
    } catch (e) {
      return fallback as T;
    }
  },
  /** Saves, and answers false instead of throwing when the browser will not keep it.
   **/
  trySet: (part: string, cid: string | null, text: string) => {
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
   **/
  onOtherTab: (heard: (e: StorageEvent) => void) => window.addEventListener('storage', heard),

  /** The cache engine (shared/class-copies-idb.js), or null: signed in for real, with the build switch on. The caller
   * imports it, so the pages that never use it (the student page) carry none of it.*/
  enable: (engine: typeof ClassCache | null) => {
    ClassCache = engine as typeof ClassCache;
    cacheOn = !!engine && !!globalThis.indexedDB;
    if (cacheOn) ClassCache.wire(namesStore, cid => dropHeard(cid));
    return cacheOn;
  },
  /** This class's 14 parts are kept in the cache.*/
  cached: (cid: string | null | undefined) => cachedClass(cid),
  /** The class's record in localStorage names a store, so there may be a copy to read. */
  namesStore,
  /** A failed write turns the sync dot red only for a value kept only here, or one not known, once the cache is on.
   **/
  turnsDotRed: (key: string) => {
    const row = storageRowOf(key);
    return !cacheOn || !row || row.kind === 'only-here';
  },
  /** The old localStorage key of a part, read or removed only for the 14-day purge and quota eviction.
   * */
  hasLocal: (part: string, cid: string | null) => inLocalStorage.get(part, cid) !== null,
  removeLocal: (part: string, cid: string | null) => inLocalStorage.remove(part, cid),
  /**
   * The class's copy is whole and is the one its record names, for `owner`.
   **/
  usable: (cid: string, owner: string | null | undefined) => {
    const meta = metaOf(cid);
    // A top-level owner or version is an older build's: its old keys may be newer than the cache.
    if (!cachedClass(cid) || !meta || meta.owner != null || meta.version != null) return false;
    return ClassCache.usable(cid, meta.store, owner);
  },
  /** A download of the class begins, and ends in commit or abort (shared/data.js, _doInitData).*/
  beginDownload: (cid: string) => {
    if (!cachedClass(cid)) return;
    ensure(cid);
    ClassCache.begin(cid);
  },
  abortDownload: (cid: string) => ClassCache && ClassCache.abort(cid),
  /** The download finished: all 14 parts from `texts`, and `store` for the class's record; null when nothing was
   * committed, and then the record must hold no owner, version or store.*/
  commit: (
    cid: string,
    what: { owner: string; version: number; texts: Record<string, string | undefined>; unsent: boolean },
  ) => (cachedClass(cid) ? ClassCache.commit(cid, what) : null),
  /** The class's cache was dropped (a write refused, the database gone): `heard` makes it unopenable.
   **/
  onDrop: (heard: (cid: string) => void) => (dropHeard = heard),
};

window.ClassCopies = ClassCopies;
sweepDatabase();
