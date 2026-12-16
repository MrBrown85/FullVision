/**
 * An IndexedDB in memory, for unit tests of shared/outbox-idb-store.js. What the outbox uses, as browsers do it:
 *
 * - open() with an upgrade; object stores with a key path, auto-increment and unique indexes; get, getAll, getAllKeys,
 *   put, add, delete, clear; array keys; index get; deleteDatabase, which asks every open connection to close (versionchange).
 * - Values are copied in and out (structuredClone), so nothing a caller changes reaches the store.
 * - Transactions run one at a time across every connection (the browser's own lock), each request's callback a task
 *   later, in order. A transaction commits when it has no request left after its last callback, and is all or nothing:
 *   an error in a request (a unique index, an add over a key) aborts it, and nothing it wrote stays.
 *
 * Test controls, on the object createFakeIndexedDB() returns:
 *   pause() / resume()   no transaction starts or commits while paused
 *   closeTab(conn)       the page holding `conn` is gone: its transactions that have not committed never will
 *   failNextCommit(name) the next readwrite commit aborts with that error (QuotaExceededError: the device is full)
 *   failCommits(name)    every readwrite commit aborts with that error until failCommits(null) (a device that stays full)
 *   failOpen(name)       every open() fails (a private window)
 *   hangOpen(on)         every open() from now on never answers (Safari's IndexedDB has done so); false ends it
 * A transaction can be ended with abort(), as in a browser, until it commits.
 *   settle()             resolves once nothing is queued, running or waiting to be told
 *   dump(db, store)      the values stored; dumpKeys, their keys
 */
const tick = () => new Promise(r => setTimeout(r, 0));

function domError(name) {
  const e = new Error(name);
  e.name = name;
  return e;
}

