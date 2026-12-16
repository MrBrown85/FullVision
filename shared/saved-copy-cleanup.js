// @ts-check
/* saved-copy-cleanup.js — what a full or stale device removes to make room: a class's copies that its load brings
   back whole (PLAIN_CLASS_COPIES in shared/storage-kinds.js), and only while the outbox holds no save.

   Until Dec 15 2026 both removed every gb-…-<class id> key but the category draft: a post the server sent back, a
   refused quiz save, quiz pictures waiting to upload, the No School days, and the copies that carry what only this
   device has (term ratings, settings, withdrawn students, the record's noSendUp). Safari's storage filled on a
   teacher's device on Dec 14. What is only here, a view setting and a copy with device-only data now stay, even when
   that leaves no room: the write that needed it then fails, as it did when nothing could be removed (_safeLSSet).
   Deleting a class (_clearCourseLocalState) and signing out still remove everything. */
import { ClassCopies } from './class-copies.js';
import { _SAVED_COPY_MAX_AGE_MS, _classMeta, _classVersion, _makeClassUnopenable } from './data-class-bundle.js';
import { PLAIN_CLASS_COPIES } from './storage-kinds.js';

/* A save on its way, refused and waiting on the sync dot, or in an outbox this page has not read (yet): a copy may be
   the only place its row is, so nothing goes. The outbox does not say which class an entry is for, so any save
   stops it. */
function _outboxHoldsSaves() {
  if (_hasUnsentWrites()) return true;
  const q = window.v2Queue;
  if (!q || typeof q.stats !== 'function') return true; // not loaded yet: it may hold saves
  try {
    const s = q.stats();
    return Number(s.queued) > 0 || Number(s.deadLettered) > 0 || !!s.unread || s.loaded === false;
  } catch (e) {
    return true;
  }
}

/* Self-assessments and goal dates were on this device only until the server move's step 1. A class's first read
   since then sets aside what the server lacks and leaves a key that says so (shared/student-records-sync.js). Until
   that key is there, the copy may be the only place those words are, so it stays; after it, it is a plain copy. */
/** @param {string} part @param {string} cid */
const _setAsideDone = (part, cid) =>
  part === 'core-self'
    ? localStorage.getItem('gb-core-self-held-' + cid) !== null
    : part !== 'goal-dates' || localStorage.getItem('gb-goal-dates-held-' + cid) !== null;
/** @param {string} cid @returns {string[]} the class's copies a full or stale device may remove */
const _removable = cid => PLAIN_CLASS_COPIES.filter(part => _setAsideDone(part, cid));

/** A class with a server id whose removable copies are here: a class still being made keeps all of its own. The old
 * localStorage keys count, and, for the purge, a class the cache holds (its record names a store).
 * @param {string} cid @param {boolean} [orCached] */
const _hasPlainCopy = (cid, orCached) =>
  _isUuid(cid) &&
  (_removable(cid).some(part => ClassCopies.hasLocal(part, cid)) || (!!orCached && ClassCopies.namesStore(cid)));

/* The record stays, unopenable: the class is never opened from what is left, even with its roster still in memory,
   and is downloaded whole when it next opens. Only the old localStorage keys are removed here (ClassCopies.removeLocal):
   the class's cache is dropped by the 14-day purge, which asks for it, and never to make room in localStorage. */
/** @param {string} cid @param {boolean} [dropCache] */
function _removePlainCopies(cid, dropCache) {
  _removable(cid).forEach(part => ClassCopies.removeLocal(part, cid));
  if (dropCache)
    ClassCopies.remove('students', cid); // a cached part's removal drops the class's whole cache
  else if (ClassCopies.namesStore(cid)) return; // the cache still backs the class: it stays openable
  delete _classVersion[cid];
  _makeClassUnopenable(cid);
}

/* Classes not opened for 14 days lose their plain copies at sign-in, once the outbox has loaded. */
export function _purgeStaleSavedCopies() {
  try {
    const q = window.v2Queue;
    if (q && q.whenLoaded && q.stats().loaded === false) return void q.whenLoaded(_purgeStaleSavedCopies);
    if (_outboxHoldsSaves()) return;
    ClassCopies.classes('bundle-meta').forEach(function (cid) {
      const meta = _classMeta(cid) || {};
      const stale = Date.now() - (meta.lastOpenedAt || meta.savedAt || 0) > _SAVED_COPY_MAX_AGE_MS;
      if (stale && _hasPlainCopy(cid, true)) _removePlainCopies(cid, true);
    });
  } catch (e) {
    /* storage unreadable: nothing to purge */
  }
}

/* Storage is full: the class opened longest ago (one never opened first) that still has plain copies loses them, never
   the open class. True when something went. */
/** @param {string | null} keepCid */
export function _evictOldestSavedCopy(keepCid) {
  /** @type {string | null} */
  let oldest = null;
  let oldestAt = Infinity;
  try {
    if (_outboxHoldsSaves()) return false;
    ClassCopies.classes('bundle-meta').forEach(function (cid) {
      if (cid === keepCid || cid === getActiveCourse() || !_hasPlainCopy(cid)) return;
      const at = (_classMeta(cid) || {}).lastOpenedAt || 0;
      if (at < oldestAt) {
        oldestAt = at;
        oldest = cid;
      }
    });
    if (!oldest) return false;
    _removePlainCopies(oldest);
    return true;
  } catch (e) {
    return false;
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _purgeStaleSavedCopies, _evictOldestSavedCopy });
