// @ts-check
/* shared/outbox-idb-store.js — the outbox's store on IndexedDB, as shared/outbox-store.js opens it
 *
 * The database, its records, its versions and its notes are described at the
 * top of shared/outbox-idb.js and shared/outbox-notes.js. This file is the
 * store the mirror (shared/outbox-mirror.js) works through:
 *
 *   load(cb)       once: everything, with each note whose entry is not stored
 *                  put back (oldest first) in the same transaction. The read
 *                  starts as soon as the database opens, before anyone asks:
 *                  a page opens its store early (shared/outbox-store.js).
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
 * Calls wait for the database to open, and writes for the first load. If it
 * will not open (a private window), the store becomes the localStorage one:
 * what waited is done there, in order, after reading it, and `sync` turns
 * true. So it does when the open and the first load take longer than
 * OutboxIdb.LIMIT_MS (an IndexedDB that never answers, as Safari's has done):
 * then `unread` is true, for IndexedDB may hold saves this page cannot read.
 * The page leaves them there for the next page, writing nothing to the
 * database. A first read whose put-back fails (a full device) is read again
 * without it, and the notes it could not put back come with what it read
 * (`unstored`) for this tab to keep and ask again. Sign Out deletes the
 * database (shared/supabase.js): the connection closes when asked, and calls
 * after that answer with an error.
 */
import { OutboxIdb } from './outbox-idb.js';
import { OutboxNotes } from './outbox-notes.js';
import { OutboxOld } from './outbox-old.js';

const EMPTY = () => ({ entries: [], dead: [], last_flush_at: null });

/** The store on IndexedDB for one tab (see the top of this file). */
class IdbStore {
  /** @param {() => OutboxBackend} localStore opens the localStorage store */
  constructor(localStore) {
    /** @type {'local' | 'idb'} */
    this.kind = 'idb';
    this.sync = false;
    /** @type {IDBDatabase | null} */
    this.db = null;
    this.closed = false;
    /** @type {OutboxBackend | null} the localStorage store, once IndexedDB would not open */
    this.fell = null;
    /** @type {Array<() => void>} */
    this.waiting = [];
    this.lastSeen = -1; // the store's version this tab's copy is at
    /** @type {Array<(change: OutboxChange) => void>} */
    this.changeFns = [];
    /** @type {Array<() => void>} */
    this.readyFns = [];
    this.ready = false;
    /** @type {Set<string>} ids whose note this tab wrote, not yet committed */
    this.mine = new Set();
    /** @type {BroadcastChannel | null} */
    this.channel = null;
    this.syncing = false;
    this.again = false;
    this.unread = false;
    /** @type {Array<() => void>} writes asked before the first load, in order */
    this.held = [];
    /** @type {((part: OutboxContents) => void) | null} the first load's caller, while it reads */
    this.loading = null;
    /** @type {IDBTransaction | null} the first read or the old outbox's take-in, until ready */
    this.reading = null;
    this.started = false; // the first read
    /** @type {OutboxContents | null} the first read, read before load() asked for it */
    this.first = null;
    this.missed = false; // a change told before this tab's copy listened
    this.localStore = localStore;
    this.limit = setTimeout(() => this.fallBack(new Error('no answer in time'), true), OutboxIdb.LIMIT_MS);
    OutboxIdb.open().then(
      d => this.opened(d),
      e => this.fallBack(e),
    );
  }

  /** @param {IDBDatabase} d */
  opened(d) {
    if (this.fell) return d.close(); // too late: this page is on localStorage
    this.db = d;
    d.onversionchange = () => {
      d.close(); // Sign Out deletes the database; nothing here holds it open
      this.db = null;
      this.closed = true;
    };
    this.openChannel();
    this.runWaiting();
    if (!this.started) this.readFirst(d); // before anyone asks: load() takes what it read
  }

  /**
   * IndexedDB would not open, or did not answer in time (`unread`): this page keeps the outbox in localStorage.
   * @param {unknown} e
   * @param {boolean} [unread]
   */
  fallBack(e, unread) {
    if (this.fell || this.ready) return;
    console.warn('[v2Queue] IndexedDB would not open or read; the outbox stays in localStorage:', e);
    const fell = (this.fell = this.localStore());
    fell.load(() => {}); // what it holds, so the writes that waited are compared with it
    this.kind = 'local';
    this.sync = true;
    this.unread = !!unread;
    try {
      if (this.reading) this.reading.abort(); // the first read, or the old outbox's take-in, still running
    } catch (_) {
      /* it has committed */
    }
    if (this.db) this.db.close(); // what IndexedDB holds is the next page's
    if (this.channel) this.channel.close();
    this.db = this.channel = null;
    const cb = this.loading;
    this.loading = null;
    this.runWaiting();
    if (cb) this.load(cb);
    this.setReady(); // a first read already handed over, its old outbox still being taken in
  }

