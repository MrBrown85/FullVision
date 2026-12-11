// @ts-check
/* Where AudioRecorder keeps a recording's pieces while it records, so a
   phone call, a crash or a closed tab loses at most the last few seconds
   (docs/plans/audio-submissions-plan.md, "The audio engine"). Its own
   IndexedDB database, 'fv-audio-rec', one store of pieces keyed by
   [key, n]. Nothing here leaves the device; a piece stays until the caller
   discards the key (after the part is safely uploaded). Every call returns
   a Promise and never throws: without IndexedDB (a private window) saving
   does nothing and recover finds nothing. */
export const AudioRecStore = (function () {
  var DB = 'fv-audio-rec';
  var STORE = 'pieces';

  /** @type {Promise<IDBDatabase | null> | null} */
  var opening = null;

  /** @returns {Promise<IDBDatabase | null>} */
  function open() {
    if (opening) return opening;
    opening = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB, 1);
        req.onupgradeneeded = function () {
          req.result.createObjectStore(STORE, { keyPath: ['key', 'n'] });
        };
        req.onsuccess = function () {
          resolve(req.result);
        };
        req.onerror = function () {
          resolve(null);
        };
        req.onblocked = function () {
          resolve(null);
        };
      } catch (e) {
        resolve(null);
      }
    });
    return opening;
  }

  /**
   * Runs one request in a transaction; resolves with its result, or `fallback` on any failure.
   * @template T @param {IDBTransactionMode} mode @param {(s: IDBObjectStore) => IDBRequest} make @param {T} fallback
   * @returns {Promise<any>}
   */
  function run(mode, make, fallback) {
    return open().then(function (db) {
      if (!db) return fallback;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE, mode);
          var req = make(tx.objectStore(STORE));
          var result = fallback;
          req.onsuccess = function () {
            result = req.result;
          };
          tx.oncomplete = function () {
            resolve(result);
          };
          tx.onerror = tx.onabort = function () {
            resolve(fallback);
          };
        } catch (e) {
          resolve(fallback);
        }
      });
    });
  }

  /** The range of every piece of one key. @param {string} key */
  function keyRange(key) {
    return IDBKeyRange.bound([key, 0], [key, Infinity]);
  }

  /**
   * Saves one piece. `ms` is the length recorded up to the end of this piece.
   * Kept as bytes, not a Blob: Safari's private windows (and Playwright's
   * WebKit) refuse a Blob in IndexedDB but take an ArrayBuffer.
   * @param {string} key @param {number} n @param {Blob} blob @param {string} mime @param {number} ms
   * @returns {Promise<boolean>}
   */
  function put(key, n, blob, mime, ms) {
    var at = Date.now();
    return blob
      .arrayBuffer()
      .then(function (bytes) {
        var row = { key: key, n: n, bytes: bytes, mime: mime, ms: ms, at: at };
        return run(
          'readwrite',
          function (s) {
            return s.put(row);
          },
          null,
        );
      })
      .then(
        function (r) {
          return r !== null;
        },
        function () {
          return false;
        },
      );
  }

  /** Every saved piece of `key`, in order. @param {string} key @returns {Promise<{ key:string, n:number, blob:Blob, mime:string, ms:number, at:number }[]>} */
  function pieces(key) {
    return run(
      'readonly',
      function (s) {
        return s.getAll(keyRange(key));
      },
      [],
    ).then(function (rows) {
      return (rows || [])
        .slice()
        .sort(function (/** @type {any} */ a, /** @type {any} */ b) {
          return a.n - b.n;
        })
        .map(function (/** @type {any} */ r) {
          return { key: r.key, n: r.n, blob: new Blob([r.bytes], { type: r.mime }), mime: r.mime, ms: r.ms, at: r.at };
        });
    });
  }

  /** @param {string} key @returns {Promise<void>} */
  function clear(key) {
    return run(
      'readwrite',
      function (s) {
        return s.delete(keyRange(key));
      },
      null,
    ).then(function () {});
  }

  /** Every key with pieces saved, so a page can offer what a crash left. @returns {Promise<string[]>} */
  function keys() {
    return run(
      'readonly',
      function (s) {
        return s.getAllKeys();
      },
      [],
    ).then(function (list) {
      var seen = /** @type {Record<string, boolean>} */ ({});
      (list || []).forEach(function (/** @type {any} */ k) {
        seen[String(k[0])] = true;
      });
      return Object.keys(seen);
    });
  }

  return { put: put, pieces: pieces, clear: clear, keys: keys };
})();

window.AudioRecStore = AudioRecStore; // bridge until the classic files that read it import it
