// @ts-check
/* data-sync-status.ts — Saves under way, the sync dot's state, the save problem, and the sign-in kept while a long form is open.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _classMeta } from './data-class-bundle.ts';
import { _classUnavailable, _showClassState } from './class-state.ts';
import { ClassCopies } from './class-copies.ts';
import { tellData } from './data-heard.ts';
import { AppLevel, appOldDotState } from './app-level.ts';
import { retrySupabaseRecovery } from './data-landing.ts';
import { _storageFullKeys } from './data-state.ts';

/* The sync dot's explanation while a save problem lasts, or null. */
export function getSaveProblem() {
  if (!_storageFullKeys.size && !_outboxRefused && !window.v2Queue?.stats?.()?.storageFull) return null;
  return "This device's storage is full, so recent changes may not be saved";
}
window.getSaveProblem = getSaveProblem;

/* ══════════════════════════════════════════════════════════════════
   Sync status tracking
   ══════════════════════════════════════════════════════════════════ */
export let _syncStatus = 'idle';
export let _pendingSyncs = 0;
export let _lastSyncedAt: string | null = null;
// What a long-form editor tells the data layer about itself (teacher/ui.ts setLongFormAuthContext callers).
export interface LongFormAuthContext {
  active: boolean;
  kind: string;
  getDraftText: (() => string) | null;
}
export let _longFormAuthContext: LongFormAuthContext | null = null;
export let _longFormSessionExpired = false;

export function getSyncStatus() {
  return { status: _syncStatus, pending: _pendingSyncs };
}

export function getLastSyncedAt() {
  return _lastSyncedAt;
}

export function getLongFormAuthContext() {
  return _longFormAuthContext;
}

export function isLongFormAuthContextActive() {
  return !!(_longFormAuthContext && _longFormAuthContext.active !== false);
}

export function setLongFormAuthContext(
  ctx: { active?: boolean; kind?: string; getDraftText?: (() => string) | null } | null | undefined,
) {
  if (!ctx) {
    _longFormAuthContext = null;
    _longFormSessionExpired = false;
    return null;
  }
  _longFormAuthContext = {
    active: ctx.active !== false,
    kind: ctx.kind || 'long-form',
    getDraftText: typeof ctx.getDraftText === 'function' ? ctx.getDraftText : null,
  };
  return _longFormAuthContext;
}

export function clearLongFormAuthContext(kind: string) {
  if (!_longFormAuthContext) return;
  if (!kind || _longFormAuthContext.kind === kind) {
    _longFormAuthContext = null;
    _longFormSessionExpired = false;
  }
}

export function markLongFormSessionExpired() {
  if (!isLongFormAuthContextActive()) return false;
  _longFormSessionExpired = true;
  return true;
}

export function consumeLongFormSessionExpired() {
  if (!_longFormSessionExpired || !isLongFormAuthContextActive()) return false;
  _longFormSessionExpired = false;
  return true;
}

window.isLongFormAuthContextActive = isLongFormAuthContextActive;
window.setLongFormAuthContext = setLongFormAuthContext;
window.clearLongFormAuthContext = clearLongFormAuthContext;
window.markLongFormSessionExpired = markLongFormSessionExpired;

/** Returns a promise that resolves when all pending syncs complete.
    Passing a numeric timeout preserves the old bounded-wait behavior for tests
    or diagnostics; sign-out intentionally calls this without a ceiling.
 * */
export function waitForPendingSyncs(timeoutMs: number) {
  if (_pendingSyncs <= 0) return Promise.resolve();
  return new Promise<void>(resolve => {
    const start = Date.now();
    let warned = false;
    const check = setInterval(() => {
      const elapsed = Date.now() - start;
      if (!warned && elapsed > 10000) {
        warned = true;
        console.warn('Still waiting for pending Supabase writes before sign-out:', _pendingSyncs);
        if (typeof showSyncToast === 'function') {
          showSyncToast('Still saving changes before sign-out...', 'info');
        }
      }
      if (_pendingSyncs <= 0 || (typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && elapsed > timeoutMs)) {
        clearInterval(check);
        resolve();
      }
    }, 100);
  });
}

/* A class just loaded from the server is in step with it: the phone's
   Settings says when, not "Not yet synced this session", even before the
   first change is saved. Writes still in flight keep their own time. */
export function _markLoadSynced() {
  if (_pendingSyncs === 0) _lastSyncedAt = new Date().toISOString();
}

export function _trackPendingSync(
  promise: any, // any: each caller passes the promise of its own call and gets that same promise back; a generic returns the caller's type but _writeRpc's untyped result then fails ~38 per-RPC wrappers in data-rpc-wrappers.ts
) {
  if (!promise || typeof promise.finally !== 'function') return promise;
  _pendingSyncs += 1;
  _syncStatus = 'syncing';
  _updateSyncIndicator();
  return promise.finally(function () {
    _pendingSyncs = Math.max(0, _pendingSyncs - 1);
    if (_pendingSyncs === 0) {
      _syncStatus = 'idle';
      _lastSyncedAt = new Date().toISOString();
    }
    _updateSyncIndicator();
  });
}

