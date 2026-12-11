// @ts-check
/* shared/outbox-idb-store.js — the outbox's store on IndexedDB, as shared/outbox-store.js opens it
 *
 * The database, its records, its versions and its notes are described at the
 * top of shared/outbox-idb.js and shared/outbox-notes.js. This file is the
 * store the mirror (shared/outbox-mirror.js) works through:
 *
 *   load(cb)       once: everything, with each note whose entry is not stored
 *                  put back (oldest first) in the same transaction.
 *   apply(w, cb)   one readwrite transaction; cb after it commits, with what
 *                  was lost, and what it changed (effect) or, if another tab
 *                  wrote since this one last looked, everything (snapshot).
 *   onChange(fn)   another tab's commit, as its writes (when this tab's copy
 *                  was at the version before it) or as everything, read again.
 *   whenReady(cb)  after load and the first adopt.
 *   adopt(cb)      the old localStorage outbox taken in, when no tab holds its
 *                  lock; at start, and when this tab becomes the sender.
 *   clear()        everything, and every note.
 *
 * Before the database answers, calls wait for it. If it will not open
 * (IndexedDB missing in a private window, or refused), the store becomes the
 * localStorage one: what waited is done there, in order, and `sync` turns
 * true, so the mirror reads it again before each read as it does on
 * localStorage. Sign Out deletes the database (shared/supabase.js): the
 * connection closes when asked to, and calls after that answer with an error.
 */
import { OutboxIdb } from './outbox-idb.js';
import { OutboxNotes } from './outbox-notes.js';

/**
 * Sends Sentry a count, never an entry: entries hold student data.
 * @param {string} message
 */
function report(message) {
  console.warn('[v2Queue] ' + message);
  const w = /** @type {any} */ (window);
  if (w.Sentry && typeof w.Sentry.captureMessage === 'function')
    w.Sentry.captureMessage('Outbox ' + message, 'warning');
}

/**
 * @param {() => OutboxBackend} localStore opens the localStorage store
 * @returns {OutboxBackend}
 */
