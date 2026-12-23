// @ts-check
/* report-issue-pages.ts: where this device keeps the pages of its printed copies, one record a copy, in IndexedDB.
   Moved from teacher/report-issues.ts, unchanged, when that file reached its size limit. */
const DB_NAME = 'fv-report-issues';
const STORE = 'issues';

function _db(): Promise<IDBDatabase> {
  return new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function () {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = function () {
      resolve(req.result);
    };
    req.onerror = function () {
      reject(req.error || new Error('indexedDB open failed'));
    };
  });
}

export function _tx(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest | boolean): Promise<unknown> {
  return _db().then(function (db) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      const out = fn(store);
      tx.oncomplete = function () {
        db.close();
        // A request (store.get) resolves to its result, which is undefined
        // for a key the device doesn't hold. Checking the result instead
        // resolved the request itself there, and load() took it for a
        // copy and never asked the server (found by the real tests, Dec 5).
        resolve(out && typeof out === 'object' && 'readyState' in out ? out.result : out);
      };
      tx.onerror = function () {
        db.close();
        reject(tx.error || new Error('indexedDB transaction failed'));
      };
    });
  });
}