export function _trackWriteSync(name: string, promise: Promise<unknown>) {
  if (/^(get|list)_/i.test(name || '')) return promise;
  return _trackPendingSync(promise);
}

/* Wrap a promise so it rejects-as-error-result if it doesn't settle within
   `ms`. Used on per-row hydration calls where one slow / hung row should
   not block the whole sign-in. The timeout result has the same shape as
   the .catch() error wrapper used by the same call site, so existing
   error-handling forEach loops degrade gracefully (treat as missing row). */
export function _withTimeout(
  promise: any, // any: a generic gives callers a union with the timeout's { error }; data-profile-summaries.ts reads .data off it, and its catch wrapper is an untyped any
  ms: number,
  label: string,
) {
  var timer: number;
  var timeout = new Promise(function (resolve) {
    timer = setTimeout(function () {
      resolve({ error: new Error((label || 'request') + ' timed out after ' + ms + 'ms') });
    }, ms);
  });
  return Promise.race([promise, timeout]).then(
    function (res) {
      clearTimeout(timer);
      return res;
    },
    function (err) {
      clearTimeout(timer);
      return { error: err };
    },
  );
}

/* Printed report copies go to the server past the outbox (teacher/report-issues.ts), so the dot asks for them here: one
   the server has not got, with its pages still on this device, or null when none waits. */
function _printedCopiesDotState() {
  if (_isDemoSession()) return null;
  const waits = (e: import('../types/strict/L2-23').RiEntry) => !e.serverId && !e.removed && !e.pagesGone;
  const lists = Object.keys(COURSES).map(cid => ClassCopies.parsed('report-issues', cid, []));
  if (!lists.some(list => Array.isArray(list) && list.some(waits))) return null;
  if (_pendingSyncs > 0) return { status: 'syncing', title: 'Syncing...' };
  return { status: 'error', title: 'Some printed reports are saved only on this device' };
}

/* The sync dot's state: the one place sync shows (DECISIONS, "Product
   shape"), with no count of changes. Desktop and phone both draw the dot from
   here. With the outbox loaded, its queue (shared by every tab) is the whole
   story: a change is saving while it is queued, and saved once it leaves.
   Counting this tab's own pending promises as well left the dot on
   "Syncing..." with an empty queue when one never settled, and a second
   painter flipped it to "All changes saved" with changes still queued. */
export function getSyncDotState() {
  const old = appOldDotState();
  if (old) return old;
  var problem = getSaveProblem();
  if (problem) return { status: 'error', title: problem };
  if (_syncStatus === 'degraded') return { status: 'error', title: 'Cloud sync paused — saving on this device' };
  var loadProblem = _loadProblem();
  if (loadProblem) return { status: 'error', title: loadProblem };
  var photos = _workUploadDotState() || _photoQueueDotState();
  if (photos && photos.status === 'error') return photos;
  var q = typeof window !== 'undefined' ? window.v2Queue : null;
  if (q && typeof q.stats === 'function') {
    var stats = q.stats() || {};
    var queued = Number(stats.queued || 0);
    var online = stats.online !== false && !(typeof navigator !== 'undefined' && navigator.onLine === false);
    if (Number(stats.deadLettered || 0) > 0) return { status: 'error', title: "Some changes couldn't be saved" };
    if (stats.signedOut && queued > 0)
      return { status: 'error', title: 'Signed out — changes are waiting until you sign in' };
    if (!online && queued > 0) return { status: 'error', title: 'Offline — changes are saved on this device' };
    if (queued > 0) return { status: 'syncing', title: 'Syncing...' };
    // The outbox's store may hold saves this page cannot read (stats().unread): told here only, never as unsent writes.
    if (stats.unread) return { status: 'error', title: 'Some changes may be waiting on this device' };
    return photos || _printedCopiesDotState() || { status: 'idle', title: 'All changes saved' };
  }
  if (_pendingSyncs > 0) return { status: 'syncing', title: 'Syncing...' };
  return photos || _printedCopiesDotState() || { status: 'idle', title: 'All changes saved' };
}
window.getSyncDotState = getSyncDotState;

/* Photos of student work a signed-in teacher added that have not gone up
   yet (shared/photo-queue.js), as the sync dot says it, or null when none
   wait. Only once this page has wired the queue to send (_wireWorkQueue). */
