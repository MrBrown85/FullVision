// @ts-check
/* TakeSyncDevice: where TakeSync keeps a take's UNSENT pieces on the device, tied to the student who recorded them
   (docs/plans/audio-submissions-plan.md, "A take is saved to the server as it is recorded"). It reuses
   AudioRecStore (shared/audio-rec-store.js) rather than a third store: one row per piece, under the key
   'take|<student>|<take>|<piece>|<seq>' with n = 0, so one piece can be removed alone (AudioRecStore.clear takes a key).
   A piece is saved before it is sent and removed the moment the server confirms it, so what is here is only what the
   server does not hold. Every call resolves and never throws: without a store (a private window) nothing is kept and
   nothing is found, and sending does not depend on it. Callers that list AudioRecStore.keys() (AudioRecorder.pending)
   must skip keys that start with 'take|'. */
export const TakeSyncDevice = (function () {
  var PREFIX = 'take|';

  /** @param {string} s */
  function enc(s) {
    return encodeURIComponent(String(s));
  }

  /** @param {{ student: string, id: string, aid: string }} take @param {number} seq */
  function keyOf(take, seq) {
    return PREFIX + [enc(take.student), enc(take.id), enc(take.aid), seq].join('|');
  }

  /** @param {string} key @returns {{ student: string, id: string, aid: string, seq: number } | null} */
  function parse(key) {
    if (String(key).indexOf(PREFIX) !== 0) return null;
    var p = String(key).slice(PREFIX.length).split('|');
    if (p.length !== 4) return null;
    try {
      return {
        student: decodeURIComponent(p[0]),
        id: decodeURIComponent(p[1]),
        aid: decodeURIComponent(p[2]),
        seq: Number(p[3]),
      };
    } catch (e) {
      return null;
    }
  }

  /** An AudioRecStore-shaped store held in memory: for specs, and for a second device in Demo Mode. */
  function memoryStore() {
    /** @type {Record<string, { blob: Blob, mime: string, ms: number, at: number }>} */
    var rows = {};
    return {
      /** @param {string} key @param {number} n @param {Blob} blob @param {string} mime @param {number} ms */
      put: function (key, n, blob, mime, ms) {
        rows[key + '#' + n] = { blob: blob, mime: mime, ms: ms, at: Date.now() };
        return Promise.resolve(true);
      },
      /** @param {string} key */
      pieces: function (key) {
        var out = Object.keys(rows)
          .filter(function (k) {
            return k.slice(0, k.lastIndexOf('#')) === key;
          })
          .map(function (k) {
            var r = rows[k];
            return {
              key: key,
              n: Number(k.slice(k.lastIndexOf('#') + 1)),
              blob: r.blob,
              mime: r.mime,
              ms: r.ms,
              at: r.at,
            };
          });
        return Promise.resolve(out);
      },
      /** @param {string} key */
      clear: function (key) {
        Object.keys(rows).forEach(function (k) {
          if (k.slice(0, k.lastIndexOf('#')) === key) delete rows[k];
        });
        return Promise.resolve();
      },
      keys: function () {
        var seen = /** @type {Record<string, boolean>} */ ({});
        Object.keys(rows).forEach(function (k) {
          seen[k.slice(0, k.lastIndexOf('#'))] = true;
        });
        return Promise.resolve(Object.keys(seen));
      },
    };
  }

  /** Runs one call on the store; `fallback` when there is none or it fails. @param {() => any} getStore @param {(s: any) => any} fn @param {any} fallback */
  function dvUse(getStore, fn, fallback) {
    try {
      var s = getStore();
      if (!s) return Promise.resolve(fallback);
      return Promise.resolve(fn(s)).then(
        function (/** @type {any} */ v) {
          return v;
        },
        function () {
          return fallback;
        },
      );
    } catch (e) {
      return Promise.resolve(fallback);
    }
  }

  /** One row of a piece kept on the device, or null. @param {any} s @param {string} k */
  function dvRow(s, k) {
    var id = parse(k);
    if (!id) return Promise.resolve(null);
    return s.pieces(k).then(function (/** @type {any[]} */ ps) {
      var p = ps[0];
      return p ? Object.assign({ key: k, blob: p.blob, mime: p.mime, ms: p.ms, at: p.at }, id) : null;
    });
  }

  /** @param {any} s */
  function dvScan(s) {
    return s.keys().then(function (/** @type {string[]} */ keys) {
      return Promise.all(
        keys.map(function (k) {
          return dvRow(s, k);
        }),
      ).then(function (rows) {
        return rows.filter(Boolean);
      });
    });
  }

  /** @param {() => any} getStore the store, looked up each call (it may arrive after this file) */
  function make(getStore) {
    // One store call at a time, in the order asked: a piece saved just before the server confirmed it must not be
    // written after it was forgotten.
    var tail = Promise.resolve();
    /** @param {(s: any) => any} fn @param {any} fallback */
    var use = function (fn, fallback) {
      var p = tail.then(() => dvUse(getStore, fn, fallback));
      tail = p.then(() => undefined);
      return p;
    };
    return {
      /** @param {any} take @param {number} seq @param {Blob} blob @param {number} ms */
      save: function (take, seq, blob, ms) {
        return use(s => s.put(keyOf(take, seq), 0, blob, take.mime, ms), false);
      },
      /** @param {any} take @param {number} seq */
      forget: function (take, seq) {
        return use(s => s.clear(keyOf(take, seq)), undefined);
      },
      /** Every unsent piece on the device, of any student. */
      scan: function () {
        return use(dvScan, []);
      },
      /** @param {{ key: string }} row */
      forgetRow: function (row) {
        return use(s => s.clear(row.key), undefined);
      },
      /** Every take key on this device (for a spec). @returns {Promise<string[]>} */
      keys: function () {
        return use(s => s.keys().then((/** @type {string[]} */ ks) => ks.filter(k => k.indexOf(PREFIX) === 0)), []);
      },
    };
  }

  return {
    PREFIX: PREFIX,
    make: make,
    memoryStore: memoryStore,
    keyOf: keyOf,
    parse: parse,
  };
})();

window.TakeSyncDevice = TakeSyncDevice; // bridge until the classic files that read it import it
