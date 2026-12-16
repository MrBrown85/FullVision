// @ts-check
/* class-copies-db.js — the IndexedDB connection of the saved class copies (shared/class-copies-idb.js holds the cache).

   Database fv-class-copies, version 1: `part` (key [class id, part], the text) and `stamp` (key class id, value
   { owner, version }). One connection a page. `withDb` runs a job on it, reopening a connection Safari closed once.
   A database that will not open in 4 s (OutboxIdb.LIMIT_MS) is gone. After `versionchange` (a sign-out or another
   teacher's sign-in deletes the database) or a signed-out message the connection is closed for good: it is never
   reopened, and the pagehide flush does not reopen it either. */
import { CACHED_CLASS_COPIES } from './storage-kinds.js';

export const DB = 'fv-class-copies';
const LIMIT_MS = 4000;

/** @type {IDBDatabase | null} */
let db = null;
/** @type {Promise<IDBDatabase> | null} */
let dbP = null;
let closedForGood = false;
let swept = false;
let listening = false;
/** @type {() => void} the page is going: flush what waits, on the open connection */
let onPageHide = () => {};
/** @type {() => void} closed for good: drop what is queued */
let onClosed = () => {};
/** @type {(cid: string) => boolean} records of a class nothing names are swept */
let keeps = () => true;

/** @param {() => void} fn */
export const quiet = fn => {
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
  onClosed();
}

function listen() {
  if (listening) return;
  listening = true;
  try {
    const ch = new BroadcastChannel('fv-auth');
    ch.onmessage = e => {
      if (e && e.data && e.data.type === 'signed-out') closeForGood();
    };
  } catch (e) {
    /* no channel: sign-out's own delete still closes it (versionchange) */
  }
  globalThis.addEventListener('pagehide', () => onPageHide());
}

/** @returns {Promise<IDBDatabase>} */
function open() {
  if (closedForGood) return Promise.reject(new Error('The saved copies are closed'));
  if (dbP) return dbP;
  listen();
  const p = new Promise((resolve, reject) => {
    let over = false;
    const timer = setTimeout(() => {
      over = true;
      reject(new Error('The saved copies did not open in time'));
    }, LIMIT_MS);
    try {
      const req = globalThis.indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('part')) d.createObjectStore('part');
        if (!d.objectStoreNames.contains('stamp')) d.createObjectStore('stamp');
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        const d = req.result;
        if (over) return quiet(() => d.close()); // too late: the caller has given up on it
        d.onversionchange = () => {
          quiet(() => d.close()); // a sign-out or another teacher's sign-in deletes the database: never reopened
          closeForGood();
        };
        db = d;
        resolve(d);
        sweepOrphans(d);
      };
      req.onerror = () => {
        clearTimeout(timer);
        reject(req.error || new Error('The saved copies could not be opened'));
      };
    } catch (e) {
      clearTimeout(timer);
      reject(e);
    }
  });
  dbP = /** @type {Promise<IDBDatabase>} */ (p);
  p.catch(() => {
    if (dbP === p) dbP = null;
  });
  return dbP;
}

/** Runs `fn` on the open database. A connection Safari closed (InvalidStateError) is reopened once.
 * @template T @param {(d: IDBDatabase) => Promise<T>} fn @returns {Promise<T>} */
export async function withDb(fn) {
  for (let attempt = 0; ; attempt++) {
    const d = await open();
    try {
      return await fn(d);
    } catch (e) {
      if (attempt > 0 || closedForGood || !e || /** @type {any} */ (e).name !== 'InvalidStateError') throw e;
      if (db === d) db = dbP = null;
      quiet(() => d.close());
    }
  }
}

/** One transaction, answered when it commits. @param {IDBDatabase} d @param {string[]} names @param {IDBTransactionMode} mode
 * @param {(t: IDBTransaction) => void} work @returns {Promise<void>} */
export function tx(d, names, mode, work) {
  return new Promise((resolve, reject) => {
    const t = d.transaction(names, mode);
    t.oncomplete = () => resolve();
    t.onabort = t.onerror = () => reject(t.error || new Error('The saved copies could not be written'));
    work(t);
  });
}

/** Records of classes no bundle-meta names a store for are left over (a dropped class, a rollback): once a page,
 * when the database is open, they go. @param {IDBDatabase} d */
function sweepOrphans(d) {
  if (swept) return;
  swept = true;
  tx(d, ['part', 'stamp'], 'readwrite', t => {
    const keys = t.objectStore('part').getAllKeys();
    const stamps = t.objectStore('stamp').getAllKeys();
    keys.onsuccess = () =>
      (stamps.onsuccess = () => {
        /** @type {Set<string>} */
        const classes = new Set(/** @type {string[]} */ (stamps.result));
        /** @type {IDBValidKey[]} */ (keys.result).forEach(k => classes.add(String(/** @type {any} */ (k)[0])));
        classes.forEach(cid => {
          if (keeps(cid)) return;
          CACHED_CLASS_COPIES.forEach(part => t.objectStore('part').delete([cid, part]));
          t.objectStore('stamp').delete(cid);
        });
      });
  }).catch(() => {
    /* the next page tries again */
  });
}

/** Deletes a class's records in `t`. @param {IDBTransaction} t @param {string} cid */
export function removeClass(t, cid) {
  CACHED_CLASS_COPIES.forEach(part => t.objectStore('part').delete([cid, part]));
  t.objectStore('stamp').delete(cid);
}

export const Db = {
  /** @param {{ pageHide: () => void, closed: () => void, keeps: (cid: string) => boolean }} hooks */
  wire(hooks) {
    onPageHide = hooks.pageHide;
    onClosed = hooks.closed;
    keeps = hooks.keeps;
  },
  /** The open connection, if there is one (never opens one). */
  current: () => (closedForGood ? null : db),
  closed: () => closedForGood,
  /** Every wipe: the connection is closed and may be opened again; the caller deletes the database. */
  reset() {
    if (db) quiet(() => /** @type {IDBDatabase} */ (db).close());
    db = dbP = null;
    closedForGood = false;
    swept = false;
  },
};