export function _photoQueueDotState() {
  var pq = typeof window !== 'undefined' ? window.PhotoQueue : null;
  if (!_workQueueWired || !pq || typeof pq.stats !== 'function') return null;
  var st;
  try {
    st = pq.stats() || {};
  } catch (e) {
    return null;
  }
  if (st.demo) return null;
  if (Number(st.failed || 0) > 0) return { status: 'error', title: "Some photos couldn't be sent" };
  if (st.storageFull) return { status: 'error', title: 'This device is full — some photos are not saved' };
  if (!(Number(st.queued || 0) > 0)) return null;
  if (st.online === false) return { status: 'error', title: 'Offline — photos are saved on this device' };
  return { status: 'syncing', title: 'Syncing...' };
}

/* Add Work's uploads the server refused after the screen had said sent
   (_workUploadStarted): one held to try again (the class was full), or
   photos that could not go in as asked and were let go. The sync dot is
   the only place this shows (CLAUDE.md rule 5). */
export function _workUploadDotState() {
  if (_isDemoSession()) return null;
  var all = _workUploads();
  var held = Object.keys(all).some(function (k) {
    return all[k] && all[k].held;
  });
  if (held) return { status: 'error', title: "Some photos couldn't be sent" };
  var dropped = _safeParseLS(_WORK_DROPPED_KEY, null);
  var at = dropped && Date.parse(dropped.at);
  if (at && Date.now() - at < _WORK_DROPPED_MS) return { status: 'error', title: "Some photos couldn't be added" };
  return null;
}

export function _updateSyncIndicator() {
  tellData('saving');
  if (typeof document === 'undefined' || !document.getElementById) return;
  _showClassState(); // the class on screen has no copy to open from: one plain sentence (data-class-bundle.js)
  // The phone keeps one dot per open screen (the Grade list stays mounted,
  // hidden, under the grading screen), so every copy is kept current.
  const first = document.getElementById('sync-indicator-dot');
  if (!first) return;
  const dots = (
    typeof document.querySelectorAll === 'function'
      ? Array.from(document.querySelectorAll('[id="sync-indicator-dot"]'))
      : []
  ) as HTMLElement[];
  if (dots.indexOf(first) < 0) dots.unshift(first);
  var state = getSyncDotState();
  dots.forEach(function (dot: HTMLElement) {
    dot.className = 'tb-sync-dot ' + state.status;
    dot.title = state.title;
    if (typeof dot.setAttribute === 'function') dot.setAttribute('aria-label', state.title);
  });
}

/* A tap or click on a red sync dot tries again at once: Add Work's held
   photos go again, paused cloud sync probes the server, a class that
   couldn't load loads again. Otherwise it does nothing; the outbox already
   retries on its own. The desktop top bar and the phone's bars share it. */
export function retryFromSyncDot() {
  if (AppLevel.reload) return AppLevel.reload();
  if (getSyncDotState().status !== 'error') return;
  if (typeof retryHeldStudentWork === 'function') retryHeldStudentWork();
  if (_supabaseDegraded) {
    retrySupabaseRecovery();
    return;
  }
  var cid = getActiveCourse();
  if (cid && courseLoadFailed(cid)) window.retryActiveCourseLoad(); // through window, as before: a spec replaces it there
}
window.retryFromSyncDot = retryFromSyncDot;

export function isSupabaseDegraded() {
  return _supabaseDegraded;
}

/* The sync dot's words while the open class couldn't load, or null. */
export function _loadProblem() {
  var cid = getActiveCourse();
  if (!cid || !_loadError[cid]) return null;
  if (_classUnavailable[cid]) return "Couldn't load this class.";
  var text = "Couldn't load the latest data for this class. " + _savedCopyDescription(cid);
  return window.__MOBILE ? text + ' Pull down to try again.' : text + ' Click the dot to try again.';
}

export function _savedCopyDescription(cid: string) {
  var meta = _classMeta(cid);
  if (!meta || !meta.savedAt) return 'Showing your saved copy.';
  var saved = new Date(meta.savedAt);
  var sameDay = saved.toDateString() === new Date().toDateString();
  var when = sameDay
    ? saved.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : saved.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return 'Showing your copy saved ' + (sameDay ? 'at ' : 'on ') + when + '.';
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  getSyncStatus,
  getLastSyncedAt,
  waitForPendingSyncs,
  _trackWriteSync,
  _withTimeout,
  _updateSyncIndicator,
  isSupabaseDegraded,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getSaveProblem: { get: () => getSaveProblem, set: value => (getSaveProblem = value), configurable: true },
  _syncStatus: { get: () => _syncStatus, set: value => (_syncStatus = value) },
  _pendingSyncs: { get: () => _pendingSyncs, set: value => (_pendingSyncs = value) },
  _lastSyncedAt: { get: () => _lastSyncedAt, set: value => (_lastSyncedAt = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _trackPendingSync: { get: () => _trackPendingSync, set: value => (_trackPendingSync = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  retryFromSyncDot: { get: () => retryFromSyncDot, set: value => (retryFromSyncDot = value), configurable: true },
});
