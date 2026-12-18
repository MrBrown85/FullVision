// @ts-check
/* shared/outbox-idb-store.js — the outbox's store on IndexedDB, as shared/outbox-store.js opens it
 *
 * The database, its records, its versions and its notes are described at the
 * top of shared/outbox-idb.js and shared/outbox-notes.js. This file is the
 * store the mirror (shared/outbox-mirror.js) works through:
 *
 *   load(cb)       once: everything, read as soon as the database opens, with
 *                  the notes put back (shared/outbox-idb-first.js).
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
 * true. So it does when the open and first load take OutboxIdb.LIMIT_MS from
 * the first load() (Safari's IndexedDB has never answered), and `unread`
 * says IndexedDB may hold saves this page cannot read: they stay there for
 * the next page. Sign Out deletes the database (shared/supabase.js): the
 * connection closes when asked, and calls after that answer with an error.
 */
import { OutboxIdb } from './outbox-idb.ts';
import { OutboxFirst } from './outbox-idb-first.ts';
import { OutboxNotes } from './outbox-notes.ts';
import { OutboxOld } from './outbox-old.ts';

const EMPTY = () => ({ entries: [], dead: [], last_flush_at: null });

/** The store on IndexedDB for one tab (see the top of this file). */
class IdbStore {
  declare kind: 'local' | 'idb';
  declare sync: boolean;
  declare db: IDBDatabase | null;
  declare closed: boolean;
  declare fell: OutboxBackend | null;
  declare waiting: (() => void)[];
  declare lastSeen: number;
  declare changeFns: ((change: OutboxChange) => void)[];
  declare readyFns: (() => void)[];
  declare ready: boolean;
  declare mine: Set<string>;
  declare moving: Set<string>;
  declare channel: BroadcastChannel | null;
  declare syncing: boolean;
  declare again: boolean;
  declare unread: boolean;
  declare held: (() => void)[];
  declare loading: ((part: OutboxContents) => void) | null;
  declare reading: IDBTransaction | null;
  declare started: boolean;
  declare first: OutboxContents | null;
  declare missed: boolean;
  declare localStore: () => OutboxBackend;
  declare limit: number | undefined;
  /** @param localStore opens the localStorage store */
  constructor(localStore: () => OutboxBackend) {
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
    /** @type {Set<string>} ids moving to the failed list, not yet committed there: their notes stay till then */
    this.moving = new Set();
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
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.limit = undefined; // from the first load() on
    OutboxIdb.open().then(
      d => this.opened(d),
      e => this.fallBack(e),
    );
  }

  opened(d: IDBDatabase) {
    if (this.fell) return d.close(); // too late: this page is on localStorage
    this.db = d;
    d.onversionchange = () => {
      d.close(); // Sign Out deletes the database; nothing here holds it open
      this.db = null;
      this.closed = true;
    };
    this.openChannel();
    this.runWaiting();
    if (!this.started) OutboxFirst.read(this, d); // before anyone asks: load() takes what it read
  }

