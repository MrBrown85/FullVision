// @ts-check
/* shared/outbox-mirror.js — the tab's copy of the outbox's store (window.OutboxMirror)
 *
 * shared/offline-queue.js reads and changes the queue and the failed list
 * through this copy, and it hands the store (shared/outbox-store.js) the
 * difference as small writes (docs/plans/outbox-indexeddb-plan.md, "A copy in
 * memory, and a store behind it").
 *
 * Reads hand the caller lists of its own: on localStorage, the ones the store
 * has just parsed, so a read costs one parse, as before the store. The copy
 * keeps the value's text instead and parses it only when a save needs to
 * compare with it, so nothing a caller changes reaches the copy.
 *
 * A write the store did not apply (another tab changed or removed its entry
 * first) puts what the store holds into the copy, and onLost(lost, changed)
 * runs so the queue can look again; `changed` is false when what the store
 * holds is what this tab expected, so a store that refuses for no reason does
 * not set the queue looking again every tick.
 *
 * On IndexedDB (shared/outbox-mirror-idb.js) the store answers late. The copy
 * is then what the store last confirmed, with this tab's writes it has not
 * answered yet laid over it, so a read just after a save sees the save.
 * Another tab's changes come in through the store's onChange, and onChange
 * runs here so the queue can send them.
 */
import { OutboxStore } from './outbox-store.js';
import { OutboxMirrorIdb } from './outbox-mirror-idb.js';
import { OutboxOld } from './outbox-old.js';

export const OutboxMirror = (function () {
  'use strict';

  /**
   * One list of the copy: the store's text for it as last read, or the list as last saved, parsed when first needed.
   * @typedef {{ text: string | null, list: QueueEntry[] | null }} MirrorList
   */

  /**
   * @param {MirrorList} held
   * @param {'q' | 'dead'} name
   * @returns {QueueEntry[]}
   */
  function listOf(held, name) {
    if (!held.list) held.list = name === 'q' ? OutboxStore.queueOf(held.text).entries : OutboxStore.deadOf(held.text);
    return held.list;
  }

  /**
   * What the copy holds: each list, and the queue's last_flush_at.
   * @typedef {{ q: MirrorList, dead: MirrorList, lastFlushAt: string | null | undefined }} MirrorState
   */

  /** @returns {MirrorState} */
  function empty() {
    return { q: { text: null, list: [] }, dead: { text: null, list: [] }, lastFlushAt: null };
  }

  /**
   * Hands the store the writes that turn the copy's list into `after`, and takes its answer into the copy: what was
   * applied, and for a write that was not, what the store holds in its place.
   * @param {MirrorState} held
   * @param {OutboxBackend} store
   * @param {'q' | 'dead'} name
   * @param {QueueEntry[]} after
   * @param {string | null | undefined} flushedAt
   * @returns {OutboxAnswer}
   */
  function save(held, store, name, after, flushedAt) {
    const before = listOf(held[name], name);
    const writes = OutboxStore.diff(name, before, after);
    const meta = name === 'q' && flushedAt !== held.lastFlushAt;
    if (meta) writes.push({ store: 'meta', last_flush_at: flushedAt });
    /** @type {OutboxAnswer} */
    let answer = { lost: [], error: null };
    store.apply(writes, function (a) {
      answer = a; // localStorage answers at once
    });
    if (answer.error) return answer;
    held[name] = { text: null, list: OutboxStore.applied(before, writes, name, answer.lost).list };
    if (meta) held.lastFlushAt = flushedAt;
    return answer;
  }

  /**
   * Whether a lost write found something other than what it expected (another tab's change), or the same (a refusal
   * that changes nothing, after which looking again would only be refused again).
   * @param {OutboxLost[]} lost
   * @param {OutboxWrite[]} writes
   */
  function changed(lost, writes) {
    return lost.some(function (l) {
      const w = writes.filter(x => x.name === l.name && x.op !== 'add')[0];
      return !w || JSON.stringify(l.stored) !== JSON.stringify(w.expect);
    });
  }

  /**
   * @param {OutboxBackend} store
   * @param {(lost: OutboxLost[], changed: boolean) => void} onLost
   * @param {() => void} [onChange]
   * @returns {OutboxMirror}
   */
  function mirror(store, onLost, onChange) {
    // The late copy, for a store that does not answer at once (IndexedDB, and one still opening).
    const late = store.sync ? null : OutboxMirrorIdb.open(store, onLost, onChange || function () {}, changed);
    const later = /** @type {ReturnType<typeof OutboxMirrorIdb.open>} */ (late);
    let held = empty();

    /**
     * Read again each time: on localStorage this is how a tab sees another tab's writes (shared/outbox-store.js).
     * @param {'q' | 'dead'} name
     * @returns {OutboxContents}
     */
    function load(name) {
      /** @type {OutboxContents} */
      let part = {};
      store.load(p => (part = p), name);
      held[name] = { text: (part.text && part.text[name]) || null, list: null };
      if (name === 'q') held.lastFlushAt = part.last_flush_at;
      return part;
    }

    // Until the store is ready, and on IndexedDB after, the copy is the late one; localStorage reads again each time.
    return {
      queue: function () {
        if (!store.sync) return later.queue();
        const part = load('q');
        return { entries: part.entries || [], last_flush_at: /** @type {string | null} */ (held.lastFlushAt) };
      },
      failed: () => (store.sync ? load('dead').dead || [] : later.failed()),
      save: function (name, after, flushedAt, done) {
        if (!store.sync) return later.save(name, after, flushedAt, done);
        const before = listOf(held[name], name);
        const answer = save(held, store, name, after, flushedAt);
        if (done && !answer.error) done(answer); // an error is the caller's at once, not again
        if (answer.lost.length) onLost(answer.lost, changed(answer.lost, OutboxStore.diff(name, before, after)));
        return answer;
      },
      clear: function () {
        (store.sync ? store : later).clear();
        held = empty();
      },
      kind: () => store.kind,
      ready: cb => store.whenReady(cb),
      adopt: cb => store.adopt(cb),
      catchUp: cb => (store.catchUp && !store.sync ? store.catchUp(cb) : cb()),
      storageFull: () => !!late && !store.sync && late.storageFull(),
      unread: () => !!store.unread,
      others: () => (store.kind === 'idb' ? OutboxOld.readOld().entries : []), // the old outbox, read only
    };
  }

  return { open: mirror };
})();

window.OutboxMirror = OutboxMirror; // bridge until the classic files that read it import it