export function idbStore(localStore) {
  /** @type {IDBDatabase | null} */
  let db = null;
  let closed = false;
  /** @type {OutboxBackend | null} */
  let fell = null; // the localStorage store, once IndexedDB would not open
  /** @type {Array<() => void>} */
  let waiting = [];
  let lastSeen = -1; // the store's version this tab's copy is at
  /** @type {Array<(change: OutboxChange) => void>} */
  const changeFns = [];
  /** @type {Array<() => void>} */
  let readyFns = [];
  let ready = false;
  /** @type {Set<string>} */
  const mine = new Set(); // ids whose note this tab wrote, not yet committed
  /** @type {BroadcastChannel | null} */
  let channel = null;
  let syncing = false;
  let again = false;

  /** @type {OutboxBackend} */
  const store = {
    kind: 'idb',
    sync: false,
    load: load,
    apply: apply,
    onChange: fn => void changeFns.push(fn),
    clear: clear,
    whenReady: cb => (ready ? cb() : void readyFns.push(cb)),
    adopt: adopt,
  };

  OutboxIdb.open().then(
    function (d) {
      db = d;
      d.onversionchange = function () {
        d.close(); // Sign Out deletes the database; nothing here holds it open
        db = null;
        closed = true;
      };
      openChannel();
      const run = waiting;
      waiting = [];
      run.forEach(fn => fn());
    },
    function (e) {
      console.warn('[v2Queue] IndexedDB would not open; the outbox stays in localStorage:', e);
      fell = localStore();
      store.kind = 'local';
      store.sync = true;
      const run = waiting;
      waiting = [];
      run.forEach(fn => fn());
    },
  );

  /** @param {() => void} fn */
  function whenOpen(fn) {
    if (db || fell || closed) fn();
    else waiting.push(fn);
  }

  /** @param {OutboxChange} change */
  function emit(change) {
    changeFns.forEach(fn => fn(change));
  }

  function setReady() {
    ready = true;
    const fns = readyFns;
    readyFns = [];
    fns.forEach(fn => fn());
  }

  function openChannel() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      channel = new BroadcastChannel(OutboxIdb.CHANNEL);
      channel.onmessage = function (e) {
        const m = e && e.data;
        if (!m || m.type !== 'store' || typeof m.va !== 'number') return;
        if (m.va <= lastSeen) return; // already in this tab's copy
        if (m.vb === lastSeen && Array.isArray(m.writes)) {
          lastSeen = m.va;
          return emit({ effect: m.writes });
        }
        resync();
      };
    } catch (e) {
      channel = null;
    }
  }

  /**
   * @param {number} vb
   * @param {number} va
   * @param {OutboxWrite[] | null} writes null: read everything again
   */
  function tell(vb, va, writes) {
    try {
      if (channel) channel.postMessage({ type: 'store', vb: vb, va: va, writes: writes });
    } catch (e) {
      /* channel closed */
    }
  }

  /* Another tab wrote and this copy is not at the version before: read everything again, once at a time. */
  function resync() {
    if (syncing) return void (again = true);
    if (!db) return;
    syncing = true;
    const t = db.transaction(['q', 'dead', 'meta'], 'readonly');
    /** @type {OutboxContents | null} */
    let snap = null;
    let v = -1;
    const getV = t.objectStore('meta').get('v');
    getV.onsuccess = function () {
      v = getV.result || 0;
      if (v !== lastSeen) OutboxIdb.readAll(t, all => (snap = all));
    };
    t.oncomplete =
      t.onabort =
      t.onerror =
        function () {
          syncing = false;
          if (snap && v > lastSeen) {
            lastSeen = v;
            emit({ snapshot: snap });
          }
          if (again) {
            again = false;
            resync();
          }
        };
  }

  /** @param {(part: OutboxContents) => void} cb */
  function load(cb) {
    whenOpen(function () {
      if (fell) return finishLocal(cb);
      if (!db) return cb({ entries: [], dead: [], last_flush_at: null });
      const t = db.transaction(['q', 'dead', 'meta'], 'readwrite');
      /** @type {OutboxContents} */
      let all = {};
      /** @type {QueueEntry[]} */
      const back = [];
      let vb = 0;
      const getV = t.objectStore('meta').get('v');
      getV.onsuccess = function () {
        vb = getV.result || 0;
        OutboxIdb.readAll(t, function (got) {
          all = got;
          const stored = new Set((got.entries || []).map(e => String(e.id)));
          OutboxNotes.all().forEach(function (e) {
            if (stored.has(String(e.id)) || mine.has(String(e.id))) return;
            stored.add(String(e.id));
            back.push(e);
            t.objectStore('q').add({ id: String(e.id), entry: e });
          });
          if (back.length) t.objectStore('meta').put(vb + 1, 'v');
        });
      };
      t.oncomplete = function () {
        lastSeen = back.length ? vb + 1 : vb;
        (all.entries || []).concat(back).forEach(e => mine.has(String(e.id)) || OutboxNotes.drop(String(e.id)));
        if (back.length) {
          all.entries = (all.entries || []).concat(back);
          tell(
            vb,
            vb + 1,
            back.map(e => ({ store: 'q', op: 'add', entry: e })),
          );
        }
        cb(all);
        adopt(setReady);
      };
      t.onabort = t.onerror = function () {
        console.warn('[v2Queue] the outbox could not be read:', t.error);
        cb({ entries: [], dead: [], last_flush_at: null });
        setReady();
      };
    });
  }

  /* IndexedDB would not open: everything waited for is done on localStorage, and so is what comes after. */
  /** @param {(part: OutboxContents) => void} cb */
  function finishLocal(cb) {
    /** @type {OutboxBackend} */ (fell).load(cb);
    setReady();
  }

  /**
   * Rule 1 and 3 of the notes, before the transaction: a new entry's note is written, and a deleted entry's removed
   * (unless its own add has not committed: that commit removes it, and comes first).
   * @param {OutboxWrite[]} writes
   */
  function notesBefore(writes) {
    writes.forEach(function (w) {
      if (w.store !== 'q') return;
      if (w.op === 'add' || w.op === 'take') {
        const e = /** @type {QueueEntry} */ (w.entry);
        if (OutboxNotes.put(e)) mine.add(String(e.id));
      }
      const gone = w.op === 'del' || (w.op === 'take' && w.expect) ? /** @type {QueueEntry} */ (w.expect) : null;
      if (gone && !mine.has(String(gone.id))) OutboxNotes.drop(String(gone.id));
    });
  }

  /**
   * @param {OutboxWrite[]} writes
   * @param {(answer: OutboxAnswer) => void} cb
   */
  function apply(writes, cb) {
    if (!fell) notesBefore(writes);
    whenOpen(function () {
      if (fell) return fell.apply(writes, cb);
      if (!db) return cb({ lost: [], error: new Error('The outbox store is closed') });
      run(db, writes, cb);
    });
  }

  /**
   * One transaction: the version, then each write, compare-and-set, then the version again and, when another tab
   * wrote since this one last looked, everything.
   * @param {IDBDatabase} d
   * @param {OutboxWrite[]} writes
   * @param {(answer: OutboxAnswer) => void} cb
   */
  function run(d, writes, cb) {
    const t = d.transaction(['q', 'dead', 'meta'], 'readwrite');
    /** @type {OutboxLost[]} */
    const lost = [];
    /** @type {OutboxWrite[]} */
    const effect = [];
    /** @type {OutboxContents | null} */
    let snap = null;
    let vb = 0;
    const counter = { at: 0 };
    const meta = t.objectStore('meta');
    /** @param {number} i */
    function next(i) {
      if (i >= writes.length) {
        meta.put(counter.at, 'at');
        meta.put(vb + 1, 'v');
        if (vb !== lastSeen) OutboxIdb.readAll(t, all => (snap = all));
        return;
      }
      const w = writes[i];
      /** @param {OutboxLost | null} l @param {OutboxWrite | null} e */
      const then = function (l, e) {
        if (l) lost.push(l);
        else if (e) effect.push(e);
        next(i + 1);
      };
      if (w.store === 'meta') {
        meta.put(w.last_flush_at, 'last_flush_at');
        return then(null, { store: 'meta', last_flush_at: w.last_flush_at });
      }
      if (w.op === 'save' || !w.op) return next(i + 1);
      if (w.store === 'q') OutboxIdb.writeQ(t, w, then);
      else OutboxIdb.writeDead(t, w, counter, then);
    }
    const getV = meta.get('v');
    getV.onsuccess = function () {
      vb = getV.result || 0;
      const getAt = meta.get('at');
      getAt.onsuccess = function () {
        counter.at = getAt.result || 0;
        next(0);
      };
    };
    t.oncomplete = function () {
      lastSeen = vb + 1;
      writes.forEach(function (w) {
        if (w.store !== 'q' || !(w.op === 'add' || w.op === 'take')) return;
        const id = String(/** @type {QueueEntry} */ (w.entry).id);
        mine.delete(id);
        OutboxNotes.drop(id); // rule 2: stored, or refused for good (its id holds another write)
      });
      tell(vb, vb + 1, snap ? null : effect);
      cb(snap ? { lost: lost, error: null, snapshot: snap } : { lost: lost, error: null, effect: effect });
    };
    t.onabort = t.onerror = function () {
      const error = t.error || new Error('The outbox store failed');
      t.oncomplete = t.onabort = t.onerror = null;
      cb({ lost: [], error: error });
    };
  }

  function clear() {
    OutboxNotes.all().forEach(e => OutboxNotes.drop(String(e.id)));
    mine.clear();
    whenOpen(function () {
      if (fell) return fell.clear();
      if (!db) return;
      const t = db.transaction(['q', 'dead', 'meta'], 'readwrite');
      let vb = 0;
      const getV = t.objectStore('meta').get('v');
      getV.onsuccess = function () {
        vb = getV.result || 0;
        t.objectStore('q').clear();
        t.objectStore('dead').clear();
        t.objectStore('meta').delete('last_flush_at');
        t.objectStore('meta').put(vb + 1, 'v');
      };
      t.oncomplete = function () {
        lastSeen = vb + 1;
        tell(vb, vb + 1, null);
        emit({ snapshot: { entries: [], dead: [], last_flush_at: null } });
      };
    });
  }

  /** @param {(taken: boolean) => void} [cb] */
  function adopt(cb) {
    const done = cb || function () {};
    if (fell || !db) return done(false);
    OutboxNotes.lockFree(OutboxNotes.OLD, function (free) {
      const old = free && db ? OutboxNotes.readOld() : null;
      if (!old || (old.text.q === null && old.text.dead === null)) return done(false);
      takeOld(/** @type {IDBDatabase} */ (db), old, done);
    });
  }

  /**
   * The old outbox's entries into this store, each one whose id it does not hold, after those it has, in their order.
   * @param {IDBDatabase} d
   * @param {ReturnType<typeof OutboxNotes.readOld>} old
   * @param {(taken: boolean) => void} done
   */
  function takeOld(d, old, done) {
    const t = d.transaction(['q', 'dead', 'meta'], 'readwrite');
    let vb = 0;
    /** @type {OutboxContents | null} */
    let snap = null;
    const meta = t.objectStore('meta');
    const getV = meta.get('v');
    getV.onsuccess = function () {
      vb = getV.result || 0;
      const getAt = meta.get('at');
      getAt.onsuccess = function () {
        let at = getAt.result || 0;
        OutboxIdb.readAll(t, function (all) {
          const has = new Set((all.entries || []).map(e => String(e.id)));
          const hasDead = new Set((all.dead || []).map(e => String(e.id)));
          old.entries.forEach(e => has.has(String(e.id)) || t.objectStore('q').add({ id: String(e.id), entry: e }));
          old.dead.forEach(
            e => hasDead.has(String(e.id)) || t.objectStore('dead').put({ id: String(e.id), at: ++at, entry: e }),
          );
          if (old.last_flush_at && !(String(all.last_flush_at || '') >= old.last_flush_at))
            meta.put(old.last_flush_at, 'last_flush_at');
          meta.put(at, 'at');
          meta.put(vb + 1, 'v');
          OutboxIdb.readAll(t, got => (snap = got));
        });
      };
    };
    t.oncomplete = function () {
      lastSeen = vb + 1;
      tell(vb, vb + 1, null);
      if (snap) emit({ snapshot: snap });
      if (old.repeated) report('took in an older outbox and left out ' + old.repeated + ' repeated id(s)');
      // An old tab that wrote meanwhile keeps its value; its entries come in the next time.
      OutboxNotes.dropOld(old.text);
      done(true);
    };
    t.onabort = t.onerror = function () {
      done(false);
    };
  }

  return store;
}

