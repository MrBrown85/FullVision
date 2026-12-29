// @ts-check
/* The pages of issued reports on this device (report-issues.ts): too big for localStorage. */
var DB_NAME = 'fv-report-issues';
var STORE = 'issues';

/* Where the pages are kept instead of IndexedDB: the Mac app's own store, which has none
   (scripts/teacher-pack/mac.mjs). `get` answers with the record itself. */
type Kept = { get(id: string): unknown; put(record: { id: string }): void; delete(id: string): void };
let _kept: Kept | null = null;
export function keepIn(store: Kept) {
  _kept = store;
}

function openPages(): Promise<IDBDatabase> {
  return new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    var req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function () {
      var db = req.result;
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

/** Does this to the pages kept, and answers with what it read. */
export function inPages(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest | boolean,
): Promise<unknown> {
  if (_kept) {
    try {
      return Promise.resolve(fn(_kept as unknown as IDBObjectStore));
    } catch (e) {
      return Promise.reject(e);
    }
  }
  return openPages().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, mode);
      var store = tx.objectStore(STORE);
      var out = fn(store);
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
