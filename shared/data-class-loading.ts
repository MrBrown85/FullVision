// @ts-check
/* data-class-loading.ts — Opening a class: loadClass, initData, loading the other classes ahead of time, a load that fails and its retries.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import {
  _applyBundleCourseConfig,
  _applyBundleCourseRow,
  _cacheFirstEnabled,
  _classBundleEnabled,
  _loadSavedCopy,
  _saveClassMeta,
  _savedCopyUsable,
  _startClassCheck,
} from './data-class-bundle.ts';
import { _clearClassUnavailable, _downloadIntoCache } from './class-state.ts';
import { _isUuid, _plainObject } from './data-utilities.ts';
import { _loadServerGradeReturns } from './data-server-rows.ts';
import { _serverKeepsRows } from './data-draft-returned.ts';
import { ClassCopies } from './class-copies.ts';
import { _sendWithdrawnNeverSent } from './withdrawn-never-sent.ts';
import { _loadCourseFromLS } from './data-local-copies.ts';
import { _hydrateCanonicalDetails, _v2GradebookToCache } from './data-gradebook-from-server.ts';
import { _markLoadSynced, _updateSyncIndicator } from './data-sync-status.ts';
import { _subscribeCourseSyncCursor } from './data-server-changes.ts';
import { _isMissingRpcError } from './data-server-errors.ts';

/* ── Every class, loaded ──────────────────────────────────────
   Boot loads the class the teacher opens with; preloadClasses then loads the
   rest in the background, one at a time, so a class's roster, settings and
   competencies are on the page before the teacher opens it (the class
   picker, Class Settings, copying between classes). loadClass shares one
   load per class, so a class picked while it is preloading waits for that
   same load. In Demo Mode and local-only use every class is already on this
   device. */
export var _classLoads: Record<string, Promise<void> | true> = {}; // cid → promise while loading, true once loaded

export function isClassLoaded(cid: string) {
  if (!cid || !_useSupabase) return true;
  return _classLoads[cid] === true;
}

export function loadClass(cid: string) {
  if (isClassLoaded(cid)) return Promise.resolve();
  if (_classLoads[cid]) return _classLoads[cid] as Promise<void>;
  var p = Promise.resolve()
    .then(function () {
      return initData(cid);
    })
    .catch(function (e) {
      // initData keeps this device's saved copy when a load fails.
      console.warn('Could not load class:', cid, e);
    })
    .then(function () {
      _classLoads[cid] = true;
    });
  _classLoads[cid] = p;
  return p;
}

/* The classes still to load, in the order they are loaded. The open class
   is the page's own load. */
export function classesToPreload() {
  var open = getActiveCourse();
  return Object.keys(COURSES || {}).filter(function (cid) {
    return cid !== open && !isCourseArchived(cid) && !isClassLoaded(cid);
  });
}

export var _preloadRun: Promise<void> | null = null,
  _preloadFull = false; // a background copy didn't fit (it makes no room): the rest load when opened
export function preloadClasses() {
  if (_preloadRun) return _preloadRun;
  _preloadFull = false;
  _preloadRun = classesToPreload()
    .reduce(function (chain, cid) {
      return chain.then(function () {
        if (!_preloadFull) return loadClass(cid);
      });
    }, Promise.resolve())
    .then(function () {
      _preloadRun = null;
    });
  return _preloadRun;
}

export async function initData(cid: string) {
  if (!cid) return;
  if (window.v2Queue && window.v2Queue.ready) await window.v2Queue.ready(); // the load reads the outbox
  if (ClassCopies.cached(cid)) await ClassCopies.ready(cid); // its saved copy is in memory (IndexedDB answers late)
  try {
    return await _initClassData(cid);
  } finally {
    _classLoads[cid] = true;
    _sendWithdrawnNeverSent(cid); // a student withdrawn before reaching the server (shared/withdrawn-never-sent.js)
    if (typeof noteClassOpenedSoon === 'function') noteClassOpenedSoon(cid); // the class on screen only (photos stay a year)
    if (window.AppBadgeTeacher) AppBadgeTeacher.soon(); // the class counts on the home-screen icon now (shared/app-badge-teacher.js)
  }
}

