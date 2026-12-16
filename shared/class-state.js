// @ts-check
/* class-state.js — what the page does when a class kept in the saved class copies in IndexedDB cannot be opened, and
   how a download is committed to them (docs/plans/class-copies-indexeddb-plan.md, "A download" and "A load that fails
   with no usable cache").

   A class with no usable copy whose load failed shows one plain sentence and draws nothing else, never an empty class.
   Nothing can be edited, because nothing is open. The sentence goes when a load of the class works. */
import { ClassCopies } from './class-copies.js';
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

/** The class on screen: its sentence is on the page, or no sentence is. The body's data-class-state holds it (the
 * stylesheet draws it), and #main cannot be reached while it shows. */
export function _showClassState() {
  const body = typeof document !== 'undefined' ? document.body : null;
  if (!body || !body.classList) return;
  const text = _classStateText(getActiveCourse());
  if (text === shown) return;
  shown = text;
  if (text) body.setAttribute('data-class-state', text);
  else body.removeAttribute('data-class-state');
  body.classList.toggle('fv-class-unavailable', !!text);
  const main = document.getElementById && document.getElementById('main');
  const locked = body.classList.contains('fv-switching-course') || body.classList.contains('fv-checking-class');
  if (main) main.inert = locked || !!text;
}

/** A sentence is on the page. */
export const _classStateOn = () => !!shown;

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
  if (!ClassCopies.cached(cid) || ClassCopies.usable(cid, _teacherId)) return false;
  if (_cache.students[cid] === undefined) {
    _classUnavailable[cid] = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'failed';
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