  runWaiting() {
    const run = this.waiting;
    this.waiting = [];
    run.forEach(fn => fn());
  }

  /** @param {() => void} fn */
  whenOpen(fn) {
    if (this.db || this.fell || this.closed) fn();
    else this.waiting.push(fn);
  }

  /** @param {(change: OutboxChange) => void} fn */
  onChange(fn) {
    this.changeFns.push(fn);
  }

  /** @param {OutboxChange} change */
  emit(change) {
    if (!this.changeFns.length) this.missed = true; // read before anyone listened: load() reads it all again
    this.changeFns.forEach(fn => fn(change));
  }

  /** @param {() => void} cb */
  whenReady(cb) {
    if (this.ready) cb();
    else this.readyFns.push(cb);
  }

  setReady() {
    clearTimeout(this.limit);
    this.ready = true;
    this.reading = null;
    const held = this.held;
    this.held = [];
    held.forEach(fn => fn()); // first, in order: a write asked now goes after them
    const fns = this.readyFns;
    this.readyFns = [];
    fns.forEach(fn => fn());
  }

  openChannel() {
    if (!globalThis.BroadcastChannel) return;
    try {
      this.channel = new BroadcastChannel(OutboxIdb.CHANNEL);
      this.channel.onmessage = e => this.heard(e && e.data);
    } catch (e) {
      this.channel = null;
    }
  }

  /* Another tab committed: its writes as they are, when this copy is at the version before; else read everything. */
  /** @param {any} m */
  heard(m) {
    if (!m || m.type !== 'store' || typeof m.va !== 'number') return;
    if (m.va <= this.lastSeen) return; // already in this tab's copy
    if (m.vb !== this.lastSeen || !Array.isArray(m.writes)) return this.resync();
    this.lastSeen = m.va;
    this.emit({ effect: m.writes });
  }

  /**
   * @param {number} vb
   * @param {OutboxWrite[] | null} writes null: read everything again
   */
  tell(vb, writes) {
    try {
      if (this.channel) this.channel.postMessage({ type: 'store', vb: vb, va: vb + 1, writes: writes });
    } catch (e) {
      /* channel closed */
    }
  }

  /* Read everything again, once at a time. */
  resync() {
    if (this.syncing) return void (this.again = true);
    if (!this.db) return;
    this.syncing = true;
    this.catchUp(() => {
      this.syncing = false;
      if (!this.again) return;
      this.again = false;
      this.resync();
    });
  }

  /**
   * Reads the store now, in a transaction that comes after every write another tab had begun when this was asked, and
   * takes what it holds into this tab's copy if another tab wrote since. cb after.
   * @param {() => void} cb
   */
  catchUp(cb) {
    if (!this.db) return cb();
    const t = this.db.transaction(['q', 'dead', 'meta'], 'readonly');
    /** @type {OutboxContents | null} */
    let snap = null;
    let v = -1;
    const getV = t.objectStore('meta').get('v');
    getV.onsuccess = () => {
      v = getV.result || 0;
      if (v !== this.lastSeen) OutboxIdb.readAll(t, all => (snap = all));
    };
    OutboxIdb.ended(t, () => {
      if (snap && v > this.lastSeen) {
        this.lastSeen = v;
        this.emit({ snapshot: snap });
      }
      cb();
    });
  }

  /** @param {(part: OutboxContents) => void} cb */
  load(cb) {
    this.whenOpen(() => {
      if (this.fell) {
        this.fell.load(cb);
        return this.setReady();
      }
      if (!this.db) return cb(EMPTY());
      const first = this.first;
      this.first = null;
      if (!first) return void (this.loading = cb); // its read is running (opened)
      cb(first);
      if (!this.missed) return;
      this.missed = false;
      this.lastSeen = -1; // a change came before this tab's copy listened: read it all again
      this.resync();
    });
  }

