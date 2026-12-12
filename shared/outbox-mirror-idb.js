// @ts-check
/* shared/outbox-mirror-idb.js — the tab's copy of an outbox store that answers late (IndexedDB)
 *
 * shared/outbox-mirror.js hands a store that does not answer at once to this
 * copy (docs/plans/outbox-indexeddb-plan.md, "A copy in memory, and a store
 * behind it"). It holds:
 *   base     the store as it last told this tab: loaded once, then each of
 *            this tab's answers and each other tab's change laid on it in the
 *            order the store gives them (shared/outbox-idb-store.js keeps that
 *            order with a version), or everything when it says so.
 *   pending  this tab's saves the store has not answered, in order.
 * A read is base with the pending saves laid over it, each checked as the
 * store will check it, so a read just after a save sees it and never waits.
 *
 * A save the store could not keep (a full device: a quota error is the
 * store's storage_full) stays in pending, so this tab still has it and sends
 * it, and is asked of the store again with the next save or change.
 * storageFull() says so until a save is kept. Its new entries are also in
 * their notes, where localStorage had room (shared/outbox-notes.js).
 */
import { OutboxStore } from './outbox-store.js';

/** @typedef {{ q: QueueEntry[], dead: QueueEntry[], lastFlushAt: string | null | undefined }} Lists */
/** @typedef {{ writes: OutboxWrite[], failed: boolean, done: ((a: OutboxAnswer) => void) | null }} Batch */

/** @param {OutboxContents} c @returns {Lists} */
function fromContents(c) {
  return { q: c.entries || [], dead: c.dead || [], lastFlushAt: c.last_flush_at || null };
}

/**
 * The store's own changes, as it applied them, laid on `lists`: places are ids (the store holds each id once).
 * @param {Lists} lists
 * @param {OutboxWrite[] | undefined} effect
 * @returns {Lists}
 */
function laid(lists, effect) {
  const out = { q: lists.q.slice(), dead: lists.dead.slice(), lastFlushAt: lists.lastFlushAt };
  (effect || []).forEach(function (w) {
    if (w.store === 'meta') return void (out.lastFlushAt = w.last_flush_at);
    const list = w.store === 'q' ? out.q : out.dead;
    const i = w.op === 'add' ? -1 : list.findIndex(e => String(e.id) === w.name);
    if (w.op === 'add') list.push(/** @type {QueueEntry} */ (w.entry));
    else if (w.op === 'put' && i >= 0) list[i] = /** @type {QueueEntry} */ (w.entry);
    else if (w.op === 'del' && i >= 0) list.splice(i, 1);
  });
  return out;
}

/** The copy of one tab (see the top of this file). */
class LateMirror {
  /**
   * @param {OutboxBackend} store
   * @param {(lost: OutboxLost[], changed: boolean) => void} onLost
   * @param {() => void} onChange
   * @param {(lost: OutboxLost[], writes: OutboxWrite[]) => boolean} changed
   */
  constructor(store, onLost, onChange, changed) {
    this.store = store;
    this.onLost = onLost;
    this.changed = changed;
    /** @type {Lists} */
    this.base = { q: [], dead: [], lastFlushAt: null };
    /** @type {Batch[]} */
    this.pending = [];
    /** @type {{ lists: Lists, text: { q?: string, dead?: string } } | null} */
    this.view = null;
    this.full = false;
    store.load(c => {
      this.base = fromContents(c);
      this.view = null;
      // Notes the store could not put back (a full device): this tab keeps them, as a save it could not keep.
      if (c.unstored && c.unstored.length)
        this.holdWrites(
          c.unstored.map(e => ({ store: 'q', op: 'add', entry: e })),
          null,
        );
      onChange();
    });
    store.onChange(change => {
      this.base = change.snapshot ? fromContents(change.snapshot) : laid(this.base, change.effect);
      this.view = null;
      this.pending.filter(b => b.failed).forEach(b => this.ask(b)); // the device may have room now
      onChange();
    });
  }