/**
 * The switch is off: whatever an earlier page left in fv-outbox goes to the localStorage outbox first, so no save is
 * left behind, once no tab on IndexedDB holds its lock. cb(moved) either way.
 * @param {(moved: number) => void} cb
 */
export function moveBack(cb) {
  if (typeof indexedDB === 'undefined' || !indexedDB) return cb(0);
  OutboxNotes.lockFree(OutboxNotes.NEW, function (free) {
    if (!free) return cb(0);
    OutboxIdb.open().then(
      function (d) {
        const t = d.transaction(['q', 'dead', 'meta'], 'readwrite');
        let moved = 0;
        OutboxIdb.readAll(t, function (all) {
          moved = (all.entries || []).length + (all.dead || []).length;
          if (!moved) return;
          if (!putBack(all)) return void (moved = 0);
          t.objectStore('q').clear();
          t.objectStore('dead').clear();
        });
        t.oncomplete =
          t.onabort =
          t.onerror =
            function () {
              d.close();
              cb(moved);
            };
      },
      () => cb(0),
    );
  });
}

/**
 * fv-outbox's lists added to the localStorage values, after what they hold, ids they hold left out. False when
 * localStorage had no room: then fv-outbox keeps them.
 * @param {OutboxContents} all
 */
function putBack(all) {
  const old = OutboxNotes.readOld();
  const has = new Set(old.entries.map(e => String(e.id)));
  const hasDead = new Set(old.dead.map(e => String(e.id)));
  const entries = old.entries.concat((all.entries || []).filter(e => !has.has(String(e.id))));
  const dead = old.dead.concat((all.dead || []).filter(e => !hasDead.has(String(e.id))));
  try {
    const q = { entries: entries, last_flush_at: old.last_flush_at || all.last_flush_at || null };
    localStorage.setItem(OutboxNotes.OLD.q, JSON.stringify(q));
    localStorage.setItem(OutboxNotes.OLD.dead, JSON.stringify(dead));
    return true;
  } catch (e) {
    console.warn('[v2Queue] the outbox could not move back to localStorage:', e);
    return false;
  }
}