export async function _initClassData(cid: string) {
  // Avoid duplicate concurrent loads for same course
  if (_initPromise && _initPromise._cid === cid) return _initPromise;

  // Saved copy first: show the copy this device has, then ask the server
  // whether it changed. Not while a refresh is running: that is the check.
  var refreshing = !!(_refreshState[cid] && _refreshState[cid].snapshot);
  if (!refreshing && _useSupabase && _cacheFirstEnabled() && _classBundleEnabled() && _isUuid(cid)) {
    var inMemory = _cache.students[cid] !== undefined && _classVersion[cid] != null;
    if (inMemory || _savedCopyUsable(cid)) {
      if (!inMemory) _loadSavedCopy(cid);
      // A class loaded in the background hasn't been opened.
      if (cid === getActiveCourse()) _saveClassMeta(cid, { lastOpenedAt: Date.now() });
      _startClassCheck(cid);
      if (cid === getActiveCourse()) _subscribeCourseSyncCursor(cid);
      return;
    }
  }

  // Writes still waiting to be sent aren't in the server's copy yet, so
  // applying it now would show the class without them. Keep the copy this
  // device has and refresh once the writes have landed.
  if (_hasUnsentWrites() && _hasLocalCopy(cid) && !(_refreshState[cid] && _refreshState[cid].snapshot)) {
    if (_cache.students[cid] === undefined) _loadCourseFromLS(cid);
    _handleExternalCourseUpdate(cid, 'gradebook');
    if (cid === getActiveCourse()) await _subscribeCourseSyncCursor(cid);
    return;
  }

  // Every load, not only a realtime refresh, leaves alone a field the teacher edits while it fetches (_refreshMustSkip).
  var st = _refreshState[cid] || (_refreshState[cid] = {});
  var ownSnapshot = !st.snapshot;
  if (ownSnapshot) {
    st.snapshot = Object.assign({}, (_localWrites[cid] && _localWrites[cid].fields) || {});
    st.skipped = false;
  }

  const load = _doInitData(cid).then(() => StudentRecordsSync.afterLoad(cid)); // and the two reads it does not carry
  const p = load as Promise<void> & { _cid?: string };
  p._cid = cid;
  _initPromise = p;
  try {
    await p;
    // A slower load for a class the teacher has already left must not take
    // the realtime channel from the class on screen.
    if (cid === getActiveCourse()) await _subscribeCourseSyncCursor(cid);
  } finally {
    if (_initPromise === p) _initPromise = null;
    if (ownSnapshot) {
      var skipped = st.skipped;
      st.snapshot = null;
      if (skipped) _handleExternalCourseUpdate(cid, 'gradebook');
    }
  }
}

/* Writes made this session that haven't finished, or entries an earlier session left that this page read (not ones it
   cannot read: stats().unread is on the sync dot only). Writes the server rejected don't count:
   nothing would ever clear them, so every refresh would wait for good. The
   outbox tries each of them once more on the next page load and then drops
   it with a Sentry report; until then the sync dot shows the failure. */
export function _hasUnsentWrites() {
  if (_pendingSyncs > 0) return true;
  var q = window.v2Queue;
  if (!q || typeof q.stats !== 'function') return false;
  try {
    return (q.stats().queued || 0) > 0;
  } catch (e) {
    return false;
  }
}

export function _hasLocalCopy(cid: string) {
  if (_cache.students[cid] !== undefined) return true;
  // A class kept in the cache never opens from a copy that is not proven (_savedCopyUsable): a start with unsent
  // edits applies the server's answer instead (docs/plans/class-copies-indexeddb-plan.md, "No commit while unsent").
  if (ClassCopies.cached(cid) || ClassCopies.namesStore(cid)) return false;
  try {
    return ClassCopies.has('students', cid);
  } catch (e) {
    return false;
  }
}