  /** The base with every pending save laid over it, each checked as the store will check it. */
  current() {
    if (this.view) return this.view;
    let lists = this.base;
    this.pending.forEach(function (b) {
      lists = {
        q: OutboxStore.applied(lists.q, b.writes, 'q').list,
        dead: OutboxStore.applied(lists.dead, b.writes, 'dead').list,
        lastFlushAt: b.writes.reduce((at, w) => (w.store === 'meta' ? w.last_flush_at : at), lists.lastFlushAt),
      };
    });
    return (this.view = { lists: lists, text: {} });
  }

  /**
   * A copy for a reader: it may change it, and nothing it changes reaches the copy.
   * @param {'q' | 'dead'} name
   * @returns {QueueEntry[]}
   */
  copy(name) {
    const v = this.current();
    const text = v.text[name] || (v.text[name] = JSON.stringify(v.lists[name]));
    return JSON.parse(text);
  }

  queue() {
    return { entries: this.copy('q'), last_flush_at: /** @type {string | null} */ (this.current().lists.lastFlushAt) };
  }

  failed() {
    return this.copy('dead');
  }

  /** @param {Batch} batch */
  ask(batch) {
    batch.failed = false;
    this.store.apply(batch.writes, a => this.answered(batch, a));
  }

  /**
   * @param {Batch} batch
   * @param {OutboxAnswer} a
   */
  answered(batch, a) {
    const done = batch.done;
    if (a.error) {
      this.full = this.full || /quota/i.test(String((a.error && /** @type {Error} */ (a.error).name) || a.error));
      console.warn('[v2Queue] the outbox store did not keep a save; it stays in this tab:', a.error);
      batch.failed = true;
      batch.done = null;
      if (done) done(a);
      return;
    }
    this.full = this.pending.some(b => b !== batch && b.failed);
    const at = this.pending.indexOf(batch);
    if (at >= 0) this.pending.splice(at, 1);
    this.base = a.snapshot ? fromContents(a.snapshot) : laid(this.base, a.effect);
    this.view = null;
    if (done) done(a);
    if (a.lost.length) this.onLost(a.lost, this.changed(a.lost, batch.writes));
  }

  /**
   * @param {'q' | 'dead'} name
   * @param {QueueEntry[]} after
   * @param {string | null | undefined} flushedAt
   * @param {(a: OutboxAnswer) => void} [done]
   * @returns {OutboxAnswer}
   */
  save(name, after, flushedAt, done) {
    const now = this.current().lists;
    const writes = OutboxStore.diff(name, now[name], after).filter(w => w.op !== 'save');
    if (name === 'q' && flushedAt !== now.lastFlushAt) writes.push({ store: 'meta', last_flush_at: flushedAt });
    /** @type {OutboxAnswer} */
    const none = { lost: [], error: null };
    if (!writes.length) {
      if (done) done(none);
      return none;
    }
    this.holdWrites(writes, done || null);
    return none;
  }

  /**
   * Writes laid over the copy until the store answers, after any it could not keep yet.
   * @param {OutboxWrite[]} writes
   * @param {Batch['done']} done
   */
  holdWrites(writes, done) {
    this.pending.filter(b => b.failed).forEach(b => this.ask(b));
    /** @type {Batch} */
    const batch = { writes: writes, failed: false, done: done };
    this.pending.push(batch);
    this.view = null;
    this.ask(batch);
  }

  clear() {
    this.store.clear();
    this.base = { q: [], dead: [], lastFlushAt: null };
    this.pending = [];
    this.view = null;
    this.full = false;
  }

  storageFull() {
    return this.full;
  }
}

export const OutboxMirrorIdb = {
  /**
   * @param {OutboxBackend} store
   * @param {(lost: OutboxLost[], changed: boolean) => void} onLost
   * @param {() => void} onChange
   * @param {(lost: OutboxLost[], writes: OutboxWrite[]) => boolean} changed
   */
  open: (store, onLost, onChange, changed) => new LateMirror(store, onLost, onChange, changed),
};