  /**
   * The first read, with every note whose entry is not stored put back, oldest first, in the same transaction; then
   * the old outbox, if it may be taken; then ready. If it fails (putting back grew a full device), readAgain.
   * @param {IDBDatabase} db
   */
  readFirst(db) {
    this.started = true;
    const t = (this.reading = db.transaction(['q', 'dead', 'meta'], 'readwrite'));
    /** @type {OutboxContents} */
    let all = {};
    /** @type {QueueEntry[]} */
    const back = [];
    let vb = 0;
    const getV = t.objectStore('meta').get('v');
    getV.onsuccess = () => {
      vb = getV.result || 0;
      OutboxIdb.readAll(t, got => {
        all = got;
        const stored = new Set((got.entries || []).map(e => String(e.id)));
        OutboxNotes.all().forEach(e => {
          if (stored.has(String(e.id)) || this.mine.has(String(e.id))) return;
          stored.add(String(e.id));
          back.push(e);
          t.objectStore('q').add({ id: String(e.id), entry: e });
        });
        if (back.length) t.objectStore('meta').put(vb + 1, 'v');
      });
    };
    const read = () => {
      all.entries = (all.entries || []).concat(back);
      if (back.length)
        this.tell(
          vb,
          back.map(e => ({ store: 'q', op: 'add', entry: e })),
        );
      this.loaded(all, back.length ? vb + 1 : vb);
    };
    OutboxIdb.ended(t, read, error => {
      console.warn('[v2Queue] the outbox could not be read with its notes put back; reading it without:', error);
      if (this.db === db) this.readAgain(db);
    });
  }

  /**
   * The first read again, without writing: each note whose entry is not stored comes as `unstored`, and stays a note
   * until this tab's copy has it stored. If this fails too, the page keeps the outbox in localStorage (unread).
   * @param {IDBDatabase} db
   */
  readAgain(db) {
    const t = (this.reading = db.transaction(['q', 'dead', 'meta'], 'readonly'));
    /** @type {OutboxContents} */
    let all = {};
    let v = 0;
    const getV = t.objectStore('meta').get('v');
    getV.onsuccess = () => {
      v = getV.result || 0;
      OutboxIdb.readAll(t, got => (all = got));
    };
    const read = () => {
      const stored = new Set((all.entries || []).map(e => String(e.id)));
      all.unstored = OutboxNotes.all().filter(e => !stored.has(String(e.id)) && !this.mine.has(String(e.id)));
      this.loaded(all, v);
    };
    OutboxIdb.ended(t, read, error => this.db === db && this.fallBack(error, true));
  }

  /**
   * The first read is in: the notes of what it holds are removed, the caller has it, and the old outbox is taken in.
   * @param {OutboxContents} all
   * @param {number} v the store's version it read
   */
  loaded(all, v) {
    if (this.fell) return; // too late: this page is on localStorage, and IndexedDB is the next page's
    const cb = this.loading;
    this.loading = null;
    this.lastSeen = v;
    (all.entries || []).forEach(e => this.mine.has(String(e.id)) || OutboxNotes.drop(String(e.id)));
    if (cb) cb(all);
    else this.first = all; // for load()
    this.adopt(() => this.setReady());
  }

  /**
   * Rules 1 and 3 of the notes, before the transaction: a new entry's note is written, and a deleted entry's removed
   * (unless its own add has not committed: that commit removes it, and comes first).
   * @param {OutboxWrite[]} writes
   */
  notesBefore(writes) {
    writes.forEach(w => {
      if (w.store !== 'q') return;
      if (w.op === 'add' || w.op === 'take') {
        const e = /** @type {QueueEntry} */ (w.entry);
        if (OutboxNotes.put(e)) this.mine.add(String(e.id));
      }
      const gone = w.op === 'del' || (w.op === 'take' && w.expect) ? /** @type {QueueEntry} */ (w.expect) : null;
      if (gone && !this.mine.has(String(gone.id))) OutboxNotes.drop(String(gone.id));
    });
  }

  /**
   * @param {OutboxWrite[]} writes
   * @param {(answer: OutboxAnswer) => void} cb
   */
  apply(writes, cb) {
    if (!this.fell && !this.closed) this.notesBefore(writes); // closed: Sign Out deleted the database
    const go = () => {
      if (this.fell) return this.fell.apply(writes, cb);
      if (!this.db) return cb({ lost: [], error: new Error('The outbox store is closed') });
      this.run(this.db, writes, cb);
    };
    // After the first load: a write sent to a database whose read never ends would be stuck behind it.
    if (this.ready || this.fell || this.closed) go();
    else this.held.push(go);
  }

