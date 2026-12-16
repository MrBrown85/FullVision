// @ts-check
/* class-copies-idb.js — the saved class copies in IndexedDB (docs/plans/class-copies-indexeddb-plan.md, "The shape").

   With the classCopiesIdb switch on, the 14 CACHED_CLASS_COPIES parts live here (shared/class-copies.js routes to this
   file). Database fv-class-copies, version 1: `part` (key [class id, part], the text) and `stamp` (key class id,
   { owner, version }). A class is read into memory once (`ready`); `set` changes memory and queues one write.
   A cache: a copy that is wrong or unreadable is thrown away and the class downloads again. A download is begin, then
   commit (all 14 parts and the stamp in one transaction) or abort. A failed write drops the class's cache and keeps its
   parts in memory (onDrop). A connection Safari closed is reopened once; after `versionchange` or a signed-out message
   it is closed for good and the pagehide flush never reopens it. No method throws or touches the outbox. */
import { CACHED_CLASS_COPIES, CACHED_PARTS_NAME } from './storage-kinds.js';

const DB = 'fv-class-copies';
const LIMIT_MS = 4000;
const IDLE_MS = 0; // parts set in the same tick go in one write

/** @typedef {{ owner: string, version: number }} Stamp */
/** @typedef {{ owner: string, version: number, parts: string }} Store */
/** @typedef {{
 *   parts: Map<string, string>, stamp: Stamp | null, ready: boolean, readyP: Promise<void>, stored: boolean,
 *   dropped: boolean, downloading: boolean, queued: Set<string>, timer: any, chain: Promise<unknown>,
 * }} ClassState */

/** @type {Map<string, ClassState>} */
const states = new Map();
let db = /** @type {IDBDatabase | null} */ (null);
let dbP = /** @type {Promise<IDBDatabase> | null} */ (null);
let closedForGood = false;
let gen = 0; // a wipe makes every job started before it stale: none may open the database again
let swept = false;
let listening = false;
let told = /** @type {(cid: string) => void} */ (() => {});
let named = /** @type {(cid: string) => boolean} */ (() => false); // the class's bundle-meta names a store

/** @param {() => void} fn */
const quiet = fn => {
  try {
    fn();
  } catch (e) {
    /* closed, or already gone */
  }
};

function closeForGood() {
  closedForGood = true;
  if (db) quiet(() => /** @type {IDBDatabase} */ (db).close());
  db = dbP = null;
  states.forEach(s => (s.queued.clear(), clearTimeout(s.timer)));
}

/** @returns {Promise<IDBDatabase>} */
function open() {
  if (closedForGood) return Promise.reject(new Error('The saved copies are closed'));
  if (dbP) return dbP;
  if (!listening) {
    listening = true;
    quiet(() => {
      const ch = new BroadcastChannel('fv-auth');
      ch.onmessage = e => e && e.data && e.data.type === 'signed-out' && closeForGood();
    });
    globalThis.addEventListener('pagehide', flushNow);
  }
  const g = gen;
  const p = new Promise((resolve, reject) => {
    let over = false;
    const timer = setTimeout(
      () => ((over = true), reject(new Error('The saved copies did not open in time'))),
      LIMIT_MS,
    );
    try {
      const req = globalThis.indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('part');
        req.result.createObjectStore('stamp');
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        const d = req.result;
        if (over || g !== gen) return quiet(() => d.close()); // given up on, or a wipe came first
        d.onversionchange = () => (quiet(() => d.close()), closeForGood());
        db = d;
        resolve(d);
        sweepOrphans(d);
      };
      req.onerror = () => (clearTimeout(timer), reject(req.error || new Error('The saved copies could not be opened')));
    } catch (e) {
      clearTimeout(timer);
      reject(e);
    }
  });
  dbP = /** @type {Promise<IDBDatabase>} */ (p);
  p.catch(() => dbP === p && (dbP = null));
  return dbP;
}

/** A job on the open database: a connection Safari closed is reopened once; one from before a wipe does nothing. @template T @param {(d: IDBDatabase) => Promise<T>} fn @returns {Promise<T>} */
async function withDb(fn) {
  const g = gen;
  for (let attempt = 0; ; attempt++) {
    const d = await open();
    if (g !== gen) throw new Error('The saved copies were wiped');
    try {
      return await fn(d);
    } catch (e) {
      if (attempt || closedForGood || !e || /** @type {any} */ (e).name !== 'InvalidStateError') throw e;
      if (db === d) db = dbP = null;
      quiet(() => d.close());
    }
  }
}

