// @ts-check
/* TakeSyncDevice: where TakeSync keeps a take's UNSENT pieces on the device, tied to the student who recorded them
   (docs/plans/audio-submissions-plan.md, "A take is saved to the server as it is recorded"). It reuses
   AudioRecStore (shared/audio-rec-store.js) rather than a third store: one row per piece, under the key
   'take|<student>|<take>|<piece>|<seq>' with n = 0, so one piece can be removed alone (AudioRecStore.clear takes a key).
   A piece is saved before it is sent and removed the moment the server confirms it, so what is here is only what the
   server does not hold. Every call resolves and never throws: without a store (a private window) nothing is kept and
   nothing is found, and sending does not depend on it. Callers that list AudioRecStore.keys() (AudioRecorder.pending)
   must skip keys that start with 'take|'. */
/** One piece kept on the device. */
interface DeviceRow {
  key: string;
  n: number;
  blob: Blob;
  mime: string;
  ms: number;
  at: number;
}
/** Where pieces are kept: AudioRecStore on a real device, a memory copy in specs. */
export interface DeviceStore {
  put(key: string, n: number, blob: Blob, mime: string, ms: number): Promise<boolean>;
  pieces(key: string): Promise<DeviceRow[]>;
  clear(key: string): Promise<void>;
  keys(): Promise<string[]>;
}
/** A piece with the take it belongs to, as scan() gives it. */
export interface DeviceTakeRow extends DeviceRow {
  id: string;
  aid: string;
  student: string;
  seq: number;
}

export const TakeSyncDevice = (function () {
  const PREFIX = 'take|';

  function enc(s: string) {
    return encodeURIComponent(String(s));
  }

  function keyOf(take: { student: string; id: string; aid: string }, seq: number) {
    return PREFIX + [enc(take.student), enc(take.id), enc(take.aid), seq].join('|');
  }

  function parse(key: string): { student: string; id: string; aid: string; seq: number } | null {
    if (String(key).indexOf(PREFIX) !== 0) return null;
    const p = String(key).slice(PREFIX.length).split('|');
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
    const rows: Record<string, { blob: Blob; mime: string; ms: number; at: number }> = {};
    return {
      put: function (key: string, n: number, blob: Blob, mime: string, ms: number) {
        rows[key + '#' + n] = { blob: blob, mime: mime, ms: ms, at: Date.now() };
        return Promise.resolve(true);
      },
      pieces: function (key: string) {
        const out = Object.keys(rows)
          .filter(function (k) {
            return k.slice(0, k.lastIndexOf('#')) === key;
          })
          .map(function (k) {
            const r = rows[k];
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
      clear: function (key: string) {
        Object.keys(rows).forEach(function (k) {
          if (k.slice(0, k.lastIndexOf('#')) === key) delete rows[k];
        });
        return Promise.resolve();
      },
      keys: function () {
        const seen = {} as Record<string, boolean>;
        Object.keys(rows).forEach(function (k) {
          seen[k.slice(0, k.lastIndexOf('#'))] = true;
        });
        return Promise.resolve(Object.keys(seen));
      },
    };
  }

  /**
   * Runs one call on the store; `fallback` when there is none or it fails.
   **/
  function dvUse<T>(
    getStore: () => DeviceStore | null | undefined,
    fn: (s: DeviceStore) => T | Promise<T>,
    fallback: T,
  ): Promise<T> {
    try {
      const s = getStore();
      if (!s) return Promise.resolve(fallback);
      return Promise.resolve(fn(s)).then(
        function (v: T) {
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

  /**
   * One row of a piece kept on the device, or null.
   **/
  function dvRow(s: DeviceStore, k: string) {
    const id = parse(k);
    if (!id) return Promise.resolve(null);
    return s.pieces(k).then(function (ps) {
      const p = ps[0];
      return p ? Object.assign({ key: k, blob: p.blob, mime: p.mime, ms: p.ms, at: p.at }, id) : null;
    });
  }

  function dvScan(s: DeviceStore) {
    return s.keys().then(function (keys: string[]) {
      return Promise.all(
        keys.map(function (k) {
          return dvRow(s, k);
        }),
      ).then(function (rows) {
        return rows.filter(Boolean) as DeviceTakeRow[];
      });
    });
  }

  /** @param getStore the store, looked up each call (it may arrive after this file) */
  function make(getStore: () => DeviceStore | null | undefined) {
    // One store call at a time, in the order asked: a piece saved just before the server confirmed it must not be
    // written after it was forgotten.
    let tail = Promise.resolve();
    const use = function <T>(fn: (s: DeviceStore) => T | Promise<T>, fallback: T) {
      const p = tail.then(() => dvUse(getStore, fn, fallback));
      tail = p.then(() => undefined);
      return p;
    };
    return {
      save: function (take: TakeSyncTake, seq: number, blob: Blob, ms: number) {
        return use(s => s.put(keyOf(take, seq), 0, blob, take.mime, ms), false);
      },
      forget: function (take: TakeSyncTake, seq: number) {
        return use(s => s.clear(keyOf(take, seq)), undefined);
      },
      /** Every unsent piece on the device, of any student. */
      scan: function () {
        return use(dvScan, []);
      },
      forgetRow: function (row: { key: string }) {
        return use(s => s.clear(row.key), undefined);
      },
      /** Every take key on this device (for a spec).*/
      keys: function (): Promise<string[]> {
        return use(s => s.keys().then(ks => ks.filter(k => k.indexOf(PREFIX) === 0)), []);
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