export async function _doInitData(cid: string) {
  if (_useSupabase) {
    const sb = getSupabase();

    // v2 TRANSITION (Phases 3.3 → 3.4):
    //   3.3 empty-shell short-circuit kept here for the not-ready fallback path
    //       (e.g. window.__V2_GRADEBOOK_READY explicitly turned off for testing).
    //   3.4 default ON: call get_gradebook(cid) and hydrate students + assessments
    //       + _cache.v2Gradebook. Scores/observations/learningMaps/etc. stay empty
    //       until their own phases port the corresponding reads.
    if (window.__V2_GRADEBOOK_READY === false) {
      _v2GradebookToCache(cid, { categories: [], students: [], assessments: [], cells: {}, row_summaries: {} });
      return;
    }

    if (_classBundleEnabled()) {
      var bundleRes: Partial<RpcResult<'get_class_bundle'>> | undefined;
      try {
        // Only a class already in memory can be "not modified".
        var knownVersion = _cache.students[cid] !== undefined && _classVersion[cid] != null ? _classVersion[cid] : null;
        bundleRes = await _callRpcWithAuthGuard(
          'get_class_bundle',
          { p_course_id: cid, p_if_version: knownVersion },
          { suppressSessionExpiredModal: true },
        );
      } catch (e) {
        bundleRes = { error: e as RpcError };
      }
      if (bundleRes && bundleRes.error && _isMissingRpcError(bundleRes.error)) {
        // Server without the migration yet: use the separate reads below.
        _classBundleMissing = true;
      } else if (!bundleRes || bundleRes.error) {
        _courseLoadFailed(cid, bundleRes && bundleRes.error);
        return;
      } else {
        var bundle = _rpcObject(bundleRes.data) || {};
        if (bundle.not_modified) {
          if (!_serverKeepsRows(cid)) {
            // Its work, student page off: a teacher adds work in any class.
            _loadServerStudentWork(cid);
            _clearLoadError(cid);
            _classFresh[cid] = true;
            _markLoadSynced();
            return;
          }
          // Draft and Returned: the class's rows too, if this session has
          // not read them. The load has worked only when they have: until
          // then a load that failed stays failed, so its retries keep
          // backing off (15 s, 30 s, 1 min, then every 2 min).
          _classFresh[cid] = true;
          if ((await _loadServerGradeReturns(cid, false)) !== false) {
            _clearLoadError(cid);
            _markLoadSynced();
          }
          return;
        }
        var rowsToo = false;
        try {
          _downloadIntoCache(cid, bundle);
          rowsToo = _serverKeepsRows(cid);
          if (!rowsToo) {
            // Its work, student page off: a teacher adds work in any class.
            _loadServerStudentWork(cid);
            _clearLoadError(cid);
            _markLoadSynced();
          }
        } catch (e) {
          // A payload this code can't read must not leave the class half
          // applied with no word to the teacher.
          console.error('get_class_bundle could not be applied for ' + cid + ':', e);
          if (window.Sentry && typeof window.Sentry.captureException === 'function') window.Sentry.captureException(e);
          _courseLoadFailed(cid, e as Error);
          return;
        }
        // Draft and Returned: the rows that go with the scores just loaded.
        // After the scores, never before: rows older than the scores could
        // read a draft as returned. The load has worked when they are in.
        if (rowsToo && (await _loadServerGradeReturns(cid, true)) !== false) {
          _clearLoadError(cid);
          _markLoadSynced();
        }
        return;
      }
    }

    var gbRes: Partial<RpcResult<'get_gradebook'>> | undefined;
    try {
      gbRes = await _callRpcWithAuthGuard('get_gradebook', { p_course_id: cid }, { suppressSessionExpiredModal: true });
    } catch (e) {
      gbRes = { error: e as RpcError };
    }
    if (!gbRes || gbRes.error) {
      _courseLoadFailed(cid, gbRes && gbRes.error);
      return;
    }
    _clearLoadError(cid);
    _v2GradebookToCache(cid, (gbRes.data || {}) as FvGradebookPayload);
    // The class's settings too: get_gradebook's `course` is the whole course
    // row, as the bundle's is. This load used to take none of them.
    var olderRow = (_rpcObject(gbRes.data) || {}).course;
    if (_plainObject(olderRow)) {
      _applyBundleCourseConfig(cid, {}, olderRow);
      _applyBundleCourseRow(cid, olderRow);
      var olderLoad = _refreshState[cid];
      if (!(olderLoad && olderLoad.skipped)) _classReadFromServer(cid);
    }
    await _hydrateCanonicalDetails(cid);
    await loadStudentProfileSummaries(cid);
    if (_serverKeepsRows(cid)) await _loadServerGradeReturns(cid, true);
    else _loadServerStudentWork(cid); // its work, student page off
    return;
  }

  // localStorage path
  _loadCourseFromLS(cid);
}

// Class loading: the class bundle, saved copies and applying a bundle is in shared/data-class-bundle.js.

