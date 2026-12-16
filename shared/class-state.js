// @ts-check
/* class-state.js — what the page does when a class kept in the saved class copies in IndexedDB cannot be opened, and
   how a download is committed to them (docs/plans/class-copies-indexeddb-plan.md, "A download" and "A load that fails
   with no usable cache").

   A class with no usable copy whose load failed shows one plain sentence and draws nothing else, never an empty class.
   The sentence goes when a load of the class works. */
import { ClassCopies } from './class-copies.js';
import { html } from './html.js';
import { CACHED_CLASS_COPIES } from './storage-kinds.js';

/** @type {Record<string, 'offline' | 'failed'>} */
export const _classUnavailable = {};
let shown = '';

/** @param {string} cid */
export function _classStateText(cid) {
  const kind = _classUnavailable[cid];
  if (!kind) return '';
  return kind === 'offline'
    ? 'This class needs a connection to open the first time after the update.'
    : 'This class could not be loaded. It will try again in a moment.';
}

/** The class on screen: its sentence is the page's data-class-state (teacher/styles.css draws it in #main, in place of
 * the class), or none is. The dock and the class switcher stay as they are. */
export function _showClassState() {
  const main = globalThis.document && document.getElementById('main');
  if (!main) return;
  const text = _classStateText(getActiveCourse());
  if (text === shown) return;
  shown = text;
  if (text) main.setAttribute('data-class-state', text);
  else main.removeAttribute('data-class-state');
}

/** @param {string} cid */
export function _clearClassUnavailable(cid) {
  if (!_classUnavailable[cid]) return;
  delete _classUnavailable[cid];
  _showClassState();
}

/* A class kept in the cache with no usable copy has nothing to open from: the page says so and the class is not drawn.
   True when that is so (the old keys are never read for it). */
/** @param {string} cid */
export function _noCopyToOpen(cid) {
  // A record that names a store is the cache's, whatever the switch says now: the old keys under it are stale.
  if (ClassCopies.cached(cid) ? ClassCopies.usable(cid, _teacherId) : !ClassCopies.namesStore(cid)) return false;
  if (_cache.students[cid] === undefined) {
    _classUnavailable[cid] = navigator.onLine === false ? 'offline' : 'failed';
    _showClassState();
  }
  return true;
}

/* The download of a class is done: all 14 parts are committed from _cache, what the download put in memory (a part the
   doorway skipped as unchanged is in _cache too). Answers the class's `store`, or null when nothing was committed
   (unsent writes waiting, a part missing, the cache dropped this session): the record then holds no store, owner or
   version, and the class downloads at its next opening. */
/** @param {string} cid @param {number} version */
export function commitClassCopy(cid, version) {
  /** @type {Record<string, string | undefined>} */
  const texts = {};
  Object.keys(_DATA_KEYS).forEach(field => {
    const part = _DATA_KEYS[field];
    if (CACHED_CLASS_COPIES.indexOf(part) < 0) return;
    const value = _cache[field] && _cache[field][cid];
    texts[part] = value === undefined ? undefined : JSON.stringify(value);
  });
  return ClassCopies.commit(cid, { owner: _teacherId || '', version, texts, unsent: _hasUnsentWrites() });
}

/* The download of a class, ended in every case: committed by _recordClassSaved (shared/data-class-bundle.js), or
   abandoned here (a skipped field, a throw), which drops what the cache staged. */
/** @param {string} cid @param {B20Bundle} bundle */
export function _downloadIntoCache(cid, bundle) {
  ClassCopies.beginDownload(cid);
  try {
    _bundleToCache(cid, bundle);
  } finally {
    ClassCopies.abortDownload(cid); // a no-op once committed
  }
}

/** A signed-in page turns the saved class copies in IndexedDB on (the classCopiesIdb switch says `on`). The engine loads
 * here, on the teacher's pages only; if it will not, the copies stay in localStorage. @param {boolean} on */
export async function enableClassCopies(on) {
  try {
    ClassCopies.enable(on ? (await import('./class-copies-idb.js')).ClassCache : null);
  } catch (e) {
    ClassCopies.enable(null);
  }
}

/** The phone's tabs, in place of the class: its bar (`bar`, MC.tabBar's markup, with the class switcher) and the
 * sentence, in the empty-state pattern (teacher-mobile/components.js). @param {string} cid @param {string} bar */
export function classStateScreen(cid, bar) {
  const sentence = html`<div class="m-empty"><div class="m-empty-subtitle">${_classStateText(cid)}</div></div>`;
  return `<div class="m-screen" id="m-screen-class-state">${bar}<div class="m-screen-content">${sentence}</div></div>`;
}
