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
import { _SAVED_COPY_MAX_AGE_MS, _classMeta, _classVersion, _dropClassMeta } from './data-class-bundle.js';
import { PLAIN_CLASS_COPIES } from './storage-kinds.js';

/* A save on its way, refused and waiting on the sync dot, or in an outbox this page has not read (yet): a copy may be
   the only place its row is, so nothing goes. The outbox does not say which class an entry is for, so any save
   stops it. */
function _outboxHoldsSaves() {
  if (_hasUnsentWrites()) return true;
  const q = window.v2Queue;
  if (!q || typeof q.stats !== 'function') return false;
  try {
    const s = q.stats();
    return Number(s.queued) > 0 || Number(s.deadLettered) > 0 || !!s.unread || s.loaded === false;
  } catch (e) {
    return true;
  }
}

/** A class with a server id whose plain copies are here: a class still being made keeps all of its own.
 * @param {string} cid */
const _hasPlainCopy = cid => _isUuid(cid) && PLAIN_CLASS_COPIES.some(part => ClassCopies.has(part, cid));

/* The record keeps its own (noSendUp, dirty, when last opened) but loses its owner and version, so the class is never
   opened from what is left, even with its roster still in memory: it is downloaded whole when it next opens. The
   record is shorter than before, so storage takes it; if it will not, the record goes, as it did before Dec 15. */
/** @param {string} cid */
function _removePlainCopies(cid) {
  PLAIN_CLASS_COPIES.forEach(part => ClassCopies.remove(part, cid));
  delete _classVersion[cid];
  const meta = Object.assign({}, _classMeta(cid));
  delete meta.owner;
  delete meta.version;
  if (!ClassCopies.trySet('bundle-meta', cid, JSON.stringify(meta))) _dropClassMeta(cid);
}

/* Classes not opened for 14 days lose their plain copies at sign-in. */
export function _purgeStaleSavedCopies() {
  try {
    if (_outboxHoldsSaves()) return;
    ClassCopies.classes('bundle-meta').forEach(function (cid) {
      const meta = _classMeta(cid) || {};
      const stale = Date.now() - (meta.lastOpenedAt || meta.savedAt || 0) > _SAVED_COPY_MAX_AGE_MS;
      if (stale && _hasPlainCopy(cid)) _removePlainCopies(cid);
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
