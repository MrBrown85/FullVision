// @ts-check
/* shared/outbox-idb-first.js — the first read of the outbox's store on IndexedDB (shared/outbox-idb-store.js)
 *
 * It starts as soon as the database opens. In the same transaction it puts
 * back every note whose entry is not stored, oldest first (rule 4 of
 * shared/outbox-notes.js). If that fails (putting back grew a full device),
 * it reads again without writing: each such note's entry comes as
 * `unstored`, for the tab to keep and ask the store again, and the note
 * stays until then. If that fails too, the page keeps the outbox in
 * localStorage (fallBack). Either way the store's loaded() has what it read.
 */
import { OutboxIdb } from './outbox-idb.js';
import { OutboxNotes } from './outbox-notes.js';

/**
 * What the first read uses of the store.
 * @typedef {{ mine: Set<string>, db: IDBDatabase | null, reading: IDBTransaction | null, started: boolean,
 *   tell: (vb: number, writes: OutboxWrite[]) => void, loaded: (all: OutboxContents, v: number) => void,
 *   fallBack: (e: unknown, unread?: boolean) => void }} FirstStore
 */

/**
 * The first read, with the notes put back.
 * @param {FirstStore} store
 * @param {IDBDatabase} db
 */
function readFirst(store, db) {
  store.started = true;
  // With no earlier page's note to put back (this tab's own go with its writes), it writes nothing: a readonly read
  // does not wait behind other tabs' writes.
  const notes = OutboxNotes.all().filter(e => !store.mine.has(String(e.id)));
  const t = (store.reading = db.transaction(['q', 'dead', 'meta'], notes.length ? 'readwrite' : 'readonly'));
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
      // In the queue or the failed list: a note whose entry moved to the failed list is not put back (a tab opening as
      // another fails a mark would otherwise send it again).
      const stored = new Set((got.entries || []).concat(got.dead || []).map(e => String(e.id)));
      notes.forEach(e => {
        if (stored.has(String(e.id)) || store.mine.has(String(e.id))) return;
        stored.add(String(e.id));
        back.push(e);
        t.objectStore('q').add({ id: String(e.id), entry: e });
      });
      if (back.length) t.objectStore('meta').put(vb + 1, 'v');
    });
  };
  const done = () => {
    all.entries = (all.entries || []).concat(back);
    if (back.length)
      store.tell(
        vb,
        back.map(e => ({ store: 'q', op: 'add', entry: e })),
      );
    store.loaded(all, back.length ? vb + 1 : vb);
  };
  OutboxIdb.ended(t, done, error => {
    console.warn('[v2Queue] the outbox could not be read with its notes put back; reading it without:', error);
    if (store.db === db) readAgain(store, db);
  });
}

/**
 * The first read again, writing nothing.
 * @param {FirstStore} store
 * @param {IDBDatabase} db
 */
function readAgain(store, db) {
  const t = (store.reading = db.transaction(['q', 'dead', 'meta'], 'readonly'));
  /** @type {OutboxContents} */
  let all = {};
  let v = 0;
  const getV = t.objectStore('meta').get('v');
  getV.onsuccess = () => {
    v = getV.result || 0;
    OutboxIdb.readAll(t, got => (all = got));
  };
  const done = () => {
    const stored = new Set((all.entries || []).map(e => String(e.id)));
    all.unstored = OutboxNotes.all().filter(e => !stored.has(String(e.id)) && !store.mine.has(String(e.id)));
    store.loaded(all, v);
  };
  OutboxIdb.ended(t, done, error => store.db === db && store.fallBack(error, true));
}

export const OutboxFirst = { read: readFirst };