  /**
   * One transaction: the version, then each write, compare-and-set, then the version again and, when another tab
   * wrote since this one last looked, everything.
   * @param {IDBDatabase} db
   * @param {OutboxWrite[]} writes
   * @param {(answer: OutboxAnswer) => void} cb
   */
  run(db, writes, cb) {
    const t = db.transaction(['q', 'dead', 'meta'], 'readwrite');
    const out = { lost: /** @type {OutboxLost[]} */ ([]), effect: /** @type {OutboxWrite[]} */ ([]), vb: 0 };
    /** @type {OutboxContents | null} */
    let snap = null;
    const meta = t.objectStore('meta');
    const getV = meta.get('v');
    getV.onsuccess = () => {
      out.vb = getV.result || 0;
      const getAt = meta.get('at');
      getAt.onsuccess = () => {
        const counter = { at: getAt.result || 0 };
        this.each(t, writes, 0, counter, out, () => {
          meta.put(counter.at, 'at');
          meta.put(out.vb + 1, 'v');
          if (out.vb !== this.lastSeen) OutboxIdb.readAll(t, all => (snap = all));
        });
      };
    };
    const committed = () => {
      this.lastSeen = out.vb + 1;
      writes.forEach(w => {
        if (w.store !== 'q' || !(w.op === 'add' || w.op === 'take')) return;
        const id = String(/** @type {QueueEntry} */ (w.entry).id);
        this.mine.delete(id);
        OutboxNotes.drop(id); // rule 2: stored, or refused for good (its id holds another write)
      });
      this.tell(out.vb, out.effect);
      const answer = { lost: out.lost, error: null };
      cb(snap ? Object.assign(answer, { snapshot: snap }) : Object.assign(answer, { effect: out.effect }));
    };
    OutboxIdb.ended(t, committed, error => cb({ lost: [], error: error || new Error('The outbox store failed') }));
  }

  /**
   * The writes from `i` on, one after another in `t`, then `then`.
   * @param {IDBTransaction} t
   * @param {OutboxWrite[]} writes
   * @param {number} i
   * @param {{ at: number }} counter
   * @param {{ lost: OutboxLost[], effect: OutboxWrite[] }} out
   * @param {() => void} then
   * @returns {void}
   */
  each(t, writes, i, counter, out, then) {
    if (i >= writes.length) return then();
    const w = writes[i];
    /** @type {() => void} */
    const next = () => this.each(t, writes, i + 1, counter, out, then);
    /** @param {OutboxLost | null} l @param {OutboxWrite | null} e */
    const took = (l, e) => {
      if (l) out.lost.push(l);
      else if (e) out.effect.push(e);
      next();
    };
    if (w.store === 'meta') {
      t.objectStore('meta').put(w.last_flush_at, 'last_flush_at');
      return took(null, { store: 'meta', last_flush_at: w.last_flush_at });
    }
    if (w.op === 'save' || !w.op) return next();
    if (w.store === 'q') OutboxIdb.writeQ(t, w, took);
    else OutboxIdb.writeDead(t, w, counter, took);
  }

  clear() {
    OutboxNotes.all().forEach(e => OutboxNotes.drop(String(e.id)));
    this.mine.clear();
    this.whenOpen(() => {
      if (this.fell) return this.fell.clear();
      if (!this.db) return;
      const t = this.db.transaction(['q', 'dead', 'meta'], 'readwrite');
      let vb = 0;
      const getV = t.objectStore('meta').get('v');
      getV.onsuccess = () => {
        vb = getV.result || 0;
        t.objectStore('q').clear();
        t.objectStore('dead').clear();
        t.objectStore('meta').delete('last_flush_at');
        t.objectStore('meta').put(vb + 1, 'v');
      };
      const cleared = () => {
        this.lastSeen = vb + 1;
        this.tell(vb, null);
        this.emit({ snapshot: EMPTY() });
      };
      OutboxIdb.ended(t, cleared, error => console.warn('[v2Queue] the outbox could not be cleared:', error));
    });
  }

  /** @param {(taken: boolean) => void} [cb] */
  adopt(cb) {
    const done = cb || function () {};
    if (this.fell || !this.db) return done(false);
    OutboxOld.lockFree(OutboxOld.OLD, free => {
      const old = free && this.db ? OutboxOld.readOld() : null;
      if (!old || (old.text.q === null && old.text.dead === null)) return done(false);
      OutboxOld.takeOld(this, /** @type {IDBDatabase} */ (this.db), old, done);
    });
  }
}

/**
 * @param {() => OutboxBackend} localStore opens the localStorage store
 * @returns {OutboxBackend}
 */
export function idbStore(localStore) {
  return new IdbStore(localStore);
}
