// @ts-check
/* class-state.js — what the page does when a class kept in the saved class copies in IndexedDB cannot be opened, and
   how a download is committed to them (docs/plans/class-copies-indexeddb-plan.md, "A download" and "A load that fails
   with no usable cache").

   A class with no usable copy whose load failed shows one plain sentence and draws nothing else, never an empty class.
   The sentence goes when a load of the class works. */
import { ClassCopies } from './class-copies.ts';
import { html } from './html.ts';
import { CACHED_CLASS_COPIES } from './storage-kinds.ts';

export const _classUnavailable: Record<string, 'offline' | 'failed'> = {};
let shown = '';
let notKept: (cid: string) => void = () => {};

export function _classStateText(cid: string) {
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

export function _clearClassUnavailable(cid: string) {
  if (!_classUnavailable[cid]) return;
  delete _classUnavailable[cid];
  _showClassState();
}

/* A class kept in the cache with no usable copy has nothing to open from: the page says so and the class is not drawn.
   True when that is so (the old keys are never read for it). */
export function _noCopyToOpen(cid: string) {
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
export function commitClassCopy(cid: string, version: number) {
  const texts: Record<string, string | undefined> = {};
  Object.keys(_DATA_KEYS).forEach(field => {
    const part = _DATA_KEYS[field];
    if (CACHED_CLASS_COPIES.indexOf(part) < 0) return;
    const value = (_cache as CacheByField)[field] && (_cache as CacheByField)[field][cid];
    texts[part] = value === undefined ? undefined : JSON.stringify(value);
  });
  const unsent = _hasUnsentWrites();
  const store = ClassCopies.commit(cid, { owner: _teacherId || '', version, texts, unsent });
  if (!store && unsent) notKept(cid);
  return store;
}

/** A class was downloaded and no copy kept, because saves were waiting. The new app asks to hear (data-api/keptCopy.ts);
 * nothing else does. */
export const onCopyNotKept = (heard: (cid: string) => void): void => void (notKept = heard);

/* The download of a class, ended in every case: committed by _recordClassSaved (shared/data-class-bundle.js), or
   abandoned here (a skipped field, a throw), which drops what the cache staged. */
export function _downloadIntoCache(cid: string, bundle: B20Bundle) {
  ClassCopies.beginDownload(cid);
  try {
    _bundleToCache(cid, bundle);
  } finally {
    ClassCopies.abortDownload(cid); // a no-op once committed
  }
}

/** A signed-in page turns the saved class copies in IndexedDB on (the classCopiesIdb switch says `on`). The engine loads
 * here, on the teacher's pages only; if it will not, the copies stay in localStorage.*/
export async function enableClassCopies(on: boolean) {
  try {
    ClassCopies.enable(on ? (await import('./class-copies-idb.ts')).ClassCache : null);
  } catch (e) {
    ClassCopies.enable(null);
  }
}

/** The phone's tabs, in place of the class: its bar (`bar`, MC.tabBar's markup, with the class switcher) and the
 * sentence, in the empty-state pattern (teacher-mobile/components.js).*/
export function classStateScreen(cid: string, bar: string) {
  const sentence = html`<div class="m-empty"><div class="m-empty-subtitle">${_classStateText(cid)}</div></div>`;
  return `<div class="m-screen" id="m-screen-class-state">${bar}<div class="m-screen-content">${sentence}</div></div>`;
}