/** @param {IDBDatabase} d @param {string[]} names @param {IDBTransactionMode} mode @param {(t: IDBTransaction) => void} work */
function tx(d, names, mode, work) {
  return new Promise(
    /** @type {(ok: (v?: any) => void, no: (e: any) => void) => void} */ (
      (resolve, reject) => {
        const t = d.transaction(names, mode);
        t.oncomplete = () => resolve();
        t.onabort = t.onerror = () => reject(t.error || new Error('The saved copies could not be used'));
        work(t);
      }
    ),
  );
}

/** @param {IDBTransaction} t @param {string} cid */
function removeClass(t, cid) {
  CACHED_CLASS_COPIES.forEach(part => t.objectStore('part').delete([cid, part]));
  t.objectStore('stamp').delete(cid);
}

/** @param {string} text */
const parses = text => {
  try {
    return !!JSON.parse(text) || true;
  } catch (e) {
    return false;
  }
};

/** @param {string} cid */
const deleteRecords = cid =>
  withDb(d => tx(d, ['part', 'stamp'], 'readwrite', t => removeClass(t, cid))).catch(() => {});

/** Records of classes no bundle-meta names a store for are left over (a dropped class, a rollback): they go, once a
 * page, when the database is open. @param {IDBDatabase} d */
function sweepOrphans(d) {
  if (swept) return;
  swept = true;
  tx(d, ['part', 'stamp'], 'readwrite', t => {
    const keys = t.objectStore('part').getAllKeys();
    const stamps = t.objectStore('stamp').getAllKeys();
    keys.onsuccess = () =>
      (stamps.onsuccess = () => {
        const classes = new Set(/** @type {string[]} */ (stamps.result));
        /** @type {any[]} */ (keys.result).forEach(k => classes.add(String(k[0])));
        classes.forEach(cid => named(cid) || states.has(cid) || removeClass(t, cid));
      });
  }).catch(() => {});
}

