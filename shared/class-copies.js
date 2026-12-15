// @ts-check
/* class-copies.js — the one doorway to the saved copies (docs/plans/class-copies-indexeddb-plan.md, "One doorway").

   A copy is a part of a class, or of the teacher's lists, that a load from the server brings back: scores, rubrics,
   the class list. The parts are COPIES in shared/storage-kinds.js. No other file reads, writes, removes or looks
   through a copy's key; tests/storage-kinds.test.js fails on one that does.

   The copies are kept by a backend. Today there is one, localStorage, with each part as one text under the key it has
   always had (gb-<part>-<class id>). `get`, `set`, `remove` and `has` answer at once, and `get` reads the browser's
   storage each time, because another tab writes there too. A backend that answers late keeps what it has read in
   memory, and `ready(cid)` is its promise that a class's copy is there; with localStorage it always is.

   `set` throws when the copy cannot be kept, as localStorage.setItem does. The data layer saves through _saveCopy
   (shared/data.js), which makes room, keeps the sync dot right and never opens a class from half a copy. */
import { COPIES, storageRowOf } from './storage-kinds.js';

/** What a backend answers. `cid` is the class's id; a teacher's part ('courses') has none.
 * @typedef {{
 *   get: (part: string, cid?: string | null) => string | null,
 *   set: (part: string, cid: string | null | undefined, text: string) => void,
 *   remove: (part: string, cid?: string | null) => void,
 *   classes: (part: string) => string[],
 *   removeClasses: (test: (cid: string) => boolean) => void,
 *   clear: () => void,
 *   ready: (cid: string) => Promise<void>,
 * }} CopiesBackend */

/** @type {Map<string, 'class' | 'teacher'>} */
const PARTS = new Map(COPIES.map(row => [row.part, row.of]));

/** The name a copy is kept under in localStorage, and is known by in the lists of copies that could not be saved
 * (_storageFullKeys, _copyKeysUnsaved). @param {string} part @param {string | null} [cid] */
function key(part, cid) {
  const of = PARTS.get(part);
  if (!of) throw new Error('Not a saved copy: ' + part);
  return 'gb-' + part + (of === 'class' || cid ? '-' + cid : '');
}

/** The copy a localStorage key is, or null. `cid` is '' for a teacher's part.
 * @param {string} name @returns {{ part: string, cid: string } | null} */
function partOf(name) {
  const row = storageRowOf(name);
  return row && row.part ? { part: row.part, cid: name.slice(row.part.length + 4) } : null;
}

/** Every copy in localStorage now, in its order there. */
function localList() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    const copy = name && partOf(name);
    if (copy) out.push({ name: /** @type {string} */ (name), ...copy });
  }
  return out;
}

/** A wipe never throws: what storage will not give up stays, as the callers' own sweeps of every key leave it.
 * @param {{ name: string }[]} copies */
function removeAll(copies) {
  try {
    copies.forEach(copy => localStorage.removeItem(copy.name));
  } catch (e) {
    console.warn('Could not clear saved class data:', e);
  }
}

/** @type {CopiesBackend} */
const inLocalStorage = {
  get: (part, cid) => localStorage.getItem(key(part, cid)),
  set: (part, cid, text) => localStorage.setItem(key(part, cid), text),
  remove: (part, cid) => localStorage.removeItem(key(part, cid)),
  classes: part =>
    localList()
      .filter(copy => copy.part === part && PARTS.get(part) === 'class')
      .map(copy => copy.cid),
  removeClasses: test => removeAll(localList().filter(copy => PARTS.get(copy.part) === 'class' && test(copy.cid))),
  clear: () => removeAll(localList()),
  ready: () => Promise.resolve(),
};

const backend = inLocalStorage;

export const ClassCopies = {
  key,
  partOf,
  get: backend.get,
  set: backend.set,
  remove: backend.remove,
  /** @param {string} part @param {string | null} [cid] */
  has: (part, cid) => backend.get(part, cid) !== null,
  /** The copy's value, or `fallback` when it is missing, null or unreadable.
   * @param {string} part @param {string | null} cid @param {any} fallback @returns {any} */
  parsed: (part, cid, fallback) => {
    try {
      const value = JSON.parse(backend.get(part, cid) || 'null');
      return value == null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  },
  /** Saves, and answers false instead of throwing when the browser will not keep it.
   * @param {string} part @param {string | null} cid @param {string} text */
  trySet: (part, cid, text) => {
    try {
      backend.set(part, cid, text);
      return true;
    } catch (e) {
      return false;
    }
  },
  /** The ids a part is saved for: classes('bundle-meta') is every class with a record. */
  classes: backend.classes,
  /** Every copy of the classes `test` says yes to. Values that are only here stay: they are not copies. */
  removeClasses: backend.removeClasses,
  /** Every copy on this device: sign-out, another teacher, Demo Mode. */
  clear: backend.clear,
  ready: backend.ready,
  /** Another tab changed this browser's storage: `heard` gets its storage event.
   * @param {(e: StorageEvent) => void} heard */
  onOtherTab: heard => window.addEventListener('storage', heard),
};

window.ClassCopies = ClassCopies;