  /**
   * IndexedDB would not open, or did not answer in time (`unread`): this page keeps the outbox in localStorage.
   *
   */
  fallBack(e: unknown, unread?: boolean) {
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

  whenOpen(fn: () => void) {
    if (this.db || this.fell || this.closed) fn();
    else this.waiting.push(fn);
  }

  onChange(fn: (change: OutboxChange) => void) {
    this.changeFns.push(fn);
  }

  emit(change: OutboxChange) {
    if (!this.changeFns.length) this.missed = true; // read before anyone listened: load() reads it all again
    this.changeFns.forEach(fn => fn(change));
  }

  whenReady(cb: () => void) {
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
  heard(m: { type?: string; va?: number; vb?: number; writes?: OutboxWrite[] } | null | undefined) {
    if (!m || m.type !== 'store' || typeof m.va !== 'number') return;
    if (m.va <= this.lastSeen) return; // already in this tab's copy
    if (m.vb !== this.lastSeen || !Array.isArray(m.writes)) return this.resync();
    this.lastSeen = m.va;
    this.emit({ effect: m.writes });
  }

  /**
   *@param writes null: read everything again
   */
  tell(vb: number, writes: OutboxWrite[] | null) {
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
   **/
  catchUp(cb: () => void) {
    if (!this.db) return cb();
    const t = this.db.transaction(['q', 'dead', 'meta'], 'readonly');
    let snap: OutboxContents | null = null;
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

  load(cb: (part: OutboxContents) => void) {
    // A page busy loading its files runs no callback: when the time is up, a moment more lets any that waited run.
    const late = () => (this.limit = setTimeout(() => this.fallBack(new Error('no answer in time'), true), 100));
    if (!this.limit && !this.ready) this.limit = setTimeout(late, OutboxIdb.LIMIT_MS);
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
   * The first read is in: the notes of what it holds are removed, the caller has it, and the old outbox is taken in.
   *@param v the store's version it read
   */
  loaded(all: OutboxContents, v: number) {
    if (this.fell) return; // too late: this page is on localStorage, and IndexedDB is the next page's
    const cb = this.loading;
    this.loading = null;
    this.lastSeen = v;
    (all.entries || []).forEach(e => this.mine.has(String(e.id)) || OutboxNotes.drop(String(e.id)));
    if (cb) cb(all);
    else this.first = all; // for load()
    this.adopt(() => this.setReady());
  }

  apply(writes: OutboxWrite[], cb: (answer: OutboxAnswer) => void) {
    if (!this.fell && !this.closed) OutboxNotes.before(writes, this.mine, this.moving); // closed: Sign Out deleted the database
    const go = () => {
      // Handed to localStorage's outbox (IndexedDB gave up), as a commit would: their notes go, or the next page on
      // IndexedDB would put back and send again what this page sends from there.
      if (this.fell)
        return this.fell.apply(writes, a => {
          if (!a.error) OutboxNotes.kept(writes, this.mine, this.moving);
          cb(a);
        });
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
   **/
  run(db: IDBDatabase, writes: OutboxWrite[], cb: (answer: OutboxAnswer) => void) {
    const t = db.transaction(['q', 'dead', 'meta'], 'readwrite');
    const out = { lost: [] as OutboxLost[], effect: [] as OutboxWrite[], vb: 0 };
    let snap: OutboxContents | null = null;
    const meta = t.objectStore('meta');
    const getV = meta.get('v');
    getV.onsuccess = () => {
      out.vb = getV.result || 0;
      const getAt = meta.get('at');
      getAt.onsuccess = () => {
        const counter = { at: getAt.result || 0 };
        OutboxIdb.writeAll(t, writes, 0, counter, out, () => {
          meta.put(counter.at, 'at');
          meta.put(out.vb + 1, 'v');
          if (out.vb !== this.lastSeen) OutboxIdb.readAll(t, all => (snap = all));
        });
      };
    };
    const committed = () => {
      this.lastSeen = out.vb + 1;
      OutboxNotes.kept(writes, this.mine, this.moving); // rules 2, 3: stored, or refused for good (its id holds another write)
      this.tell(out.vb, out.effect);
      const answer = { lost: out.lost, error: null };
      cb(snap ? Object.assign(answer, { snapshot: snap }) : Object.assign(answer, { effect: out.effect }));
    };
    OutboxIdb.ended(t, committed, error => cb({ lost: [], error: error || new Error('The outbox store failed') }));
  }

  clear() {
    OutboxNotes.all().forEach(e => OutboxNotes.drop(String(e.id)));
    this.mine.clear();
    this.moving.clear();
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

  adopt(cb: (taken: boolean) => void) {
    const done = cb || function () {};
    const none = (o: ReturnType<typeof OutboxOld.readOld>) => o.text.q === null && o.text.dead === null;
    // No old outbox (nearly always): no need to ask which locks are held.
    if (this.fell || !this.db || none(OutboxOld.readOld())) return done(false);
    OutboxOld.lockFree(OutboxOld.OLD, free => {
      const old = free && this.db ? OutboxOld.readOld() : null;
      if (!old || none(old)) return done(false);
      OutboxOld.takeOld(this, this.db as IDBDatabase, old, done);
    });
  }
}

/**
 * @param localStore opens the localStorage store
 **/
export function idbStore(localStore: () => OutboxBackend): OutboxBackend {
  return new IdbStore(localStore);
}