/** @returns {ClassState} */
function newState() {
  return {
    parts: new Map(),
    stamp: null,
    ready: false,
    readyP: Promise.resolve(),
    stored: false,
    dropped: false,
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

/** Drops the class's cache; its parts stay in memory. `theirs`: another tab's newer copy stays. @param {string} cid @param {boolean} [theirs] */
function drop(cid, theirs) {
  const s = states.get(cid);
  if (!s) return;
  s.dropped = true;
  s.stored = false;
  s.queued.clear();
  clearTimeout(s.timer);
  if (closedForGood) return;
  quiet(() => told(cid));
  if (!theirs) deleteRecords(cid);
}

/** One write after another for a class, none after the class was forgotten or the page wiped.
 * @param {string} cid @param {() => Promise<unknown>} job */
function chained(cid, job) {
  const s = stateOf(cid);
  s.chain = s.chain
    .then(() => (states.get(cid) === s ? job() : undefined))
    .catch(e => drop(cid, !!e && e.name === 'NewerCopy'));
}

/** @param {IDBTransaction} t @param {string} cid @param {ClassState} s */
function putQueued(t, cid, s) {
  s.queued.forEach(part => {
    const text = s.parts.get(part);
    if (typeof text === 'string') t.objectStore('part').put(text, [cid, part]);
  });
  s.queued.clear();
  quiet(() => t.commit?.()); // now: Chromium never writes one left to commit itself after the page went (pagehide)
}

/** @param {ClassState} s */
const idle = s => !s.ready || !s.stored || s.dropped || s.downloading || !s.queued.size;

/** @param {string} cid */
function flushClass(cid) {
  const s = states.get(cid);
  if (!s) return;
  s.timer = null;
  if (idle(s)) return;
  chained(cid, () => withDb(d => tx(d, ['part'], 'readwrite', t => putQueued(t, cid, s))));
}

/** The page is going: what waits is written now, on the connection already open, never on a new one. */
function flushNow() {
  const d = closedForGood ? null : db;
  if (d) states.forEach((s, cid) => idle(s) || quiet(() => putQueued(d.transaction(['part'], 'readwrite'), cid, s)));
}

/** @param {ClassState} s @param {string} cid */
const later = (s, cid) => (s.timer = s.timer || setTimeout(() => flushClass(cid), IDLE_MS));

/** The cache. Every method answers at once, and none throws. */
export const ClassCache = {
  /** @param {(cid: string) => boolean} isNamed a bundle-meta names a store @param {(cid: string) => void} onDrop */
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
    /** @type {Map<string, string>} */
    const read = new Map();
    /** @type {Stamp | null} */
    let stamp = null;
    s.readyP = withDb(d =>
      tx(d, ['part', 'stamp'], 'readonly', t => {
        CACHED_CLASS_COPIES.forEach(part => {
          const r = t.objectStore('part').get([cid, part]);
          r.onsuccess = () => typeof r.result === 'string' && read.set(part, r.result);
        });
        const r = t.objectStore('stamp').get(cid);
        r.onsuccess = () => (stamp = r.result || null);
      }),
    ).then(
      () => {
        read.forEach((text, part) => s.parts.has(part) || s.parts.set(part, text)); // a part set meanwhile is newer
        s.stamp = [...read.values()].every(parses) ? stamp : null; // a part that will not parse: no stamp
        s.ready = true;
        if (s.queued.size) later(s, cid);
      },
      () => {
        s.ready = true;
        drop(cid); // would not open, was closed, or lost: the class downloads at its next opening
      },
    );
    return s.readyP;
  },

  state: /** @param {string} cid */ cid => states.get(cid) || null,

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
    if (s.downloading || !s.stored || s.dropped || closedForGood) return; // memory only, until a download commits
    s.queued.add(part);
    later(s, cid);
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

  /** Writes all 14 parts and the stamp in one transaction, from `texts`. Answers the class's `store`, or null when
   * nothing is committed (no begin, a part missing, unsent writes, dropped, closed). @param {string} cid
   * @param {{ owner: string, version: number, texts: Record<string, string | undefined>, unsent: boolean }} what
   * @returns {Store | null} */
  commit(cid, what) {
    const s = states.get(cid);
    if (!s || !s.downloading) return null;
    s.downloading = false;
    if (what.unsent || s.dropped || closedForGood || CACHED_CLASS_COPIES.some(p => typeof what.texts[p] !== 'string')) {
      s.stored = false; // memory only until a later download commits
      return null;
    }
    CACHED_CLASS_COPIES.forEach(p => s.parts.set(p, /** @type {string} */ (what.texts[p])));
    /** @type {Stamp} */
    const stamp = (s.stamp = { owner: what.owner, version: what.version });
    s.stored = true;
    s.queued.clear();
    clearTimeout(s.timer);
    let lost = false;
    chained(cid, () =>
      withDb(d =>
        tx(d, ['part', 'stamp'], 'readwrite', t => {
          const r = t.objectStore('stamp').get(cid);
          r.onsuccess = () => {
            // A download never replaces a stamp with an older version: the tab that loses downloads again.
            if (r.result && Number(r.result.version) > stamp.version) return void (lost = true);
            CACHED_CLASS_COPIES.forEach(p => t.objectStore('part').put(s.parts.get(p), [cid, p]));
            t.objectStore('stamp').put(stamp, cid);
          };
        }),
      ).then(() => {
        if (lost) throw Object.assign(new Error('A newer copy is saved'), { name: 'NewerCopy' });
      }),
    );
    return { parts: CACHED_PARTS_NAME, owner: what.owner, version: what.version };
  },

  /** The copy is whole and is the one `store` (bundle-meta's) names, for `owner`. @param {string} cid @param {Store | undefined} store @param {string | null | undefined} owner */
  usable(cid, store, owner) {
    const s = states.get(cid);
    return !!(
      s &&
      s.ready &&
      !s.dropped &&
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
    if (!closedForGood && globalThis.indexedDB) deleteRecords(cid);
  },

  /** Every wipe: memory is dropped and the connection closed; the caller deletes the database. A job queued before it
   * never reopens the database. */
  reset() {
    states.forEach(s => clearTimeout(s.timer));
    states.clear();
    if (db) quiet(() => /** @type {IDBDatabase} */ (db).close());
    db = dbP = null;
    closedForGood = false;
    swept = false;
    gen++;
  },

  classes: () => [...states.keys()],
};
