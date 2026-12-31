// @ts-check
/* Where the student page keeps the photos and files it has yet to send (s/send.ts), so one taken offline, on bad Wi-Fi or
   just before a reload is sent later instead of lost. An IndexedDB database of the name given:
     meta   one row per page: its record, keyed by its id
     blobs  the page and its thumbnail (as bytes), under the same id */
export const PhotoQueue = (function () {
  'use strict';

  // The types a file is kept as beside a photo's JPEG, and nothing else.
  const FILE_TYPES: Record<string, boolean> = {
    'text/html': true,
    'text/plain': true,
    'application/epub+zip': true,
    'application/pdf': true,
    'image/webp': true,
  };

  /* Write a change into a record: each field replaces the old one, except
     ids and sent, which change one id or one part at a time. */
  function applyPatch(meta: PqMeta, patch: PqPatch): PqMeta {
    Object.keys(patch || {}).forEach(function (k) {
      if ((k === 'ids' || k === 'sent') && (patch as Record<string, unknown>)[k])
        (meta as Record<string, unknown>)[k] = Object.assign(
          {},
          (meta as Record<string, unknown>)[k],
          (patch as Record<string, unknown>)[k],
        );
      else (meta as Record<string, unknown>)[k] = (patch as Record<string, unknown>)[k];
    });
    return meta;
  }

  function _buffer(blob: Blob): Promise<ArrayBuffer | string | null> {
    if (blob && typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.onerror = function () {
        reject(reader.error || new Error('The photo could not be read'));
      };
      reader.readAsArrayBuffer(blob);
    });
  }

  /* A store keeps pages:
       list()          → Promise<record[]>   every record, no bytes
       putAll(items)   → Promise             items: [{ meta, photo, thumb }], all or none
       update(id, patch) → Promise           applyPatch on a record still there; else nothing
       blobs(id)       → Promise<{ photo, thumb } | null>
       remove(ids)     → Promise
       clear()         → Promise
     update reads the record and writes it back in one step, so two tabs
     saving different fields of one record never undo each other. A full
     device rejects putAll with a QuotaExceededError. Photos are kept as
     bytes, not Blobs: Safari has lost Blobs kept in IndexedDB. */
  function indexedDbStore(name: string): PqStore {
    let opening: Promise<IDBDatabase> | null = null;

    function open() {
      if (opening) return opening;
      opening = new Promise(function (resolve, reject) {
        if (typeof indexedDB === 'undefined' || !indexedDB) {
          reject(new Error('This browser has nowhere to keep photos'));
          return;
        }
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
        };
        req.onsuccess = function () {
          const db = req.result;
          db.onversionchange = function () {
            db.close();
            opening = null;
          };
          resolve(db);
        };
        req.onerror = function () {
          reject(req.error || new Error('The photo store could not be opened'));
        };
      });
      opening.catch(function () {
        opening = null;
      });
      return opening;
    }

    function tx<T>(
      stores: string[],
      mode: IDBTransactionMode,
      work: (t: IDBTransaction, done: (value: T) => void) => void,
    ): Promise<T> {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          const t = db.transaction(stores, mode);
          let out: T;
          t.oncomplete = function () {
            resolve(out);
          };
          t.onerror = t.onabort = function () {
            reject(t.error || new Error('The photo store failed'));
          };
          work(t, function (value) {
            out = value;
          });
        });
      });
    }

    function jpeg(bytes: BlobPart): Blob {
      return new Blob([bytes], { type: 'image/jpeg' });
    }

    return {
      list: function () {
        return tx(['meta'], 'readonly', function (t: IDBTransaction, done: (rows: PqMeta[]) => void) {
          const req = t.objectStore('meta').getAll();
          req.onsuccess = function () {
            done(req.result || []);
          };
        });
      },
      putAll: function (items: PqItem[]) {
        // Read the bytes first: a transaction closes while anything else is awaited.
        return Promise.all(
          items.map(function (item) {
            return Promise.all([_buffer(item.photo), item.thumb ? _buffer(item.thumb) : null]);
          }),
        ).then(function (bytes) {
          return tx(['meta', 'blobs'], 'readwrite', function (t) {
            items.forEach(function (item, i) {
              t.objectStore('meta').put(item.meta);
              // A handout file keeps its own type; a photo is a JPEG.
              const type = item.meta && FILE_TYPES[item.meta.mime as string] ? item.meta.mime : null;
              t.objectStore('blobs').put(
                type
                  ? { photo: bytes[i][0], thumb: bytes[i][1], type: type }
                  : { photo: bytes[i][0], thumb: bytes[i][1] },
                item.meta.id,
              );
            });
          });
        });
      },
      update: function (id: string, patch: PqPatch) {
        return tx(['meta'], 'readwrite', function (t) {
          const store = t.objectStore('meta');
          const req = store.get(id);
          req.onsuccess = function () {
            if (req.result) store.put(applyPatch(req.result, patch));
          };
        });
      },
      blobs: function (id: string) {
        return tx(['blobs'], 'readonly', function (t: IDBTransaction, done: (found: PqBlobs | null) => void) {
          const req = t.objectStore('blobs').get(id);
          req.onsuccess = function () {
            const r = req.result;
            done(
              r
                ? {
                    photo: FILE_TYPES[r.type] ? new Blob([r.photo], { type: r.type }) : jpeg(r.photo),
                    thumb: r.thumb ? jpeg(r.thumb) : null,
                  }
                : null,
            );
          };
        });
      },
      remove: function (ids: string[]) {
        return tx(['meta', 'blobs'], 'readwrite', function (t) {
          ids.forEach(function (id) {
            t.objectStore('meta').delete(id);
            t.objectStore('blobs').delete(id);
          });
        });
      },
      clear: function () {
        return tx(['meta', 'blobs'], 'readwrite', function (t) {
          t.objectStore('meta').clear();
          t.objectStore('blobs').clear();
        });
      },
    };
  }

  return { indexedDbStore };
})();

window.PhotoQueue = PhotoQueue; // bridge until the classic files that read it import it