/* The teacher's hand-set levels (getOverrides, saveOverrides, _fillOverrideCalculated) are in shared/data-overrides.js,
   which loads just after this file. */

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* A class load failed. Nothing is written: the copy this device already has
   (memory, else localStorage) stays on screen. The sync dot turns red and
   says so (CLAUDE.md rule 5: no toast, which covered Save buttons and Undo
   toasts and outlasted class changes), and the load is tried again on its
   own; a click on the dot tries at once.
   This used to write an empty class over localStorage and the server
   baseline, so one failed request blanked the class and the next save
   diffed against "the server has nothing". */
export var _loadError: Record<string, { at: number; message: string }> = {}; // cid → { at, message }
export function _courseLoadFailed(cid: string, error: { message?: string; details?: string } | null | undefined) {
  var message = (error && (error.message || error.details)) || String(error || 'unknown error');
  // A class deleted on another device is removed when the class list loads,
  // not here: an unauthenticated call also reads as "not found".
  // The class bundle (get_class_bundle) or, where it is missing, get_gradebook.
  console.warn('The class load failed for ' + cid + '; keeping the saved copy:', error);
  _loadError[cid] = { at: Date.now(), message: message };
  if (_cache.students[cid] === undefined) _loadCourseFromLS(cid);
  // The dot must never be what breaks a load. A class loaded in the
  // background shows nothing: the dot speaks for the class that is open.
  try {
    _updateSyncIndicator();
  } catch (e) {
    console.warn('Could not show the load problem on the sync dot:', e);
  }
  _scheduleLoadRetry(cid);
}

/* Tries a failed load again after 15 s, 30 s, 1 minute, then every
   2 minutes, while that class stays open and the problem lasts. */
export var _LOAD_RETRY_DELAYS_MS = [15000, 30000, 60000, 120000];
export var _loadRetryTimer: ReturnType<typeof setTimeout> | null = null;
export var _loadRetryCount = 0;
export function _scheduleLoadRetry(cid: string) {
  if (_loadRetryTimer || cid !== getActiveCourse()) return;
  var delay = _LOAD_RETRY_DELAYS_MS[Math.min(_loadRetryCount, _LOAD_RETRY_DELAYS_MS.length - 1)];
  _loadRetryCount += 1;
  _loadRetryTimer = setTimeout(function () {
    _loadRetryTimer = null;
    if (!_loadError[cid] || cid !== getActiveCourse()) return;
    _handleExternalCourseUpdate(cid, 'gradebook');
  }, delay);
}

export function _clearLoadError(cid: string) {
  _clearClassUnavailable(cid);
  if (!_loadError[cid]) return;
  delete _loadError[cid];
  if (cid === getActiveCourse()) {
    _loadRetryCount = 0;
    if (_loadRetryTimer) {
      clearTimeout(_loadRetryTimer);
      _loadRetryTimer = null;
    }
  }
  _updateSyncIndicator();
}

export function retryActiveCourseLoad() {
  var cid = getActiveCourse();
  if (cid) return _handleExternalCourseUpdate(cid, 'gradebook');
  return Promise.resolve();
}
window.retryActiveCourseLoad = retryActiveCourseLoad;
/** The same for data-api/, through window: a browser spec stands in for it there. */
export const reloadOpenClass = () => window.retryActiveCourseLoad();

export function courseLoadFailed(cid: string) {
  return !!(cid && _loadError[cid]);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  classesToPreload,
  preloadClasses,
  _initClassData,
  _hasUnsentWrites,
  _hasLocalCopy,
  _courseLoadFailed,
  courseLoadFailed,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _classLoads: { get: () => _classLoads, set: value => (_classLoads = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isClassLoaded: { get: () => isClassLoaded, set: value => (isClassLoaded = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  loadClass: { get: () => loadClass, set: value => (loadClass = value), configurable: true },
  _preloadFull: { get: () => _preloadFull, set: value => (_preloadFull = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  initData: { get: () => initData, set: value => (initData = value), configurable: true },
  _loadError: { get: () => _loadError, set: value => (_loadError = value), configurable: true },
  _loadRetryTimer: { get: () => _loadRetryTimer, set: value => (_loadRetryTimer = value) },
  _loadRetryCount: { get: () => _loadRetryCount, set: value => (_loadRetryCount = value) },
});