export function createFakeIndexedDB() {
  const dbs = new Map(); // name -> { version, stores: Map(name -> { keyPath, autoIncrement, next, records: Map, indexes }) }
  const conns = new Map(); // name -> Set(conn)
  const queue = []; // transactions waiting to run
  let running = null;
  let paused = false;
  let failCommit = null;
  let failAlways = null;
  let failOpenWith = null;
  let hang = false;
  let busy = 0; // callbacks scheduled and not yet run

  function later(fn) {
    busy++;
    setTimeout(() => {
      busy--;
      fn();
    }, 0);
  }

  /* An array key (a [class, part] pair) is one entry, found by what is in it, as a browser does. */
  const ARR = '\u0000array:';
  const nk = key => (Array.isArray(key) ? ARR + JSON.stringify(key) : key);
  const unk = key => (typeof key === 'string' && key.startsWith(ARR) ? JSON.parse(key.slice(ARR.length)) : key);

  function keyOf(def, value, key) {
    if (def.keyPath) return value[def.keyPath];
    return nk(key);
  }

  function compare(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  }

  function copyStores(stores) {
    const out = new Map();
    stores.forEach((def, name) => {
      out.set(name, { ...def, records: new Map(def.records), indexes: { ...def.indexes } });
    });
    return out;
  }

  function makeRequest() {
    return { result: undefined, error: null, onsuccess: null, onerror: null, readyState: 'pending' };
  }

  function objectStore(tx, name) {
    if (tx.names.indexOf(name) < 0) throw domError('NotFoundError');
    const op = (fn, write) => {
      if (tx.over) throw domError('TransactionInactiveError');
      if (write && tx.mode !== 'readwrite') throw domError('ReadOnlyError');
      const req = makeRequest();
      tx.requests.push({ req, fn: () => fn(tx.work.get(name)) });
      return req;
    };
    const put = (value, key, noOverwrite) => def => {
      const v = structuredClone(value);
      let k = keyOf(def, v, key);
      if (k === undefined && def.autoIncrement) {
        k = def.next++;
        if (def.keyPath) v[def.keyPath] = k;
      } else if (typeof k === 'number' && def.autoIncrement && k >= def.next) def.next = k + 1;
      if (k === undefined) throw domError('DataError');
      if (noOverwrite && def.records.has(k)) throw domError('ConstraintError');
      for (const [, ix] of Object.entries(def.indexes)) {
        if (!ix.unique) continue;
        for (const [ok, ov] of def.records)
          if (ok !== k && ov[ix.keyPath] === v[ix.keyPath]) throw domError('ConstraintError');
      }
      def.records.set(k, v);
      return k;
    };
    return {
      get: key => op(def => structuredClone(def.records.get(nk(key)))),
      getAllKeys: () => op(def => [...def.records.keys()].sort(compare).map(unk)),
      getAll: () =>
        op(def => [...def.records.entries()].sort((x, y) => compare(x[0], y[0])).map(([, v]) => structuredClone(v))),
      put: (value, key) => op(put(value, key, false), true),
      add: (value, key) => op(put(value, key, true), true),
      delete: key => op(def => void def.records.delete(nk(key)), true),
      clear: () => op(def => void def.records.clear(), true),
      index: ixName => ({
        get: v =>
          op(def => {
            const ix = def.indexes[ixName];
            const hit = [...def.records.entries()]
              .sort((x, y) => compare(x[0], y[0]))
              .find(([, r]) => r[ix.keyPath] === v);
            return hit ? structuredClone(hit[1]) : undefined;
          }),
      }),
    };
  }

  function step(tx) {
    if (tx.over) return;
    if (paused) return later(() => step(tx));
    const next = tx.requests.shift();
    if (!next) return commit(tx);
    try {
      next.req.result = next.fn();
      next.req.readyState = 'done';
      if (next.req.onsuccess) next.req.onsuccess({ target: next.req });
    } catch (e) {
      next.req.error = e;
      next.req.readyState = 'done';
      if (next.req.onerror) next.req.onerror({ target: next.req });
      return abort(tx, e);
    }
    later(() => step(tx));
  }

  function commit(tx) {
    if (paused) return later(() => commit(tx));
    if (tx.mode === 'readwrite' && (failCommit || failAlways)) {
      const e = domError(failCommit || failAlways);
      failCommit = null;
      return abort(tx, e, true);
    }
    tx.over = true;
    if (tx.mode === 'readwrite') dbs.get(tx.dbName).stores = tx.work;
    finish(tx);
    later(() => tx.oncomplete && tx.oncomplete({ target: tx }));
  }

  function abort(tx, e, quiet) {
    tx.over = true;
    tx.error = e;
    finish(tx);
    later(() => {
      if (!quiet && tx.onerror) tx.onerror({ target: tx });
      if (tx.onabort) tx.onabort({ target: tx });
    });
  }

  function finish(tx) {
    if (running === tx) running = null;
    later(run);
  }

  function run() {
    if (running || paused) return;
    const tx = queue.shift();
    if (!tx) return;
    if (tx.conn.dead) return run(); // its page is gone
    running = tx;
    tx.work = tx.mode === 'readwrite' ? copyStores(dbs.get(tx.dbName).stores) : dbs.get(tx.dbName).stores;
    later(() => step(tx));
  }

  function connection(name) {
    const conn = {
      name,
      dead: false,
      closed: false,
      onversionchange: null,
      get objectStoreNames() {
        const stores = dbs.get(name).stores;
        return { contains: n => stores.has(n) };
      },
      createObjectStore(store, opts = {}) {
        const def = {
          keyPath: opts.keyPath || null,
          autoIncrement: !!opts.autoIncrement,
          next: 1,
          records: new Map(),
          indexes: {},
        };
        dbs.get(name).stores.set(store, def);
        return { createIndex: (ix, keyPath, o = {}) => (def.indexes[ix] = { keyPath, unique: !!o.unique }) };
      },
      transaction(names, mode = 'readonly') {
        if (conn.closed) throw domError('InvalidStateError');
        const tx = { conn, dbName: name, names: [].concat(names), mode, requests: [], over: false, error: null };
        tx.objectStore = n => objectStore(tx, n);
        tx.abort = () => {
          if (tx.over) throw domError('InvalidStateError');
          const i = queue.indexOf(tx);
          if (i >= 0) queue.splice(i, 1);
          abort(tx, domError('AbortError'), true);
        };
        tx.oncomplete = tx.onerror = tx.onabort = null;
        queue.push(tx);
        later(run);
        return tx;
      },
      close() {
        conn.closed = true;
        conns.get(name).delete(conn);
      },
    };
    return conn;
  }

  const indexedDB = {
    open(name, version = 1) {
      const req = makeRequest();
      if (hang) return req;
      later(() => {
        if (failOpenWith) {
          req.error = domError(failOpenWith);
          return req.onerror && req.onerror({ target: req });
        }
        let db = dbs.get(name);
        const upgrade = !db || db.version < version;
        if (!db) dbs.set(name, (db = { version: 0, stores: new Map() }));
        const conn = connection(name);
        if (!conns.has(name)) conns.set(name, new Set());
        conns.get(name).add(conn);
        req.result = conn;
        if (upgrade) {
          db.version = version;
          if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
        }
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
    deleteDatabase(name) {
      const req = makeRequest();
      later(() => {
        [...(conns.get(name) || [])].forEach(c => c.onversionchange && c.onversionchange({}));
        dbs.delete(name);
        conns.delete(name);
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
    databases: () => Promise.resolve([...dbs.keys()].map(name => ({ name, version: dbs.get(name).version }))),
  };

  return {
    indexedDB,
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
      later(run);
    },
    closeTab(conn) {
      conn.dead = true;
      if (running && running.conn === conn && !running.over) {
        running.over = true; // never commits, and no callback of its runs
        running = null;
        later(run);
      }
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].conn === conn) queue.splice(i, 1);
    },
    connections: name => [...(conns.get(name) || [])],
    failNextCommit(name) {
      failCommit = name;
    },
    failCommits(name) {
      failAlways = name;
    },
    failOpen(name) {
      failOpenWith = name;
    },
    hangOpen(on = true) {
      hang = on;
    },
    async settle() {
      for (let quiet = 0; quiet < 3;) {
        await tick();
        quiet = busy === 0 && !running && (paused || queue.length === 0) ? quiet + 1 : 0;
      }
    },
    dumpKeys(db, store) {
      const d = dbs.get(db);
      const def = d && d.stores.get(store);
      return def ? [...def.records.keys()].sort(compare).map(unk) : [];
    },
    dump(db, store) {
      const d = dbs.get(db);
      const def = d && d.stores.get(store);
      if (!def) return [];
      return [...def.records.entries()].sort((x, y) => compare(x[0], y[0])).map(([, v]) => structuredClone(v));
    },
  };
}
