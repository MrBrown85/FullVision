// @ts-check
/* gb-data.js — Data access layer for FullVision
   Cache-through pattern: Supabase persistence with synchronous in-memory reads.
   - initData(cid) fetches all data from Supabase (or localStorage) into _cache
   - get*() functions read from _cache (synchronous)
   - save*() functions update _cache AND fire background Supabase writes
   - Falls back to localStorage when Supabase is unavailable (file:// or offline)
*/

/**
 * @typedef {Object} Student
 * @property {string} id - Unique student identifier
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} [preferred] - Preferred/nickname
 * @property {string} [pronouns] - e.g. 'she/her', 'they/them'
 * @property {string} [studentNumber]
 * @property {string} [email]
 * @property {string} [dateOfBirth] - YYYY-MM-DD
 * @property {string[]} designations - Special education designation codes
 * @property {string} [enrolledDate] - ISO date
 * @property {any[]} [attendance] - Attendance records
 * @property {string} sortName - 'LastName FirstName' for sorting
 */

/**
 * @typedef {Object} Assessment
 * @property {string} id - Unique assessment identifier
 * @property {string} title - Display title
 * @property {string} date - ISO date string (YYYY-MM-DD)
 * @property {'summative'|'formative'} type
 * @property {string[]} tagIds - Linked learning tag IDs
 * @property {number} [maxPoints] - Max points (points grading mode)
 * @property {number} [weight] - Assessment weight (default 1)
 * @property {string} [rubricId] - Linked rubric ID
 * @property {'individual'|'pairs'|'groups'} [collaboration]
 * @property {string} [moduleId] - Parent module ID
 * @property {string} [notes] - Teacher notes
 * @property {string[]} [coreCompetencyIds] - Linked core competency IDs
 */

export interface Observation {
  id: string;
  studentId: string;
  text: string;
  dims?: Object;
  sentiment?: 'strength' | 'growth' | 'concern' | 'note';
  context?: string;
  created: string;
}

export interface TermRating {
  studentId: string;
  termId: string;
  dims?: Object;
  narrative?: string;
}

/* ══════════════════════════════════════════════════════════════════
   In-memory cache — populated by initData(), read by get*(), updated by save*()
   ══════════════════════════════════════════════════════════════════ */
import {
  COMPLETE_MAX_POINTS,
  isDibelsScored,
  isPointsScored,
  isUnlinkedTag,
  normalizeScoreMod,
  scoreTagIds,
} from './constants.ts';
import {
  _applyBundleCourseConfig,
  _applyBundleCourseRow,
  _cacheFirstEnabled,
  _classBundleEnabled,
  _classMeta,
  _copyKeySaved,
  _copyKeyUnsaved,
  _loadSavedCopy,
  _markSavedCopyDirty,
  _saveClassMeta,
  _savedCopyUsable,
  _startClassCheck,
  _unsentCourseChangesByClass,
} from './data-class-bundle.ts';
import {
  _classUnavailable,
  _clearClassUnavailable,
  _downloadIntoCache,
  _noCopyToOpen,
  _showClassState,
} from './class-state.ts';
import { bumpGradeData } from './calc.ts';
import { tellData } from './data-heard.ts';
import { _evictOldestSavedCopy } from './saved-copy-cleanup.ts';
import { _builtInLearningMap, _dropWaitingOn, _hydrateLearningMap, _mapIdParams } from './data-map-helpers.ts';
import { _dateOnly, _idempotencyKey, _isUuid, _plainObject, _warnWriteRefused, uid } from './data-utilities.ts';
import {
  _gradeCopyEntries,
  _gradeReturnsLoaded,
  _gradeScoresLoaded,
  _loadServerGradeReturns,
  _rekeyGradeReturns,
} from './data-server-rows.ts';
import {
  _gradeReturnsElsewhere,
  _onReturnWriteRefused,
  _onlyOwnReturnSettings,
  _serverKeepsRows,
  saveReturnSettings,
} from './data-draft-returned.ts';
import {
  _onResourceWriteEvent,
  _rekeyResource,
  _resAssessmentRekeyed,
  _resumeHandoutUploads,
} from './data-resources.ts';
// _readBackOwed, _resolveRubricCriteria (rubric-rows-as-sent.js): globals, not imports; a test reruns it as a new page.
import { AppLevel, appOldDotState } from './app-level.ts';
import { ClassCopies } from './class-copies.ts';
import { _scoreEntryKey, _scoreEntryRemoteChanged } from './data-report-notes.ts';
import { _withOwnTotal } from './score-own-total.ts';
import { migrateStudent } from './data-shape-upgrades.ts';
import { retrySupabaseRecovery } from './data-landing.ts';
import { _moveWithNeverSent, _sendWithdrawnNeverSent } from './withdrawn-never-sent.ts';
import { scoreTypeFor } from './data-write-scores.ts';

export let _cache: DataCache = {
  courses: null as Record<string, FvCourse> | null, // COURSES object (global)
  config: null as Record<string, unknown> | null, // gb-config (global)
  students: {}, // keyed by cid
  categories: {}, // keyed by cid
  assessments: {}, // keyed by cid
  scores: {}, // keyed by cid
  learningMaps: {}, // keyed by cid
  courseConfigs: {}, // keyed by cid
  modules: {}, // keyed by cid
  rubrics: {}, // keyed by cid
  rubricChecks: {}, // keyed by cid — ticked Advanced Rubric checkboxes { 'sid:aid': [checkId, …] }
  rubricPrints: {}, // keyed by cid — printed rubric handouts { 'sid:aid': { at: ISO, hash } }
  // keyed by cid — Draft and Returned rows { aid: { sid: row } } (getGradeReturns).
  // Never assign a class's rows here: _saveGradeReturns (a change on this
  // device) and _loadGradeReturns (rows from the server) are the only ways
  // in. Both drop the returned set and calc.js's cached numbers.
  gradeReturns: {},
  gradeReturnsNone: {}, // keyed by cid — true: this device held no rows when getGradeReturns last read it
  dibels: {}, // keyed by cid — DIBELS raw scores { 'sid:aid': { boy|moy|eoy: { orfWrc, orfErrors, mazeCorrect, mazeIncorrect } } }
  flags: {}, // keyed by cid
  goals: {}, // keyed by cid
  goalDates: {}, // keyed by cid — when each goal was set { sid: { secId: ISO } }
  coreSelf: {}, // keyed by cid — Core Competency self-assessments { sid: { termKey: { coreId: entry } } }
  reflections: {}, // keyed by cid
  overrides: {}, // keyed by cid
  statuses: {}, // keyed by cid
  observations: {}, // keyed by cid
  termRatings: {}, // keyed by cid
  customTags: {}, // keyed by cid
  observationTemplates: {}, // keyed by cid — sentence starters
  notes: {}, // keyed by cid
  reportConfig: {}, // keyed by cid
  studentProfileSummaries: {}, // keyed by cid
  withdrawn: {}, // keyed by cid — withdrawn students and their records
  v2Gradebook: {}, // keyed by cid — raw get_gradebook(cid) payload (Phase 3.4+)
};

// Mapping from cache field → localStorage key suffix
export const _DATA_KEYS: Record<string, string> = {
  students: 'students',
  categories: 'categories',
  assessments: 'assessments',
  scores: 'scores',
  learningMaps: 'learningmap',
  courseConfigs: 'courseconfig',
  modules: 'modules',
  rubrics: 'rubrics',
  rubricChecks: 'rubric-checks',
  rubricPrints: 'rubric-prints',
  gradeReturns: 'grade-returns',
  dibels: 'dibels',
  flags: 'flags',
  goals: 'goals',
  goalDates: 'goal-dates',
  coreSelf: 'core-self',
  reflections: 'reflections',
  overrides: 'overrides',
  statuses: 'statuses',
  observations: 'quick-obs',
  termRatings: 'term-ratings',
  customTags: 'custom-tags',
  observationTemplates: 'obs-templates',
  notes: 'notes',
  reportConfig: 'report-config',
  studentProfileSummaries: 'student-profile-summaries',
  withdrawn: 'withdrawn',
};

/* What a grade is worked out from: a write to any of these raises calc.js's grade-data version (bumpGradeData), which
   throws its caches away. Keyed by field name and by saved-copy part, the two ways a write names them. */
const _GRADE_FIELDS = new Set([
  'courses',
  'students',
  'categories',
  'assessments',
  'scores',
  'learningMaps',
  'courseConfigs',
  'rubrics',
  'rubricChecks',
  'gradeReturns',
  'overrides',
  'statuses',
  'withdrawn',
]);
const _GRADE_PARTS = new Set([...[..._GRADE_FIELDS].map(f => _DATA_KEYS[f] || f)]);

export let _useSupabase = false;
export let _teacherId: string | null | undefined = null;
export let _initPromise: (Promise<void> & { _cid?: string }) | null = null; // dedup concurrent initData calls
/* A save this device couldn't keep: localStorage keys that failed for lack of room, whether the outbox has refused a
   write since its last accepted one, and a save the outbox's store had no room for (stats().storageFull). Shown only
   on the sync dot (getSaveProblem), never as a message. */
export const _storageFullKeys = new Set();
export let _outboxRefused = false;

/* The sync dot's explanation while a save problem lasts, or null. */
export function getSaveProblem() {
  if (!_storageFullKeys.size && !_outboxRefused && !window.v2Queue?.stats?.()?.storageFull) return null;
  return "This device's storage is full, so recent changes may not be saved";
}
window.getSaveProblem = getSaveProblem;

export function _saveProblemChanged() {
  if (typeof refreshSyncStatusUI === 'function') refreshSyncStatusUI();
  else _updateSyncIndicator();
}

/* Degraded-mode state (P6.1).
   _supabaseDegraded is set when initial bootstrap fails after retry. While
   degraded, _useSupabase is false but writes still go to the outbox
   (_writesEnabled), which holds them while paused. The recovery probe re-runs
   bootstrap_teacher periodically; on success it flips back to live mode and
   the outbox sends everything saved in the meantime. */
export let _supabaseDegraded = false;
export let _degradedReason: unknown = null;
export let _recoveryProbeTimer: ReturnType<typeof setTimeout> | null = null;
export let _recoveryProbeInFlight = false;
export const _BOOTSTRAP_RETRY_DELAYS_MS = [1000, 2000, 4000];
export const _RECOVERY_PROBE_INTERVAL_MS = 30000;

/* Pending-canonical-course-id state (P6.2).
   createCourse mints a local id (e.g. 'cabc123') synchronously and fires
   create_course async. Any persist call against the local id during the
   in-flight window writes to LS under the local id, then short-circuits at
   the !_isUuid(cid) gate. When the canonical UUID arrives, we (a) migrate
   every gb-{kind}-{localId} LS key + in-memory cache entry to the canonical
   id, (b) replay each entity through its diff-based save so the canonical
   store catches up. Without this, all writes during the create_course
   round-trip were silently dropped. */
export const _pendingLocalCids = new Set();

/* Local-write tracking (docs/write-path-plan.md, Phase 4).
   Every local edit bumps a per-course, per-field counter. A realtime refresh
   waits until the course's writes have landed and the teacher has paused,
   records the counters, and refuses to overwrite any field whose counter
   moved while it was fetching; it runs again later instead. This replaces an
   8-second echo guard, which let a refresh overwrite a write slower than 8s
   and blocked other devices' changes for 8s after every local edit. */
export var _localWrites: Record<string, LocalWriteRecord> = {}; // cid → { at: ms of last local edit, fields: { field: count } }
export var _REFRESH_QUIET_MS = 2000;

export function _markLocalWrite(field: string, cid: string, onlyStudent?: string) {
  if (_GRADE_FIELDS.has(field)) bumpGradeData(onlyStudent);
  if (!cid) return;
  var w = _localWrites[cid] || (_localWrites[cid] = { at: 0, fields: {} });
  w.at = Date.now();
  w.fields[field] = (w.fields[field] || 0) + 1;
  _markSavedCopyDirty(cid);
}

export function _localWriteCount(cid: string, field: string) {
  var w = _localWrites[cid];
  return (w && w.fields[field]) || 0;
}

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
    if (photos) return photos;
    return { status: 'idle', title: 'All changes saved' };
  }
  if (_pendingSyncs > 0) return { status: 'syncing', title: 'Syncing...' };
  if (photos) return photos;
  return { status: 'idle', title: 'All changes saved' };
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

// Landing: the first load, the saved class list, and degraded mode (part) is in shared/data-landing.js.

/* Migrate course-scoped data from a local placeholder cid to the canonical
   UUID returned by create_course (P6.2). The save-function diff path
   compares "what's persisted under this cid" (prev) vs. "what's being
   written" (next); if we migrated LS straight across, prev would equal next
   and the diff would dispatch nothing. So we (a) capture the user's edits
   into a snapshot, (b) clear LS + cache for both ids, (c) re-call each save
   with the snapshot — the diff now sees empty→edits and dispatches full
   inserts to the canonical store. */
export function _migrateCourseDataLocalToCanonical(localId: string, canonicalId: string) {
  if (!localId || !canonicalId || localId === canonicalId) return;
  // Draft and Returned: the saves replayed below are the class's own data
  // moving, not grading. The rule stands aside; the rows move as they are.
  _movingClass = true;
  try {
    _moveWithNeverSent(localId, canonicalId, _moveCourseDataLocalToCanonical); // and its withdrawn students
  } finally {
    _movingClass = false;
  }
}
export function _moveCourseDataLocalToCanonical(localId: string, canonicalId: string) {
  // 1. Snapshot the user's edits from LS (preferred) or cache for each field.
  var userEdits: { [F in Exclude<keyof DataCache, 'courses' | 'config'>]?: DataCache[F][string] } = {};
  Object.keys(_DATA_KEYS).forEach(function (field) {
    var dataKey = _DATA_KEYS[field];
    if (!dataKey) return;
    var raw = ClassCopies.get(dataKey, localId);
    if (raw != null) {
      try {
        (userEdits as Record<string, unknown>)[field] = JSON.parse(raw);
      } catch (e) {
        /* skip un-parseable */
      }
      try {
        ClassCopies.remove(dataKey, localId);
      } catch (e) {
        /* ignore */
      }
    } else if (
      (_cache as CacheByField)[field] &&
      Object.prototype.hasOwnProperty.call((_cache as CacheByField)[field], localId)
    ) {
      (userEdits as Record<string, unknown>)[field] = (_cache as CacheByField)[field][localId];
    }
  });
  // 2. Clear cache for BOTH the local id (no longer valid) and the canonical
  //    id (so the next save's prev-snapshot lookup falls through to empty).
  //    courses and config are global, not keyed by course id: courses is
  //    COURSES itself, so clearing it here deleted the class just created.
  Object.keys(_cache).forEach(function (field) {
    if (field === 'courses' || field === 'config') return;
    var bucket = (_cache as CacheByField)[field];
    if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) return;
    delete bucket[localId];
    delete bucket[canonicalId];
  });
  _forgetServerState(localId);
  _forgetServerState(canonicalId);
  // 3. Replay each entity that had user edits. Each save function diffs
  //    prev=empty (LS cleared above, cache cleared) vs. next=user-edits and
  //    dispatches a full insert through the canonical persist path.
  if (userEdits.students) {
    try {
      saveStudents(canonicalId, userEdits.students);
    } catch (e) {
      console.warn('Pending-cid replay saveStudents failed', e);
    }
  }
  if (userEdits.assessments) {
    try {
      saveAssessments(canonicalId, userEdits.assessments);
    } catch (e) {
      console.warn('Pending-cid replay saveAssessments failed', e);
    }
  }
  if (userEdits.scores) {
    try {
      saveScores(canonicalId, userEdits.scores);
    } catch (e) {
      console.warn('Pending-cid replay saveScores failed', e);
    }
  }
  if (userEdits.statuses) {
    try {
      saveAssignmentStatuses(canonicalId, userEdits.statuses);
    } catch (e) {
      console.warn('Pending-cid replay saveAssignmentStatuses failed', e);
    }
  }
  if (userEdits.categories && typeof saveCategories === 'function') {
    try {
      saveCategories(canonicalId, userEdits.categories);
    } catch (e) {
      console.warn('Pending-cid replay saveCategories failed', e);
    }
  }
  if (userEdits.modules) {
    try {
      saveModules(canonicalId, userEdits.modules);
    } catch (e) {
      console.warn('Pending-cid replay saveModules failed', e);
    }
  }
  if (userEdits.rubrics) {
    try {
      saveRubrics(canonicalId, userEdits.rubrics);
    } catch (e) {
      console.warn('Pending-cid replay saveRubrics failed', e);
    }
  }
  if (userEdits.learningMaps) {
    try {
      saveLearningMap(canonicalId, userEdits.learningMaps);
    } catch (e) {
      console.warn('Pending-cid replay saveLearningMap failed', e);
    }
  }
  // courseConfigs is captured (and cleared) by step 1 like every other keyed
  // field, so without a replay the policy blob written during the in-flight
  // window — the class wizard's calc method and decay weight — is dropped.
  if (userEdits.courseConfigs) {
    try {
      saveCourseConfig(canonicalId, userEdits.courseConfigs);
      // A class made on this device goes up with the Return Grades choice
      // it was made with (Duplicate Class copies the original's): the one
      // time the choice is sent that is not a click on it. Never the
      // switch: a new class's student page is off.
      if (Object.prototype.hasOwnProperty.call(userEdits.courseConfigs, 'return_grades') && _writesEnabled()) {
        saveReturnSettings(canonicalId, {
          return_grades: userEdits.courseConfigs.return_grades as
            import('../types/strict/L2-19').ReturnChoice | undefined,
        });
      }
    } catch (e) {
      console.warn('Pending-cid replay saveCourseConfig failed', e);
    }
  }
  if (userEdits.notes) {
    try {
      saveNotes(canonicalId, userEdits.notes);
    } catch (e) {
      console.warn('Pending-cid replay saveNotes failed', e);
    }
  }
  if (userEdits.customTags) {
    try {
      saveCustomTags(canonicalId, userEdits.customTags);
    } catch (e) {
      console.warn('Pending-cid replay saveCustomTags failed', e);
    }
  }
  // These have no bulk save: each is copied across, and what StudentRecordsSync.replay names is then sent one by one,
  // after the students and the map above.
  [
    'goals',
    'goalDates',
    'coreSelf',
    'reflections',
    'observations',
    'flags',
    'overrides',
    'termRatings',
    'reportConfig',
    'withdrawn',
    'gradeReturns',
  ].forEach(function (field) {
    if ((userEdits as CacheByField)[field] !== undefined && (_cache as CacheByField)[field]) {
      (_cache as CacheByField)[field][canonicalId] = (userEdits as CacheByField)[field];
      var dataKey = _DATA_KEYS[field];
      if (dataKey) _saveCopy(dataKey, canonicalId, JSON.stringify((userEdits as CacheByField)[field]));
    }
  });
  StudentRecordsSync.replay(canonicalId, userEdits as import('./student-records-sync.ts').ReplayHeld);
  // 4. gb-config's active-course pointer is keyed by course id as well. If it
  //    still holds the placeholder, move it across — otherwise it survives the
  //    re-key permanently and every later saveConfig re-sends a non-uuid to
  //    patch_teacher_preferences. This save also lets the server-side pointer
  //    catch up now that a canonical id exists.
  try {
    var cfg = getConfig();
    if (cfg && cfg.activeCourse === localId) {
      saveConfig(Object.assign({}, cfg, { activeCourse: canonicalId }));
    }
  } catch (e) {
    console.warn('Active-course pointer migration failed', e);
  }
}

/* ══════════════════════════════════════════════════════════════════
   Cross-tab conflict detection
   ══════════════════════════════════════════════════════════════════ */
export let _crossTabChannel: BroadcastChannel | null = null;
export let _crossTabAlerted = false;
export let _courseSyncChannel: FvChannel | null = null;
export let _courseSyncCourseId: string | null = null;
// A course_sync_cursor row, or what a client held of one (the camel-case names).
export interface CourseSyncRow {
  gradebook_updated_at?: string | null;
  gradebookUpdatedAt?: string | null;
  student_records_updated_at?: string | null;
  studentRecordsUpdatedAt?: string | null;
  version?: number | null;
  last_client?: string | null;
}
export interface CourseSyncState {
  gradebookUpdatedAt?: string | null;
  studentRecordsUpdatedAt?: string | null;
}
export let _courseSyncState: Record<string, CourseSyncState> = {};

export function _isGradebookField(field: string) {
  return ['students', 'categories', 'assessments', 'scores', 'withdrawn', 'gradeReturns'].indexOf(field) >= 0;
}

export function _isStudentRecordField(field: string) {
  return (
    [
      'flags',
      'goals',
      'reflections',
      'overrides',
      'observations',
      'statuses',
      'termRatings',
      'reportConfig',
      'studentProfileSummaries',
    ].indexOf(field) >= 0
  );
}

/** One class's server-change refresh: what changed, whether a pass runs, and what it saw while it ran. */
export interface RefreshState {
  kind?: string | null;
  running?: Promise<void> | null;
  snapshot?: Record<string, number> | null;
  skipped?: boolean;
  records?: boolean;
}
export var _refreshState: Record<string, RefreshState> = {}; // cid → { kind, running, snapshot, skipped }

/* A course changed on the server (another device, another tab, or our own
   writes landing). Refresh it once it's safe: see _localWrites above. */
export function _handleExternalCourseUpdate(cid: string, kind: string) {
  if (!cid) return Promise.resolve();
  var st = _refreshState[cid] || (_refreshState[cid] = {});
  st.kind = st.kind === 'gradebook' || kind === 'gradebook' ? 'gradebook' : 'student-records';
  if (!st.running) st.running = _runCourseRefresh(cid, st);
  return st.running;
}

export async function _runCourseRefresh(cid: string, st: RefreshState) {
  try {
    // Runs until a pass applies everything. A field skipped because of a
    // newer local edit is fetched again, after the next pause: each pass
    // waits for quiet first, so a teacher who keeps typing costs one fetch
    // per pause, not a busy loop. This used to stop after three passes and
    // leave the class stale until another server change arrived.
    while (st.kind) {
      await _waitForQuietCourse(cid);
      var kind = st.kind;
      st.kind = null;
      st.snapshot = Object.assign({}, (_localWrites[cid] && _localWrites[cid].fields) || {});
      st.skipped = false;
      // The outbox has drained, so what this fetch brings back includes
      // everything sent so far.
      _echoNeedsReload = false;
      var versionBefore = _classVersion[cid];
      const switchesBefore = _classSwitches(cid);
      try {
        if (kind === 'student-records' && !_classBundleEnabled()) {
          // Observations bump the same timestamp, so reload them too.
          await Promise.all([loadStudentProfileSummaries(cid), _hydrateObservations(cid)]);
        } else await initData(cid);
      } catch (e) {
        console.warn('Realtime refresh failed for ' + cid + ':', e);
      } finally {
        st.snapshot = null;
      }
      // A check that found nothing new leaves the page as it is: re-rendering
      // would reset scroll position and open menus for no reason. A load can bring
      // the class's two switches, or goal dates and self-assessments (st.records), with no new version: those redraw too.
      const switched = (switchesBefore !== '' && _classSwitches(cid) !== switchesBefore) || st.records;
      var changed = !_classBundleEnabled() || _classVersion[cid] !== versionBefore || st.skipped || switched;
      if (changed) _invalidateAndRerender();
      if (st.skipped && !st.kind) st.kind = kind;
    }
  } finally {
    st.running = null;
  }
}

/** Class Settings' two switches, to compare before and after a refresh.*/
export function _classSwitches(cid: string) {
  try {
    return JSON.stringify(getCourseFeedbackOptions(cid));
  } catch (e) {
    return '';
  }
}

/* Resolves once nothing is waiting to be sent and the course has had no
   local edit for _REFRESH_QUIET_MS. */
export async function _waitForQuietCourse(cid: string) {
  // On IndexedDB, the outbox has another tab's newest save, which may be what set this refresh going.
  if (window.v2Queue && window.v2Queue.caughtUp) await window.v2Queue.caughtUp();
  while (true) {
    if (_hasUnsentWrites()) {
      await new Promise(function (resolve) {
        setTimeout(resolve, 250);
      });
      continue;
    }
    var last = (_localWrites[cid] && _localWrites[cid].at) || 0;
    var wait = last + _REFRESH_QUIET_MS - Date.now();
    if (wait <= 0) return;
    await new Promise(function (resolve) {
      setTimeout(resolve, wait);
    });
  }
}

/* True when a running refresh must not overwrite this field: the teacher
   edited it after the refresh started. */
export function _refreshMustSkip(cid: string, field: string) {
  var st = _refreshState[cid];
  if (!st || !st.snapshot) return false;
  if (_localWriteCount(cid, field) === (st.snapshot[field] || 0)) return false;
  st.skipped = true;
  return true;
}

/* Realtime reports this page's own changes too. Downloading the whole class
   again for each one (after every burst of grading) is wasted: this page
   already holds the change. A version is this page's own echo when the
   database recorded this page's client id (x-fv-client, shared/supabase.js)
   on exactly the next version, and nothing this page sent since the last
   load comes back changed by the server: a create gets a server id and
   position, a delete cascades, and a write relayed from another tab isn't
   in this page's copy. Anything else reloads as before. */
export var _ECHO_SAFE_RPCS: Record<string, boolean> = {
  upsert_score: true,
  upsert_tag_score: true,
  upsert_rubric_score: true,
  set_rubric_check: true,
  add_criterion_comment: true,
  add_rubric_overall_comment: true,
  set_rubric_printed: true,
  upsert_dibels_score: true,
  set_score_status: true,
  save_score_comment: true,
  save_score_report_note: true,
  clear_score: true,
  update_assessment: true,
  save_collab: true,
  save_assessment_tags: true,
  update_student: true,
  update_enrollment: true,
  update_observation: true,
  delete_observation: true,
  upsert_goal: true,
  upsert_reflection: true,
  upsert_section_override: true,
  clear_section_override: true,
  save_term_rating: true,
  save_report_config: true,
  update_course: true,
  archive_course: true,
  // Return changes only which grades are returned, which the class load does
  // not carry: the rows are read on their own (_refreshGradeReturnsSoon).
  return_grades: true,
  // Marks and reflections are not in the class load either (S9-W1, S10-W1);
  // Return with Mark Up is Return, and gives the marks.
  return_work: true,
  save_markup: true,
  answer_reflection: true,
  return_for_revision: true,
  set_revision_request: true,
  cancel_revision: true,
};
export var _echoNeedsReload = false;

export function _noteOutboxSend(info: { endpoint: string; fromThisTab: boolean } | null | undefined) {
  if (!info || !info.fromThisTab || !_ECHO_SAFE_RPCS[info.endpoint]) _echoNeedsReload = true;
}

export function _isOwnChangeEcho(cid: string, row: CourseSyncRow | null | undefined, version: number) {
  var me = typeof window !== 'undefined' ? window.__fvClientId : null;
  if (!me || !row || row.last_client !== me) return false;
  if (_echoNeedsReload || _classVersion[cid] == null) return false;
  return version === _classVersion[cid] + 1;
}

export function _unsubscribeCourseSyncCursor() {
  var sb = getSupabase();
  if (sb && _courseSyncChannel) {
    try {
      sb.removeChannel(_courseSyncChannel);
    } catch (e) {
      /* ignore channel cleanup failures */
    }
  }
  _courseSyncChannel = null;
  _courseSyncCourseId = null;
}

export function _updateCourseSyncState(cid: string, row: CourseSyncRow | null) {
  if (!cid) return;
  row = row || {};
  _courseSyncState[cid] = {
    gradebookUpdatedAt: row.gradebook_updated_at || row.gradebookUpdatedAt || null,
    studentRecordsUpdatedAt: row.student_records_updated_at || row.studentRecordsUpdatedAt || null,
  };
}

export async function _subscribeCourseSyncCursor(cid: string) {
  if (!_useSupabase || !_isUuid(cid)) return;
  if (_signInWait) {
    // Not before start-up's re-check has passed; nothing waits on it.
    _signInWait.then(function () {
      if (cid === getActiveCourse()) _subscribeCourseSyncCursor(cid);
    });
    return;
  }
  if (_courseSyncCourseId === cid && _courseSyncChannel) return;
  _unsubscribeCourseSyncCursor();

  var sb = getSupabase();
  if (!sb) return;
  if (typeof sb.channel !== 'function') return;

  if (typeof sb.from === 'function') {
    try {
      var baseline = await sb
        .from('course_sync_cursor')
        .select('course_id,gradebook_updated_at,student_records_updated_at')
        .eq('course_id', cid)
        .maybeSingle();
      if (!baseline.error) _updateCourseSyncState(cid, baseline.data);
    } catch (e) {
      console.warn('course_sync_cursor baseline read failed:', e);
    }
  }

  _courseSyncCourseId = cid;
  var joined = false;
  _courseSyncChannel = sb
    .channel('course-sync-' + cid)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'course_sync_cursor',
        filter: 'course_id=eq.' + cid,
      },
      function (payload: FvChangePayload) {
        var next = (payload && payload.new) || {};
        var prev = _courseSyncState[cid] || {};
        _updateCourseSyncState(cid, next);
        // The version moves on every change to the class; the timestamps are
        // for clients from before it existed.
        if (next.version != null && _classBundleEnabled()) {
          var version = Number(next.version);
          if (version === _classVersion[cid]) return;
          if (_isOwnChangeEcho(cid, next, version)) {
            _classVersion[cid] = version;
            return;
          }
          _handleExternalCourseUpdate(cid, 'gradebook');
          return;
        }
        if (next.gradebook_updated_at && next.gradebook_updated_at !== prev.gradebookUpdatedAt) {
          _handleExternalCourseUpdate(cid, 'gradebook');
          return;
        }
        if (next.student_records_updated_at && next.student_records_updated_at !== prev.studentRecordsUpdatedAt) {
          _handleExternalCourseUpdate(cid, 'student-records');
        }
      },
    )
    .subscribe(function (status) {
      if (status === 'CHANNEL_ERROR') {
        console.warn('course_sync_cursor subscription failed for', cid);
      }
      // Events sent while the channel was down are not replayed, so check
      // the class again when it reconnects.
      if (status === 'SUBSCRIBED') {
        if (joined) _revalidateActiveClass();
        joined = true;
      }
    });
}

export function _initCrossTab() {
  if (_crossTabChannel) return;
  _crossTabAlerted = false;
  try {
    _crossTabChannel = new BroadcastChannel('td-data-sync');
    _crossTabChannel.onmessage = function (event) {
      var msg = event && event.data;
      if (msg && msg.type === 'rekey') return _applyRemoteRekey(msg);
      if (!msg || !msg.cid || msg.cid !== getActiveCourse()) return;
      if (_isGradebookField(msg.field)) {
        _handleExternalCourseUpdate(msg.cid, 'gradebook');
      } else if (_isStudentRecordField(msg.field)) {
        _handleExternalCourseUpdate(msg.cid, 'student-records');
      }
    };
  } catch (e) {
    // BroadcastChannel not supported — fall back to storage event
  }
  // Fallback for browsers without BroadcastChannel: the storage event fires
  // when another tab writes localStorage. Only the open class's keys count.
  // With both listeners, every load in one tab (which writes localStorage)
  // made the other tab reload, and that reload made the first one reload.
  if (_crossTabChannel) return;
  ClassCopies.onOtherTab(function (e) {
    var cid = getActiveCourse();
    if (e.key && cid && e.key.startsWith('gb-') && e.key.endsWith('-' + cid) && !_crossTabAlerted) {
      _crossTabAlerted = true;
      _handleExternalCourseUpdate(cid, 'gradebook').finally(function () {
        _crossTabAlerted = false;
      });
    }
  });
}

export function _broadcastChange(cid: string, field: string) {
  if (_crossTabChannel) {
    try {
      _crossTabChannel.postMessage({ type: 'data-changed', cid: cid, field: field });
    } catch (e) {
      /* fire-and-forget — channel may be closed */
    }
  }
}

/* A create landed here and its local id became a server id. The outbox is
   shared, so the tab that queued the create is often not the one that sent
   it; every tab holding the local id in memory needs the new one. */
// What a re-key may carry beside the ids: the student's person and place, and that another tab already did the rest.
export interface RekeyExtra {
  personId?: string | null;
  rosterPosition?: number;
  remote?: boolean;
}
// What a tab tells the others when a create lands (BroadcastChannel 'rekey').
export interface RekeyMessage {
  type?: string;
  cid?: string;
  kind?: string;
  localId?: string;
  serverId?: string;
  extra?: RekeyExtra | null;
}
export function _broadcastRekey(
  cid: string,
  kind: string,
  localId: string,
  serverId: string,
  extra?: RekeyExtra | null,
) {
  if (!_crossTabChannel) return;
  try {
    _crossTabChannel.postMessage({
      type: 'rekey',
      cid: cid,
      kind: kind,
      localId: localId,
      serverId: serverId,
      extra: extra || null,
    });
  } catch (e) {
    /* fire-and-forget */
  }
}

/* The other tab already rewrote the shared gb-* copy, the outbox and the server; this tab only brings its memory in line
   (_applyingRemoteRekey keeps _rekeyField off localStorage). A course moves in COURSES only: the wizard's replay
   (_migrateCourseDataLocalToCanonical) ran in the other tab. */
export var _applyingRemoteRekey = false;
export function _applyRemoteRekey(msg: RekeyMessage | null | undefined) {
  if (!msg || !msg.cid || !msg.kind || !msg.localId || !msg.serverId) return;
  if (msg.kind === 'course') {
    var saved = _readCopy('courses', null, null);
    if (saved && typeof saved === 'object') {
      COURSES = saved;
      _cache.courses = COURSES;
      bumpGradeData();
      tellData('data');
    }
    _pendingLocalCids.delete(msg.localId);
    return;
  }
  _applyingRemoteRekey = true;
  try {
    _rekey(msg.cid, msg.kind, msg.localId, msg.serverId, Object.assign({}, msg.extra || {}, { remote: true }));
  } finally {
    _applyingRemoteRekey = false;
  }
}

/* ══════════════════════════════════════════════════════════════════
   Supabase sync helpers: removed in Phase 6.1 of the reconciliation plan. Writes go through v2 RPC dispatch
   (window.v2.*) from the save paths; offline queuing lives in window.v2Queue (shared/offline-queue.js).
   ══════════════════════════════════════════════════════════════════ */

// Landing: the first load, the saved class list, and degraded mode (part) is in shared/data-landing.js.

/* True while the teacher is typing in a field on the page. Re-rendering then
   replaces the field mid-entry: Chrome fires blur on the removed input, its
   handler saves the half-typed value ("1" of "16"), and the new input shows
   that value, so the number appears to jump around. */
export function _isEditingField() {
  var el = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  if (!el || el === document.body) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export var _rerenderDeferred = false;

/* A press on a button is what usually moves focus out of a field. A redraw
   between its pointerdown and the click swaps the button out from under the
   pointer and the click is lost: Save Categories or Late took a second
   click after typing (Nov 3 sweep). So a redraw that comes during a press
   (often the one that waited for the field) waits for it to finish. */
export var _pointerPressed = false;
export var _pressDeferred = false;
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener(
    'pointerdown',
    function () {
      _pointerPressed = true;
    },
    true,
  );
  ['pointerup', 'pointercancel'].forEach(function (type) {
    document.addEventListener(
      type,
      function () {
        _pointerPressed = false;
      },
      true,
    );
  });
}
export function _afterPress(fn: () => unknown) {
  if (!_pointerPressed) return fn();
  var done = false;
  var run = function () {
    if (done) return;
    done = true;
    document.removeEventListener('pointerup', onEnd, true);
    document.removeEventListener('pointercancel', onEnd, true);
    clearTimeout(guard);
    // The click is dispatched after pointerup in the same task.
    setTimeout(fn, 0);
  };
  var onEnd = function () {
    run();
  };
  document.addEventListener('pointerup', onEnd, true);
  document.addEventListener('pointercancel', onEnd, true);
  // A press that never reports its end (released outside the window).
  var guard = setTimeout(run, 2000);
}

/* Scrolling over a focused number box changes its value in Chrome, one step
   per scroll tick: a teacher who typed 6 and then moved a trackpad or Magic
   Mouse saw it run to 1 or 9, and that number was saved when she left the
   box. Leave the box instead, keeping the typed value, and let the page
   scroll. */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener(
    'wheel',
    function (e) {
      var el = e.target as HTMLInputElement | null;
      if (el && el.tagName === 'INPUT' && el.type === 'number' && el === document.activeElement) el.blur();
    },
    { passive: true, capture: true },
  );
}

/** Shared cache invalidation + re-render for both Realtime and visibility refresh */
export function _invalidateAndRerender() {
  bumpGradeData();
  tellData('data');
  _allTagsCache = {};
  _tagToSectionCache = {};
  // Wait until the teacher leaves the field, and check a tick later: Enter or Tab moves straight into the next one.
  if (_isEditingField()) {
    if (!_rerenderDeferred) {
      _rerenderDeferred = true;
      document.addEventListener(
        'focusout',
        function () {
          setTimeout(function () {
            _rerenderDeferred = false;
            _invalidateAndRerender();
          }, 0);
        },
        { once: true },
      );
    }
    return;
  }
  if (_pointerPressed) {
    if (!_pressDeferred) {
      _pressDeferred = true;
      _afterPress(function () {
        _pressDeferred = false;
        _invalidateAndRerender();
      });
    }
    return;
  }
  // Re-render current page (desktop)
  var currentPage = typeof Router !== 'undefined' && Router.getCurrentPage ? Router.getCurrentPage() : null;
  if (currentPage && currentPage.render) {
    try {
      currentPage.render();
    } catch (e) {
      /* page may not be ready */
    }
  }
  // Re-render current tab (mobile)
  if (window.__MOBILE && typeof _mobileRerender === 'function') {
    try {
      _mobileRerender();
    } catch (e) {
      /* mobile may not be ready */
    }
  }
}

/* ══════════════════════════════════════════════════════════════════
   Visibility-change refresh — re-fetch from Supabase when user returns
   to this tab/app (phone → desktop, tab switch, wake from sleep).
   This is the most reliable cross-device sync mechanism.
   ══════════════════════════════════════════════════════════════════ */
export var _lastVisibilityRefresh = 0;
export var _VISIBILITY_DEBOUNCE = 30000;

/* Coming back to the tab, or back online, checks the open class: realtime
   events can be missed while a laptop sleeps. At most once per 30 seconds;
   an unchanged class costs one small request. Paused sync tries again first. */
export var _visibilityBound = false;
export function _initVisibilityRefresh() {
  if (_visibilityBound || typeof document === 'undefined' || !document.addEventListener) return;
  _visibilityBound = true;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - _lastVisibilityRefresh < _VISIBILITY_DEBOUNCE) return;
    _revalidateActiveClass();
  });
  if (typeof window.addEventListener === 'function') window.addEventListener('online', _revalidateActiveClass);
  document.addEventListener('fv:reconnected', _revalidateActiveClass);
}

export function _revalidateActiveClass() {
  if (_supabaseDegraded) return void retrySupabaseRecovery();
  if (!_useSupabase || !_classBundleEnabled()) return;
  var cid = getActiveCourse();
  if (!cid || !_isUuid(cid)) return;
  _lastVisibilityRefresh = Date.now();
  _handleExternalCourseUpdate(cid, 'gradebook');
}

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

/* courseDayOf(cid, when): the calendar date of `when` (a Date or an ISO
 * timestamp) in the course's timezone, YYYY-MM-DD; '' for no valid time.
 * courseToday(cid) is the same for now.
 *
 * Returns the date in YYYY-MM-DD format, computed in the course's
 * timezone (not the browser's). This matters for reports: a Vancouver
 * teacher grading at 11 pm PST would see UTC midnight fall on the next
 * calendar day if we used `new Date().toISOString().slice(0, 10)`, so the
 * score would appear on reports under tomorrow's date.
 *
 * Courses store their timezone in course.timezone (column added with
 * T-UI-03 default 'America/Vancouver'). Callers pass the course id; we
 * look up the timezone, fall back to the course default, fall back again
 * to UTC. Intl.DateTimeFormat is used because it handles DST correctly. */
export function courseDayOf(cid: string | null | undefined, when: string | Date) {
  var at = when instanceof Date ? when : new Date(when);
  if (isNaN(at.getTime())) return '';
  var tz = 'America/Vancouver';
  try {
    var c = (typeof COURSES !== 'undefined' && cid && COURSES[cid]) || null;
    if (c && typeof c.timezone === 'string' && c.timezone) tz = c.timezone;
  } catch (e) {
    // COURSES not yet initialized — use the default.
  }
  try {
    // 'en-CA' produces YYYY-MM-DD directly when using numeric/2-digit parts.
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(at);
    var y = '',
      m = '',
      d = '';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.type === 'year') y = p.value;
      else if (p.type === 'month') m = p.value;
      else if (p.type === 'day') d = p.value;
    }
    if (y && m && d) return y + '-' + m + '-' + d;
  } catch (e) {
    // Fall through to UTC fallback.
  }
  return at.toISOString().slice(0, 10);
}

/* Today, in the course's timezone. */
export function courseToday(cid: string | null | undefined) {
  return courseDayOf(cid, new Date());
}

/* Fill a course field from this device's saved copy, or a default, without
   writing localStorage or the server baseline. */
export function _keepOrDefaultField(cid: string, field: string, fallback: unknown) {
  if ((_cache as CacheByField)[field][cid] !== undefined) return;
  var key = _DATA_KEYS[field];
  (_cache as CacheByField)[field][cid] = key ? _readCopy(key, cid, fallback) : fallback;
  if (field === 'courseConfigs') _noteSettingsRead(cid);
}

/* The class's settings as this page read them from this device's storage:
   { of: the cached object, copy: a clone of it then }. saveCourseConfig
   sends what differs from the copy the page started from, and until the
   class has loaded from the server (no connection, or sync paused) that is
   this one. Not the storage as it is at the time of the save: another tab
   writes its own changes there, and this page's older values would look
   like changes. Good only while the cache still holds that same object. */
export var _settingsRead: Record<string, { of: Record<string, unknown>; copy: Record<string, unknown> }> = {}; // cid → { of, copy }
export function _noteSettingsRead(cid: string) {
  var value = _cache.courseConfigs[cid];
  if (_plainObject(value)) _settingsRead[cid] = { of: value, copy: _cloneValue(value) };
  else delete _settingsRead[cid];
}

export function _persistLoadedField(cid: string, field: string, value: unknown) {
  if (_refreshMustSkip(cid, field)) return;
  if (_GRADE_FIELDS.has(field)) bumpGradeData();
  (_cache as CacheByField)[field][cid] = value;
  tellData('data');
  if (field === 'scores') _gradeScoresLoaded(cid); // Draft and Returned: the rows are from before this load
  if (field === 'rubrics') _noteRubricsSet(cid);
  var key = _DATA_KEYS[field];
  if (key) {
    // Unchanged data isn't rewritten, so a reload that changed nothing
    // doesn't look like an edit to other tabs or cost a quota write.
    var json = JSON.stringify(value);
    var same = false;
    try {
      same = ClassCopies.get(key, cid) === json;
    } catch (e) {
      same = false;
    }
    if (!same) _saveCopy(key, cid, json, cid === getActiveCourse() ? 'copy' : 'background');
    else _keepText(ClassCopies.key(key, cid), json);
  }
  if (_SERVER_STATE_FIELDS[field]) _rememberServerState(field, cid, value);
}

/* ── Server-state baseline (docs/write-path-plan.md, Phase 2) ──────────────
   What the server is believed to hold for a course field, in client shape.
   Saves diff the current cache against this, not against the localStorage
   copy taken when save() was called. That copy goes stale as soon as an
   earlier save re-keys a local id, and the next save then re-creates the row.

   Set when a field is loaded from the server, and advanced to the cache's
   value each time a save's diff is dispatched — the outbox keeps retrying
   until the server has it. If the server rejects the write instead, or the
   outbox has no room for it, the row goes back (see _baselineUndo below).
   Re-keys patch it alongside the cache. Before the first load (or while
   degraded, loading from localStorage) there is no baseline and saves fall
   back to the call-time localStorage copy. */
export var _SERVER_STATE_FIELDS: Record<string, boolean> = {
  students: true,
  assessments: true,
  categories: true,
  modules: true,
  learningMaps: true,
  notes: true,
  customTags: true,
  observationTemplates: true,
  scores: true,
  statuses: true,
  rubrics: true,
  // The class's settings: saveCourseConfig sends only what differs from it.
  courseConfigs: true,
};
// What the server last held of each class's data, by field then class (the cache's own shapes). A field has an
// entry once its first class is remembered: _hasServerState asks.
type ServerBaselineField = Exclude<keyof DataCache, 'courses' | 'config' | 'v2Gradebook'>;
export type ServerState = { [F in ServerBaselineField]: DataCache[F] };
// The same, reached by a field name held in a variable.
export type ServerStateByName = Record<string, Record<string, unknown>>;
export var _serverState = {} as Partial<ServerState>; // field → cid → value

export function _cloneValue<T>(value: T): T {
  if (value === undefined) return undefined as T;
  try {
    return structuredClone(value);
  } catch (e) {
    return JSON.parse(JSON.stringify(value));
  }
}

export function _rememberServerState(field: string, cid: string, value: unknown) {
  if (!cid) return;
  if (!(_serverState as ServerStateByName)[field]) (_serverState as ServerStateByName)[field] = {};
  (_serverState as ServerStateByName)[field][cid] = _cloneValue(value);
}

export function _hasServerState(field: string, cid: string) {
  return !!(
    (_serverState as ServerStateByName)[field] && (_serverState as ServerStateByName)[field][cid] !== undefined
  );
}

export function _serverStateOr<F extends ServerBaselineField, T>(
  field: F,
  cid: string,
  fallback: T,
): DataCache[F][string] | T;
export function _serverStateOr<T>(field: string, cid: string, fallback: T): unknown;
export function _serverStateOr(field: string, cid: string, fallback: unknown): unknown {
  return _hasServerState(field, cid) ? (_serverState as ServerStateByName)[field][cid] : fallback;
}

/* Drop every baseline for a course whose local data is being wiped, so the
   next save starts from the fallback (empty) copy. */
export function _forgetServerState(cid: string) {
  Object.keys(_serverState).forEach(function (field) {
    delete (_serverState as ServerStateByName)[field][cid];
  });
  delete _keptText['gb-scores-' + cid];
  delete _keptText['gb-statuses-' + cid];
}

/* This tab's own copy of a class's scores and of its statuses: the text of
   this tab's memory of each when it last read it from storage or wrote it
   there (docs/plans/one-mark-save-design.md, step 4). With no baseline, a
   whole-list save works out what this tab changed against it, not against
   the saved copy as another tab may have left it; the group check starts
   from it too. The save guard still reads the saved copy. Forgotten with
   the baseline. In memory only. */
export var _keptText: Record<string, string> = {}; // 'gb-scores-<cid>' or 'gb-statuses-<cid>' → text
/* 'gb-scores-<cid>' → true while this tab's memory of a class's scores may
   hold a change its kept text does not: a whole-list save has started, a
   group copy has changed memory before its save, a write to storage
   failed, or old rubric keys were moved. It goes when a text is next kept.
   While it is set the Draft and Returned rule compares the whole class with
   the saved copy (_gradeBefore). In memory only. */
export var _scoresApart: Record<string, boolean> = {};

export function _keepText(key: string, text: string | null) {
  if (key.indexOf('gb-scores-') !== 0 && key.indexOf('gb-statuses-') !== 0) return;
  if (typeof text === 'string') {
    _keptText[key] = text;
    delete _scoresApart[key];
  } else delete _keptText[key];
}

// The kept text read back, or `fallback` when nothing was kept or it can't
// be read: then a save starts from the saved copy, as before.
export function _keptValue<T>(text: string, fallback: T): T {
  if (typeof text !== 'string') return fallback;
  try {
    var value = JSON.parse(text);
    return value && typeof value === 'object' ? (value as T) : fallback;
  } catch (e) {
    return fallback;
  }
}

/* ── Rejected writes and the baseline (write-path audit §3, §5) ───────────
   A save advances the baseline as it dispatches its diff, so a write the
   server rejects (dead letter) or the outbox refuses (full) would never be
   diffed again. Each write therefore remembers the baseline row it was
   diffed against, and a rejection puts that row back: the next save of the
   field sends it again. Rows of students, assessments, scores and statuses;
   categories go up as one list and handle it in their own save. Other
   fields rely on the outbox's one retry on the next page load. In memory
   only: after a reload the baseline comes from the server again. */
export var _baselineUndo: Record<string, BaselineUndo> = {}; // outbox entry id → { field, cid, match?, prev }

/* A score write this page sent that the server rejected stays in the dead
   letter, and the next page load sends it once more. If the teacher then
   puts the cell back to what the server holds (a clear rejected, the same 17
   typed again), the save sends nothing for it, and that retry would undo the
   retyped score. A save that leaves such a cell as the server has it
   dismisses the rejected write. */
export var _rejectedScoreWrites: Record<string, { cid: string; row: Record<string, unknown> }> = {}; // dead-letter entry id → { cid, row: its payload }

/* Every field a score write sets: the diff's fields and the Note for the
   Report, which save_score_report_note sends on its own. */
export function _sameOnServer(a: FvScoreEntry, b: FvScoreEntry) {
  return !_scoreEntryRemoteChanged(a, b) && (a.reportNote || '') === (b.reportNote || '');
}

export function _dismissOverriddenScoreWrites(
  cid: string,
  baseline: Record<string, FvScoreEntry[]> | null | undefined,
  next: Record<string, FvScoreEntry[]>,
) {
  var q = window.v2Queue;
  if (!q || typeof q.dismissDeadLetter !== 'function') return;
  Object.keys(_rejectedScoreWrites).forEach(function (id) {
    var w = _rejectedScoreWrites[id];
    if (w.cid !== cid) return;
    var sid = w.row.p_enrollment_id as string;
    var aid = w.row.p_assessment_id;
    var cell = function (blob: Record<string, FvScoreEntry[]>) {
      var out: Record<string, FvScoreEntry> = {};
      ((blob && blob[sid]) || []).forEach(function (e) {
        if (e && e.assessmentId === aid) out[_scoreEntryKey(sid, e) as string] = e;
      });
      return out;
    };
    var was: Record<string, FvScoreEntry> = cell(baseline as Record<string, FvScoreEntry[]>);
    var now: Record<string, FvScoreEntry> = cell(next);
    var keys = Object.keys(was);
    var same =
      keys.length === Object.keys(now).length &&
      keys.every(function (k) {
        return now[k] && _sameOnServer(was[k], now[k]);
      });
    if (!same) return;
    delete _rejectedScoreWrites[id];
    q.dismissDeadLetter(id);
  });
}

/* A Missing, Excused or Late mark this page sent that the server rejected
   stays in the dead letter, and the next page load sends it once more. If
   the teacher then puts the cell back to what the server holds (Missing
   rejected, then taken off again), the save sends nothing for it, and that
   retry would put the mark back. A save that leaves such a cell as the
   server has it dismisses the rejected write. */
export var _rejectedStatusWrites: Record<string, { cid: string; row: Record<string, unknown> }> = {}; // dead-letter entry id → { cid, row: its payload }

export function _dismissOverriddenStatusWrites(
  cid: string,
  baseline: Record<string, string> | null | undefined,
  next: Record<string, string>,
) {
  var q = window.v2Queue;
  if (!q || typeof q.dismissDeadLetter !== 'function') return;
  Object.keys(_rejectedStatusWrites).forEach(function (id) {
    var w = _rejectedStatusWrites[id];
    if (w.cid !== cid) return;
    var key = w.row.p_enrollment_id + ':' + w.row.p_assessment_id;
    if (((baseline || {})[key] || null) !== ((next || {})[key] || null)) return;
    delete _rejectedStatusWrites[id];
    q.dismissDeadLetter(id);
  });
}

/* Which baseline row a write sets, from its RPC name and params. */
export interface BaselineParams {
  p_id?: string | null;
  p_enrollment_id?: string | null;
  p_assessment_id?: string | null;
}
export interface BaselineRow {
  field: string;
  match?: string;
  id?: string | null;
  sid?: string | null;
  aid?: string | null;
}
// Kept with an outbox entry: the baseline row its write was diffed against, to put back if the write is rejected.
export interface BaselineUndo {
  field: string;
  cid: string;
  match?: string;
  prev: unknown;
}
export function _baselineRowOf(name: string, params: BaselineParams | null | undefined): BaselineRow | null {
  params = params || {};
  switch (name) {
    case 'update_assessment':
    case 'save_assessment_tags':
    case 'save_collab':
    case 'delete_assessment':
      return { field: 'assessments', match: 'id', id: params.p_id };
    case 'update_enrollment':
      return { field: 'students', match: 'id', id: params.p_id };
    case 'withdraw_student':
      return { field: 'students', match: 'id', id: params.p_enrollment_id };
    case 'update_student':
      return { field: 'students', match: 'personId', id: params.p_id };
    case 'upsert_score':
    case 'upsert_tag_score':
    case 'upsert_rubric_score':
    case 'save_score_comment':
    case 'save_score_report_note':
    case 'clear_score':
      return { field: 'scores', sid: params.p_enrollment_id, aid: params.p_assessment_id };
    case 'set_score_status':
      return { field: 'statuses', sid: params.p_enrollment_id, aid: params.p_assessment_id };
  }
  return null;
}

/* The course whose baseline holds that row. Score and status writes carry
   no course id, so the course is the one whose assessments include it. */
export function _baselineCidOf(row: BaselineRow) {
  var byCid = (_serverState as ServerStateByName)[row.field] || {};
  var cids = Object.keys(byCid);
  for (var i = 0; i < cids.length; i++) {
    var value = byCid[cids[i]];
    if (row.match) {
      if (Array.isArray(value) && value.some(r => r && r[row.match as string] === row.id)) return cids[i];
    } else if (
      _assessmentById(cids[i], row.aid as string) ||
      (value && (value as Record<string, unknown>)[row.sid as string])
    ) {
      return cids[i];
    }
  }
  return null;
}

/* What the baseline holds for the row now, before the save advances it. */
export function _snapshotBaselineRow(name: string, params: BaselineParams | null | undefined): BaselineUndo | null {
  var row = _baselineRowOf(name, params);
  if (!row || (row.match ? !row.id : !row.sid || !row.aid)) return null;
  var cid = _baselineCidOf(row);
  if (!cid) return null;
  var value = (_serverState as ServerStateByName)[row.field][cid];
  var prev;
  if (row.match) {
    prev = _cloneValue(
      (value as Loose<FvScoreEntry>[]).find(
        (r: FvScoreEntry) =>
          r &&
          (r as Loose<FvScoreEntry>)[(row as NonNullable<typeof row>).match as string] ===
            (row as NonNullable<typeof row>).id,
      ),
    );
  } else if (row.field === 'scores') {
    prev = _cloneValue(
      ((value as Record<string, FvScoreEntry[]>)[row.sid as string] || []).filter(
        (e: FvScoreEntry) => e && e.assessmentId === (row as NonNullable<typeof row>).aid,
      ),
    );
  } else {
    prev = (value as Record<string, unknown>)[row.sid + ':' + row.aid];
  }
  return { field: row.field, cid: cid, match: row.match, prev: prev };
}

/* Put a rejected write's row back as it was before the write was diffed.
   The ids come from the entry as it is now, so a re-key since the snapshot
   is kept. */
export function _revertBaselineRow(
  undo: BaselineUndo | null | undefined,
  name: string,
  params: BaselineParams | null | undefined,
) {
  if (!undo || !_hasServerState(undo.field, undo.cid)) return;
  var row = _baselineRowOf(name, params);
  if (!row) return;
  var value = (_serverState as ServerStateByName)[undo.field][undo.cid];
  if (undo.match) {
    if (!Array.isArray(value) || !row.id) return;
    var at = value.findIndex(r => r && r[undo.match as string] === (row as NonNullable<typeof row>).id);
    if (undo.prev === undefined) return;
    var prev = _cloneValue(undo.prev) as Record<string, unknown>;
    prev[undo.match] = row.id;
    if (at >= 0) value[at] = prev;
    else value.push(prev);
    return;
  }
  if (undo.field === 'scores') {
    var entries = ((value as Record<string, FvScoreEntry[]>)[row.sid as string] || []).filter(
      (e: FvScoreEntry) => e && e.assessmentId !== (row as NonNullable<typeof row>).aid,
    );
    ((undo.prev || []) as FvScoreEntry[]).forEach(function (e: FvScoreEntry) {
      entries.push(Object.assign(_cloneValue(e), { assessmentId: (row as NonNullable<typeof row>).aid }));
    });
    if (entries.length) (value as Record<string, FvScoreEntry[]>)[row.sid as string] = entries;
    else delete (value as Record<string, FvScoreEntry[]>)[row.sid as string];
    return;
  }
  var key = row.sid + ':' + row.aid;
  if (undo.prev === undefined) delete (value as Record<string, unknown>)[key];
  else (value as Record<string, unknown>)[key] = undo.prev;
}

/* Pushes the outbox refused, counted so a save can tell its own write was
   refused (it happens synchronously, inside the save). */
export var _writeRefusals = 0;

export function _onWriteRefused(
  name: string,
  params: BaselineParams | null | undefined,
  undo: BaselineUndo | null | undefined,
  reason: string,
  entryId: string | undefined,
) {
  _writeRefusals++;
  _warnWriteRefused(name, reason);
  // A refused create is forgotten, and its row leaves the baseline, so the
  // next save of the field creates it again. Not one refused because a write
  // already waits under its id ('id_taken'): that write is the create.
  var creates = reason === 'id_taken' ? [] : _pendingCreatesByEntry(entryId);
  if (creates.length) _onCreateAbandoned(entryId, false);
  // After the save that dispatched it has advanced the baseline.
  Promise.resolve().then(function () {
    _revertBaselineRow(undo, name, params);
    creates.forEach(function (rec) {
      var field = rec.kind === 'student' ? 'students' : rec.kind === 'assessment' ? 'assessments' : null;
      if (!field || !_hasServerState(field, rec.cid)) return;
      (_serverState as ServerStateByName)[field][rec.cid] = (
        (_serverState as ServerStateByName)[field][rec.cid] as FvScoreEntry[]
      ).filter((r: FvScoreEntry) => !r || r.id !== rec.localId);
    });
  });
  if (!_outboxRefused) {
    _outboxRefused = true;
    _saveProblemChanged();
  }
}

/* Local → server id swaps made this session, per course. Scores and statuses
   entered before a new assessment or student got its server id still carry
   the local id, and a write with a local id is never sent. Every score and
   status save moves them onto the server id first, so they are sent then;
   that also catches a click on a page rendered before the swap. */
export var _idRekeys: Record<string, Record<string, string>> = {}; // cid → { localId: serverId }

export function _applyIdRekeysToScores(cid: string, scores: Record<string, FvScoreEntry[]> | null | undefined) {
  var map = _idRekeys[cid];
  if (!map || !scores) return false;
  var changed = false;
  Object.keys(scores).forEach(function (sid) {
    var entries = scores[sid];
    if (!Array.isArray(entries)) return;
    entries.forEach(function (e) {
      if (e && map[e.assessmentId]) {
        e.assessmentId = map[e.assessmentId];
        changed = true;
      }
    });
    if (map[sid]) {
      scores[map[sid]] = (scores[map[sid]] || []).concat(entries);
      delete scores[sid];
      changed = true;
    }
  });
  return changed;
}

export function _applyIdRekeysToStatuses(cid: string, statuses: Record<string, string> | null | undefined) {
  var map = _idRekeys[cid];
  if (!map || !statuses) return false;
  var changed = false;
  Object.keys(statuses).forEach(function (key) {
    var i = key.indexOf(':');
    if (i < 0) return;
    var sid = key.slice(0, i);
    var aid = key.slice(i + 1);
    var next = (map[sid] || sid) + ':' + (map[aid] || aid);
    if (next === key) return;
    if (statuses[next] === undefined) statuses[next] = statuses[key];
    delete statuses[key];
    changed = true;
  });
  return changed;
}

/* ── Pending creates and re-keys (write-path audit, 2026-10-16, §1, 6, 7, 11)

   A row the teacher adds gets a local id until its create_* / upsert_* lands
   and the server names it. Until then every write that mentions the row
   (a score on a new assessment, a note on a new student, a tag under a new
   section) is queued in the outbox with the local id in its payload and
   blocked_on that id, so it waits behind the create and survives a reload.

   fv-idmap-v1 remembers which outbox entry creates which local id:
     { [cid]: { "<kind>:<localId>": { entryId, endpoint, kind, localId, cid,
                                      queued, at, index?, parent?, row? } } }
   Keys carry the kind because the flat learning map gives a section and its
   tag the same local id. It is read through on every access, so two tabs and
   a reloaded page see the same map.

   When the entry succeeds (the outbox's flush:success, which fires after a
   reload too), _onCreateLanded reads the server id from the result and
   _rekey rewrites the cache, the gb-* copy, the server baseline and the
   queued payloads, then the held writes go out. The creates' own .then
   callbacks call the same function, for the direct-send path without the
   outbox; the second caller finds nothing left to do. */
export var _IDMAP_KEY = 'fv-idmap-v1';
export var _idmapRaw: string | null = null;
// What the idmap (fv-idmap-v1) keeps of a create that waits in the outbox, by class then 'kind:localId'.
export interface PendingCreate {
  entryId: string;
  cid: string;
  kind: string;
  localId: string;
  endpoint: string | null;
  queued: boolean;
  at: number;
  /** A row inside save_categories or upsert_rubric: its place in the list. */
  index?: number;
  /** A criterion inside upsert_rubric: the rubric it belongs to. */
  parent?: string;
  /** A student: the place in the roster. */
  rosterPosition?: number;
  /** A course: a copy, so the class can be put back after a reload. */
  row?: FvCourse;
  /** A check inside upsert_rubric: its criterion's place, its level. */
  critIndex?: number;
  level?: number;
  /** What the rubric's save sent, for the read-back of its new rows (shared/rubric-rows-as-sent.ts). */
  sent?: import('./rubric-rows-as-sent.ts').SentCriterion[] | null;
  _serverRubricId?: string;
}
export type PendingCreateMap = Record<string, Record<string, PendingCreate>>;
export var _idmapCache: PendingCreateMap | null = null;

export function _idmap(): PendingCreateMap {
  var raw: string | null = null;
  try {
    raw = localStorage.getItem(_IDMAP_KEY);
  } catch (e) {
    raw = null;
  }
  if (raw !== _idmapRaw || !_idmapCache) {
    _idmapRaw = raw;
    try {
      _idmapCache = (raw && JSON.parse(raw)) || {};
    } catch (e) {
      _idmapCache = {};
    }
    if (!_idmapCache || typeof _idmapCache !== 'object' || Array.isArray(_idmapCache)) _idmapCache = {};
  }
  return _idmapCache;
}

export function _writeIdmap(map: PendingCreateMap) {
  var raw = JSON.stringify(map);
  _idmapCache = map;
  _idmapRaw = raw;
  if (raw === '{}') {
    try {
      localStorage.removeItem(_IDMAP_KEY);
    } catch (e) {
      /* ignore */
    }
    _idmapRaw = null;
    return;
  }
  _safeLSSet(_IDMAP_KEY, raw);
}

export function _newEntryId() {
  var key = _idempotencyKey();
  if (key) return key;
  // RFC 4122 v4 from Math.random: the server wants a uuid, and an entry id
  // doubles as the idempotency key.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function _pendingKey(kind: string, localId: string) {
  return kind + ':' + localId;
}

/* Remember that `localId` (of `kind`, in course `cid`) is created by the
   outbox entry the record names. Returns the existing record when there
   already is one. extra: { index } for a row inside save_categories,
   { parent, index } for a criterion inside upsert_rubric, { row } for a
   course (so the class can be put back after a reload). */
export function _registerPendingCreate(
  cid: string,
  kind: string,
  localId: string | undefined | null,
  endpoint: string | null,
  extra?: (Partial<Omit<PendingCreate, 'entryId'>> & { entryId?: string | null }) | null,
) {
  if (!cid || !kind || !localId || _isUuid(localId)) return null;
  var map = _idmap();
  var course = map[cid] || (map[cid] = {});
  var key = _pendingKey(kind, localId);
  if (course[key]) return course[key];
  var rec: PendingCreate = {
    entryId: (extra && extra.entryId) || _newEntryId(),
    cid: cid,
    kind: kind,
    localId: localId,
    endpoint: endpoint || null,
    queued: false,
    at: Date.now(),
  };
  if (extra) {
    Object.keys(extra).forEach(function (k) {
      if (k !== 'entryId' && (extra as Loose<PendingCreate>)[k] !== undefined)
        (rec as Loose<PendingCreate>)[k] = (extra as Loose<PendingCreate>)[k];
    });
  }
  course[key] = rec;
  _writeIdmap(map);
  return rec;
}

export function _unregisterPendingCreate(rec: Pick<PendingCreate, 'cid' | 'kind' | 'localId'> | null | undefined) {
  if (!rec) return;
  var map = _idmap();
  var course = map[rec.cid];
  if (!course || !course[_pendingKey(rec.kind, rec.localId)]) return;
  delete course[_pendingKey(rec.kind, rec.localId)];
  if (Object.keys(course).length === 0) delete map[rec.cid];
  _writeIdmap(map);
}

export function _markPendingQueued(entryId: string) {
  if (!entryId) return;
  var map = _idmap();
  var changed = false;
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      var rec = map[cid][key];
      if (rec.entryId === entryId && !rec.queued) {
        rec.queued = true;
        changed = true;
      }
    });
  });
  if (changed) _writeIdmap(map);
}

export function _pendingCreateFor(kind: string, localId: string) {
  if (!localId || _isUuid(localId)) return null;
  var map = _idmap();
  var key = _pendingKey(kind, localId);
  var cids = Object.keys(map);
  for (var i = 0; i < cids.length; i++) {
    if (map[cids[i]][key]) return map[cids[i]][key];
  }
  return null;
}

export function _pendingCreatesByEntry(entryId: string | null | undefined) {
  var out: PendingCreate[] = [];
  if (!entryId) return out;
  var map = _idmap();
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      if (map[cid][key].entryId === entryId) out.push(map[cid][key]);
    });
  });
  return out;
}

/* Pending local ids of every kind but course: a write under a local course
   id is replayed by _migrateCourseDataLocalToCanonical, not re-keyed. */
export function _isPendingLocalId(id: unknown) {
  if (!id || typeof id !== 'string' || _isUuid(id)) return false;
  var map = _idmap();
  var cids = Object.keys(map);
  for (var i = 0; i < cids.length; i++) {
    var course = map[cids[i]];
    var keys = Object.keys(course);
    for (var j = 0; j < keys.length; j++) {
      if (course[keys[j]].localId === id && course[keys[j]].kind !== 'course') return true;
    }
  }
  return false;
}

/* An id a write may carry: the server's, or a local one whose create is
   queued (the write waits behind it and is re-keyed when it lands). */
export function _isSendableId(id: unknown) {
  return _isUuid(id) || _isPendingLocalId(id);
}

/* The record kind each id parameter names. p_id goes by endpoint (_P_ID_KINDS). p_course_id is left out on purpose. */
export var _ID_PARAM_KINDS: Record<string, string> = {
  p_enrollment_id: 'student',
  p_enrollment_ids: 'student',
  p_assessment_id: 'assessment',
  p_assessment_ids: 'assessment',
  p_tag_id: 'tag',
  p_tag_ids: 'tag',
  p_section_id: 'section',
  p_subject_id: 'subject',
  p_competency_group_id: 'group',
  p_rubric_id: 'rubric',
  p_criterion_id: 'criterion',
  p_check_id: 'check',
  p_module_id: 'module',
  p_category_id: 'category',
  p_resource_id: 'resource',
  p_follow_up_of: 'observation',
};
export var _P_ID_KINDS: Record<string, string> = {
  update_assessment: 'assessment',
  delete_assessment: 'assessment',
  save_collab: 'assessment',
  save_assessment_tags: 'assessment',
  update_enrollment: 'student',
  // The person a student is. One whose enrol still waits is named by the row's local id (data-roster.js _personIdOf).
  update_student: 'person',
  upsert_subject: 'subject',
  delete_subject: 'subject',
  upsert_competency_group: 'group',
  delete_competency_group: 'group',
  upsert_section: 'section',
  delete_section: 'section',
  upsert_tag: 'tag',
  delete_tag: 'tag',
  upsert_rubric: 'rubric',
  delete_rubric: 'rubric',
  upsert_module: 'module',
  delete_module: 'module',
  upsert_category: 'category',
  delete_category: 'category',
  update_observation: 'observation',
  update_observation_follow_up: 'observation',
  delete_observation: 'observation',
  upsert_observation_template: 'observationTemplate',
  delete_observation_template: 'observationTemplate',
};
export var _LEARNING_MAP_KINDS: Record<string, boolean> = { subject: true, group: true, section: true, tag: true };

export function _paramKind(endpoint: string, name: string) {
  return name === 'p_id' ? _P_ID_KINDS[endpoint] || null : _ID_PARAM_KINDS[name] || null;
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Local ids in this payload whose create is still pending. */
export function _blockedLocalIds(endpoint: string, params: Record<string, unknown> | null | undefined) {
  var ids: string[] = [];
  _mapIdParams(endpoint, params, function (kind: string, value) {
    if (!_isUuid(value) && _pendingCreateFor(kind, value) && ids.indexOf(value) < 0) ids.push(value);
    return value;
  });
  return ids;
}

/* A swap this page already knows for an id of this kind, or the id. Pages
   rendered before the swap still send the old id. */
export function _resolveKnownId(kind: string, id: string) {
  if (!id || _isUuid(id)) return id;
  if (kind === 'person') return id; // named by its student's local id, whose own swap is to the enrolment
  var cids, i;
  if (_LEARNING_MAP_KINDS[kind]) {
    cids = Object.keys(_learningMapIdRemap);
    for (i = 0; i < cids.length; i++) {
      var known = _learningMapIdRemap[cids[i]];
      if (known && known[kind] && known[kind][id]) return known[kind][id];
    }
    return id;
  }
  cids = Object.keys(_idRekeys);
  for (i = 0; i < cids.length; i++) {
    if (_idRekeys[cids[i]] && _idRekeys[cids[i]][id]) return _idRekeys[cids[i]][id];
  }
  return id;
}

export function _applyKnownRekeys(endpoint: string, params: Record<string, unknown>) {
  var mapped = _mapIdParams(endpoint, params, _resolveKnownId);
  if (mapped.changed) {
    Object.keys(mapped.payload).forEach(function (name) {
      params[name] = mapped.payload[name];
    });
  }
  return params;
}

/* Put the server id into every queued payload still naming the local id, and
   release the entries that were waiting only on it. */
export function _rewriteQueuedIds(kind: string, localId: string, serverId: string) {
  var q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite(function (entry: QueueEntry) {
    var mapped = _mapIdParams(entry.endpoint, entry.payload, function (k, value) {
      return k === kind && value === localId ? serverId : value;
    });
    var waiting = Array.isArray(entry.blocked_on) && entry.blocked_on.indexOf(localId) >= 0;
    // A key given at push (a quiz save's 'id:' + its assessment) follows the id too.
    var keyed = entry.key === 'id:' + localId;
    if (!mapped.changed && !waiting && !keyed) return null;
    var next: QueueRewrite = {
      payload: mapped.payload,
      blockedOn: _blockedLocalIds(entry.endpoint, mapped.payload),
    };
    if (keyed) next.key = 'id:' + serverId;
    return next;
  });
}

/* ── Rewriting the local copies ─────────────────────────────────────────── */

export function _readFieldForRekey(field: string, cid: string) {
  if ((_cache as CacheByField)[field] && (_cache as CacheByField)[field][cid] !== undefined)
    return (_cache as CacheByField)[field][cid];
  var dataKey = _DATA_KEYS[field];
  if (!dataKey) return undefined;
  var raw = _readCopy(dataKey, cid, undefined);
  return raw === null ? undefined : raw;
}

/* Apply transform(value) → changed to a field's cache + gb-* copy and to its
   server baseline. Nothing is diffed or sent: writes that mention the row
   are already in the outbox and are re-keyed there. */
// A class's value of any field the re-key reaches: what a transform is handed.
type RekeyValue = DataCache[ServerBaselineField][string] & Record<string, unknown>;
export function _rekeyField<F extends ServerBaselineField>(
  field: F,
  cid: string,
  transform: (value: DataCache[F][string]) => boolean,
): void;
export function _rekeyField(field: string, cid: string, transform: (value: Record<string, unknown>) => boolean): void;
export function _rekeyField(field: string, cid: string, transform: (value: RekeyValue) => boolean): void {
  var value = _readFieldForRekey(field, cid) as RekeyValue;
  var dataKey = _DATA_KEYS[field];
  var wrote = false;
  if (value !== undefined && transform(value)) {
    if (_GRADE_FIELDS.has(field)) bumpGradeData();
    (_cache as CacheByField)[field][cid] = value;
    if (field === 'rubrics') _noteRubricsSet(cid);
    if (field === 'assessments') _assessmentsRekeyed++; // an id changed in place: _assessmentInClass
    // A re-key from another tab: it wrote the shared copy already.
    if (dataKey && !_applyingRemoteRekey) wrote = _saveCopy(dataKey, cid, JSON.stringify(value));
    if (!_applyingRemoteRekey) {
      _markLocalWrite(field, cid);
      _broadcastChange(cid, field);
    }
  }
  if (_hasServerState(field, cid)) transform((_serverState as ServerStateByName)[field][cid] as RekeyValue);
  // This tab's own copy gets the change the baseline gets, unless the
  // write above just kept the new text.
  var kept = dataKey && !wrote && _keptValue(_keptText['gb-' + dataKey + '-' + cid], null);
  // Set directly: this text is the kept one re-keyed, not memory just read or saved (_scoresApart stays).
  if (kept && transform(kept as RekeyValue)) _keptText['gb-' + dataKey + '-' + cid] = JSON.stringify(kept);
  if (field === 'statuses' || (_withdrawnRecordFields() as Record<string, unknown>)[field])
    _rekeyWithdrawnRecords(field, cid, transform);
}

/* A withdrawn student's records (getWithdrawnStudents) hold the same values
   as the class's maps, for one student. Each is re-keyed by the transform
   the map got, as a one-student map; statuses are keyed 'sid:aid' already. */
export function _rekeyWithdrawnRecords(
  field: string,
  cid: string,
  transform: (value: Record<string, unknown>) => boolean,
) {
  _rekeyField('withdrawn', cid, function (list) {
    var changed = false;
    (Array.isArray(list) ? list : []).forEach(function (w) {
      var records = w && w.records;
      if (!records || (records as Record<string, unknown>)[field] === undefined) return;
      if (field === 'statuses') {
        if (transform(records.statuses as Record<string, unknown>)) changed = true;
        return;
      }
      var one: Record<string, unknown> = {};
      one[w.student && w.student.id] = (records as Record<string, unknown>)[field];
      if (!transform(one)) return;
      (records as Record<string, unknown>)[field] = one[Object.keys(one)[0]];
      changed = true;
    });
    return changed;
  });
}

export function _rekeyRowId(
  rows: { id?: string | null }[] | null | undefined,
  localId: string,
  serverId: string,
  patch?: Record<string, unknown> | null,
) {
  var changed = false;
  (Array.isArray(rows) ? rows : []).forEach(function (row) {
    if (row && row.id === localId) {
      row.id = serverId;
      if (patch) Object.assign(row, patch);
      changed = true;
    }
  });
  return changed;
}

/* Move obj[localId] to obj[serverId]. Two lists are joined; otherwise the
   server-keyed value wins. */
export function _rekeyObjectKey(obj: Record<string, unknown> | null | undefined, localId: string, serverId: string) {
  if (!obj || typeof obj !== 'object' || obj[localId] === undefined) return false;
  var moving = obj[localId];
  delete obj[localId];
  if (obj[serverId] === undefined) obj[serverId] = moving;
  else if (Array.isArray(obj[serverId]) && Array.isArray(moving)) obj[serverId] = obj[serverId].concat(moving);
  return true;
}

export function _rekeyStatusKeys(
  statuses: Record<string, unknown> | null | undefined,
  localId: string,
  serverId: string,
) {
  if (!statuses) return false;
  var changed = false;
  Object.keys(statuses).forEach(function (key) {
    var i = key.indexOf(':');
    if (i < 0) return;
    var sid = key.slice(0, i);
    var aid = key.slice(i + 1);
    var next = (sid === localId ? serverId : sid) + ':' + (aid === localId ? serverId : aid);
    if (next === key) return;
    if (statuses[next] === undefined) statuses[next] = statuses[key];
    delete statuses[key];
    changed = true;
  });
  return changed;
}

export function _rekeyScoreEntries(
  scores: Record<string, FvScoreEntry[]>,
  prop: string,
  localId: string,
  serverId: string,
) {
  var changed = false;
  Object.keys(scores || {}).forEach(function (sid) {
    (Array.isArray(scores[sid]) ? scores[sid] : []).forEach(function (e) {
      if (e && (e as Loose<FvScoreEntry>)[prop] === localId) {
        (e as Loose<FvScoreEntry>)[prop] = serverId;
        changed = true;
      }
    });
  });
  return changed;
}

/* goals / reflections / overrides are { sid: { sectionId: … } }. */
export function _rekeyInnerKeys(obj: Record<string, unknown> | null | undefined, localId: string, serverId: string) {
  var changed = false;
  Object.keys(obj || {}).forEach(function (sid) {
    if (_rekeyObjectKey((obj as Record<string, Record<string, unknown>>)[sid], localId, serverId)) changed = true;
  });
  return changed;
}

export function _rekeyStudentRefs(cid: string, localId: string, serverId: string) {
  const fields = 'scores observations notes flags termRatings goals goalDates coreSelf reflections overrides';
  fields.split(' ').forEach(function (field) {
    _rekeyField(field, cid, function (obj: Record<string, unknown>) {
      return _rekeyObjectKey(obj, localId, serverId);
    });
  });
  _rekeyField('studentProfileSummaries', cid, function (obj) {
    if (!_rekeyObjectKey(obj, localId, serverId)) return false;
    var row = obj[serverId];
    if (row && typeof row === 'object') {
      row.id = serverId;
      if (row.student) row.student.id = serverId;
      if (row.enrollment) row.enrollment.id = serverId;
    }
    return true;
  });
  _rekeyField('statuses', cid, function (statuses) {
    return _rekeyStatusKeys(statuses, localId, serverId);
  });
  // Ticked checkboxes, printed rubrics and DIBELS scores are keyed 'sid:aid'
  // like statuses.
  _rekeyField('rubricChecks', cid, function (checks) {
    return _rekeyStatusKeys(checks, localId, serverId);
  });
  _rekeyField('rubricPrints', cid, function (prints) {
    return _rekeyStatusKeys(prints, localId, serverId);
  });
  _rekeyField('dibels', cid, function (dibels) {
    return _rekeyStatusKeys(dibels, localId, serverId);
  });
}

export function _rekeyAssessmentRefs(cid: string, localId: string, serverId: string) {
  _rekeyField('scores', cid, function (scores: Record<string, FvScoreEntry[]>) {
    return _rekeyScoreEntries(scores, 'assessmentId', localId, serverId);
  });
  _rekeyField('statuses', cid, function (statuses) {
    return _rekeyStatusKeys(statuses, localId, serverId);
  });
  _rekeyField('rubricChecks', cid, function (checks) {
    return _rekeyStatusKeys(checks, localId, serverId);
  });
  _rekeyField('rubricPrints', cid, function (prints) {
    return _rekeyStatusKeys(prints, localId, serverId);
  });
  _rekeyField('dibels', cid, function (dibels) {
    return _rekeyStatusKeys(dibels, localId, serverId);
  });
  _rekeyField('observations', cid, function (obs: Record<string, FvObservation[]>) {
    var changed = false;
    Object.keys(obs || {}).forEach(function (sid) {
      (Array.isArray(obs[sid]) ? obs[sid] : []).forEach(function (o) {
        if (o && o.assignmentContext && o.assignmentContext.assessmentId === localId) {
          o.assignmentContext.assessmentId = serverId;
          changed = true;
        }
      });
    });
    return changed;
  });
}

/* Fields on assessments that point at other rows. The cache is patched and
   saveAssessments runs, so rows the server already has get an
   update_assessment with the new reference; the baseline keeps the old one
   until that diff is dispatched. */
export function _rekeyAssessmentReference(cid: string, kind: string, localId: string, serverId: string) {
  var assessments = structuredClone(getAssessments(cid) || []);
  var changed = false;
  assessments.forEach(function (a: FvAssessment) {
    if (!a) return;
    if (kind === 'tag' && Array.isArray(a.tagIds) && a.tagIds.indexOf(localId) >= 0) {
      a.tagIds = a.tagIds.map(function (id: string) {
        return id === localId ? serverId : id;
      });
      a.tag_ids = a.tagIds;
      changed = true;
    }
    if (kind === 'rubric' && a.rubricId === localId) {
      a.rubricId = serverId;
      changed = true;
    }
    if (kind === 'module' && a.moduleId === localId) {
      a.moduleId = serverId;
      changed = true;
    }
    if (kind === 'category' && (a.categoryId === localId || a.category_id === localId)) {
      a.categoryId = serverId;
      a.category_id = serverId;
      changed = true;
    }
  });
  if (changed) saveAssessments(cid, assessments);
}

/* The one re-key. Rewrites every local copy that names the row, the queued
   writes that were waiting on it, and tells pages holding the old id. */
export function _rekey(cid: string, kind: string, localId: string, serverId: string, extra?: RekeyExtra | null) {
  if (!cid || !kind || !localId || !serverId || localId === serverId) return;
  extra = extra || {};
  if (_LEARNING_MAP_KINDS[kind]) {
    if (!_learningMapIdRemap[cid]) _learningMapIdRemap[cid] = { subject: {}, group: {}, section: {}, tag: {} };
    _learningMapIdRemap[cid][kind][localId] = serverId;
  } else {
    (_idRekeys[cid] = _idRekeys[cid] || {})[localId] = serverId;
  }

  if (kind === 'student') {
    var patch: Record<string, unknown> = { rosterPosition: extra.rosterPosition };
    if (_isUuid(extra.personId)) patch.personId = extra.personId;
    if (patch.rosterPosition === undefined) delete patch.rosterPosition;
    _rekeyField('students', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId, patch);
    });
    _rekeyField('withdrawn', cid, function (list) {
      return _rekeyRowId(
        (Array.isArray(list) ? list : []).map(function (w) {
          return w && w.student;
        }),
        localId,
        serverId,
        _isUuid(patch.personId) ? { personId: patch.personId } : null,
      );
    });
    _rekeyStudentRefs(cid, localId, serverId);
  } else if (kind === 'assessment') {
    _rekeyField('assessments', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentRefs(cid, localId, serverId);
  } else if (_LEARNING_MAP_KINDS[kind]) {
    _rekeyField('learningMaps', cid, function (map) {
      return _patchLearningMapEntityId(map, kind, localId, serverId);
    });
    delete _allTagsCache[cid];
    delete _tagToSectionCache[cid];
    if (kind === 'section') {
      ['goals', 'goalDates', 'reflections', 'overrides'].forEach(function (field) {
        _rekeyField(field, cid, function (obj: Record<string, unknown>) {
          return _rekeyInnerKeys(obj, localId, serverId);
        });
      });
    }
    if (kind === 'tag') {
      _rekeyField('scores', cid, function (scores: Record<string, FvScoreEntry[]>) {
        return _rekeyScoreEntries(scores, 'tagId', localId, serverId);
      });
      var rubricLinksMoved = false;
      _rekeyField('rubrics', cid, function (rubrics) {
        var changed = false;
        (rubrics || []).forEach(function (r) {
          // The whole rubric's competencies, then each criterion's.
          if (r && Array.isArray(r.tagIds) && r.tagIds.indexOf(localId) >= 0) {
            r.tagIds = r.tagIds.map(function (id: string) {
              return id === localId ? serverId : id;
            });
            changed = true;
          }
          ((r && r.criteria) || []).forEach(function (c: FvCriterion) {
            if (c && Array.isArray(c.tagIds) && c.tagIds.indexOf(localId) >= 0) {
              c.tagIds = c.tagIds.map(function (id: string) {
                return id === localId ? serverId : id;
              });
              changed = true;
            }
          });
        });
        if (changed) rubricLinksMoved = true;
        return changed;
      });
      // upsert_rubric drops a competency link whose id is still local, so a
      // rubric saved before its competencies landed (a duplicated class, or
      // a rubric built right after adding competencies) reached the server
      // without them. Send the rubric again now the link has an id.
      if (rubricLinksMoved && !(extra && extra.remote)) _resendRubricLinks(cid);
      _rekeyAssessmentReference(cid, 'tag', localId, serverId);
      _rekeyField('observations', cid, function (obs: Record<string, FvObservation[]>) {
        var changed = false;
        Object.keys(obs || {}).forEach(function (sid) {
          (Array.isArray(obs[sid]) ? obs[sid] : []).forEach(function (o) {
            if (o && o.competencyId === localId) {
              o.competencyId = serverId;
              changed = true;
            }
          });
        });
        return changed;
      });
    }
  } else if (kind === 'rubric') {
    _rekeyField('rubrics', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'rubric', localId, serverId);
  } else if (kind === 'criterion') {
    _rekeyField('rubrics', cid, function (rubrics) {
      var changed = false;
      (rubrics || []).forEach(function (r) {
        if (_rekeyRowId(r && r.criteria, localId, serverId)) changed = true;
      });
      return changed;
    });
    _rekeyField('scores', cid, function (scores: Record<string, FvScoreEntry[]>) {
      return _rekeyScoreEntries(scores, 'tagId', localId, serverId);
    });
  } else if (kind === 'check') {
    // An Advanced Rubric checkbox: in its criterion's list and in the ticks.
    _rekeyField('rubrics', cid, function (rubrics) {
      var changed = false;
      (rubrics || []).forEach(function (r) {
        (r && r.criteria ? r.criteria : []).forEach(function (c) {
          if (_rekeyRowId(c && c.checks, localId, serverId)) changed = true;
        });
      });
      return changed;
    });
    _rekeyField('rubricChecks', cid, function (checks) {
      var changed = false;
      Object.keys(checks || {}).forEach(function (key) {
        var list = checks[key];
        if (!Array.isArray(list)) return;
        var i = list.indexOf(localId);
        if (i < 0) return;
        if (list.indexOf(serverId) >= 0) list.splice(i, 1);
        else list[i] = serverId;
        changed = true;
      });
      return changed;
    });
  } else if (kind === 'module') {
    _rekeyField('modules', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'module', localId, serverId);
  } else if (kind === 'category') {
    _rekeyField('categories', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
    _rekeyAssessmentReference(cid, 'category', localId, serverId);
  } else if (kind === 'observation') {
    _rekeyField('observations', cid, function (obs: Record<string, FvObservation[]>) {
      var changed = false;
      Object.keys(obs || {}).forEach(function (sid) {
        if (_rekeyRowId(obs[sid], localId, serverId)) changed = true;
        // A follow-up is an observation on the server, kept under its own.
        (obs[sid] || []).forEach(function (ob) {
          if (ob && _rekeyRowId(ob.followUps, localId, serverId)) changed = true;
        });
      });
      return changed;
    });
  } else if (kind === 'observationTemplate') {
    _rekeyField('observationTemplates', cid, function (rows) {
      return _rekeyRowId(rows, localId, serverId);
    });
  } else if (kind === 'resource') {
    // A handout or link (Handouts and Links).
    _rekeyResource(cid, localId, serverId);
  }
  _rekeyGradeReturns(cid, localId, serverId);
  if (typeof clearProfCache === 'function') clearProfCache();
  _rekeyGroupRows(cid, kind, localId, serverId); // pair and group pieces (shared/data-group-rows-set.js)
  _rewriteQueuedIds(kind, localId, serverId);
  if (!extra.remote) _broadcastRekey(cid, kind, localId, serverId, extra);

  // Pages hold the old id in their state and markup; swap it and render
  // again, but only when the old id is on screen, so typing isn't disturbed.
  if (typeof document === 'undefined') return;
  if (typeof document.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    document.dispatchEvent(
      new CustomEvent('fv:id-rekeyed', { detail: { cid: cid, kind: kind, from: localId, to: serverId } }),
    );
  }
  var esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(localId) : localId;
  if (document.querySelector('[data-aid="' + esc + '"], [data-sid="' + esc + '"]')) _invalidateAndRerender();
}

/* ── Landing a create ───────────────────────────────────────────────────── */

export function _serverIdFrom(
  rec: PendingCreate,
  data: Record<string, any>, // any: the server's answer to a create: a row, a list of ids or an id
) {
  if (data == null) return null;
  if (rec.endpoint === 'create_student_and_enroll') return (data && data.enrollment_id) || null;
  if (rec.index != null && Array.isArray(data)) return data[rec.index] || null;
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object' && typeof data.id === 'string') return data.id;
  return null;
}

/* The outbox entry `entryId` succeeded with `data`, having sent `sent`: re-key every local id
   it created. Safe to call twice; the second call finds no record. */
export function _onCreateLanded(
  entryId: string | null | undefined,
  data: any, // any: the server's answer to any create: an id, a list of ids, or a row
  sent?: { p_criteria?: import('./rubric-rows-as-sent.ts').SentCriterion[] } | null,
) {
  sent = sent || (_sentDirect[entryId as string] as typeof sent);
  delete _sentDirect[entryId as string];
  var recs = _pendingCreatesByEntry(entryId);
  if (!recs.length) return;
  var rubricIds: Record<string, string> = {};
  recs.forEach(function (rec) {
    if (rec.kind === 'criterion' || rec.kind === 'check') return; // resolved once its rubric is known
    if (rec.kind === 'person') {
      // The enrol answers with the person beside the enrolment: the identity edits that waited take that id.
      _unregisterPendingCreate(rec);
      if (data && _isUuid(data.student_id)) _rewriteQueuedIds('person', rec.localId, data.student_id);
      return;
    }
    var serverId = _serverIdFrom(rec, data);
    if (!serverId || serverId === rec.localId) {
      _unregisterPendingCreate(rec);
      return;
    }
    if (rec.kind === 'course') {
      _onCourseCreated(rec, serverId);
      return;
    }
    _unregisterPendingCreate(rec);
    var extra: RekeyExtra | null = null;
    if (rec.kind === 'student') extra = { personId: data && data.student_id, rosterPosition: rec.rosterPosition };
    _rekey(rec.cid, rec.kind, rec.localId, serverId, extra);
    if (rec.kind === 'rubric') rubricIds[rec.localId] = serverId;
  });
  recs.forEach(function (rec) {
    if (rec.kind !== 'criterion' && rec.kind !== 'check') return;
    var serverRubricId = rubricIds[rec.parent as string] || _resolveKnownId('rubric', rec.parent as string);
    // A row added to a rubric whose own create landed in an earlier page: upsert_rubric answers with the rubric's id.
    if (!_isUuid(serverRubricId) && rec.endpoint === 'upsert_rubric' && _isUuid(data)) serverRubricId = data;
    if (!_isUuid(serverRubricId)) {
      _unregisterPendingCreate(rec);
      return;
    }
    rec._serverRubricId = serverRubricId;
  });
  var criteria = recs.filter(function (rec) {
    return (rec.kind === 'criterion' || rec.kind === 'check') && rec._serverRubricId;
  });
  return criteria.length ? _resolveRubricCriteria(entryId as string, criteria, sent) : undefined;
}
/* What an upsert_rubric sent straight to the server (no outbox) sent, for the read-back of its new rows. */
export var _sentDirect: Record<string, unknown> = {};

/* _resolveRubricCriteria (a rubric's new criteria and checkboxes read back) is in shared/rubric-rows-as-sent.js.
   create_course landed: the class moves to its server id and everything the
   wizard saved under the local id is replayed (P6.2). After a reload COURSES
   no longer holds the local row, so the record keeps a copy. */
export function _onCourseCreated(rec: PendingCreate, canonicalId: string) {
  var localId = rec.localId;
  var course = Object.assign({}, COURSES[localId] || rec.row || { name: 'Untitled Class' }, { id: canonicalId });
  if (!course.__pendingLocalId) course.__pendingLocalId = localId;
  delete COURSES[localId];
  COURSES[canonicalId] = course;
  _cache.courses = COURSES;
  _saveCopy('courses', null, JSON.stringify(COURSES));
  _unregisterPendingCreate(rec);
  _migrateCourseDataLocalToCanonical(localId, canonicalId);
  _pendingLocalCids.delete(localId);
  _broadcastRekey(localId, 'course', localId, canonicalId);
}

/* A create that will never land: forget it, and drop the writes waiting on
   it. `failed` dead-letters them so the loss is visible. */
export function _onCreateAbandoned(entryId: string | null | undefined, failed: boolean, error?: string | null) {
  var q = window.v2Queue;
  _pendingCreatesByEntry(entryId).forEach(function (rec) {
    _unregisterPendingCreate(rec);
    if (rec.kind === 'course') {
      _pendingLocalCids.delete(rec.localId);
      return;
    }
    _dropWaitingOn(q, rec, failed, error as string);
  });
}

export function _onOutboxEvent(evt: QueueEvent) {
  // The phone has no other listener on the queue; keep its dot current.
  _updateSyncIndicator();
  var meta = evt && evt.meta;
  if (!meta) return;
  if (evt.kind === 'coalesce') {
    // The replaced write was diffed against the older baseline row; keep it.
    if (_baselineUndo[meta.from as string]) _baselineUndo[meta.to as string] = _baselineUndo[meta.from as string];
    delete _baselineUndo[meta.from as string];
    return;
  }
  if (!meta.id) return;
  if (evt.kind === 'flush:success') {
    delete _baselineUndo[meta.id as string];
    _onCreateLanded(meta.id as string, meta.data, meta.payload as QueuePayload);
    if ((meta.endpoint as string) === 'import_json_restore')
      _onRestoreLanded(meta.payload as QueuePayload, meta.data as Parameters<typeof _onRestoreLanded>[1]);
    if (_WORK_ENDPOINTS[meta.endpoint as string])
      _onWorkWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as QueuePayload);
    if (_FB_ENDPOINTS[meta.endpoint as string])
      _onFeedbackWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as FbData);
    if (_RES_ENDPOINTS[meta.endpoint as string])
      _onResourceWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data);
  } else if (evt.kind === 'flush:dead-letter') {
    if (_WORK_ENDPOINTS[meta.endpoint as string])
      _onWorkWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as QueuePayload);
    if (_FB_ENDPOINTS[meta.endpoint as string])
      _onFeedbackWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as FbData);
    if (_RES_ENDPOINTS[meta.endpoint as string])
      _onResourceWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data);
    var undo = _baselineUndo[meta.id as string];
    _revertBaselineRow(undo, meta.endpoint as string, meta.payload as QueuePayload);
    delete _baselineUndo[meta.id as string];
    if (undo && undo.field === 'scores')
      _rejectedScoreWrites[meta.id as string] = { cid: undo.cid, row: meta.payload as QueuePayload };
    if (undo && undo.field === 'statuses')
      _rejectedStatusWrites[meta.id as string] = { cid: undo.cid, row: meta.payload as QueuePayload };
    _onCreateAbandoned(meta.id as string, true, meta.error);
    _onReturnWriteRefused(meta.endpoint as string, meta.payload as QueuePayload); // Draft and Returned
  } else if (evt.kind === 'dead-letter:dismiss') {
    delete _rejectedScoreWrites[meta.id as string];
    delete _rejectedStatusWrites[meta.id as string];
  } else if (evt.kind === 'remove') {
    delete _baselineUndo[meta.id as string];
    _onCreateAbandoned(meta.id as string, false);
  }
}

/* A class restore landed (shared/backup-restore.js). The server keeps one
   record per student (DECISIONS "Class backups" 3): a matched student keeps
   the record they had, not the fresh id this device gave them, and
   student_ids maps each sent id to the one used. Point the cached students,
   and queued writes still naming a fresh id, at it. Runs from the outbox's
   own event, so in every tab and after a reload, before the next entry goes. */
export function _onRestoreLanded(
  payload: { p_payload?: { courses?: { id?: string }[] } } | null | undefined,
  data: { student_ids?: Record<string, string> } | null | undefined,
) {
  var studentIds = (data && data.student_ids) || {};
  var courses = payload && payload.p_payload && payload.p_payload.courses;
  var cid = Array.isArray(courses) && courses[0] ? courses[0].id : null;
  var map: Record<string, string> = {};
  Object.keys(studentIds).forEach(function (sent) {
    var used = studentIds[sent];
    if (_isUuid(used) && used !== sent) map[sent] = used;
  });
  if (!cid || !Object.keys(map).length) return;
  _rekeyField('students', cid, function (rows) {
    var changed = false;
    (Array.isArray(rows) ? rows : []).forEach(function (s) {
      if (s && map[s.personId as string]) {
        s.personId = map[s.personId as string];
        changed = true;
      }
    });
    return changed;
  });
  var q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite(function (entry: QueueEntry) {
    var changed = false;
    var next = Object.assign({}, entry.payload);
    Object.keys(next).forEach(function (name) {
      var value = next[name];
      if (typeof value === 'string' && map[value]) {
        next[name] = map[value];
        changed = true;
      } else if (
        Array.isArray(value) &&
        value.some(function (v) {
          return map[v];
        })
      ) {
        next[name] = value.map(function (v) {
          return map[v] || v;
        });
        changed = true;
      }
    });
    return changed ? { payload: next, blockedOn: entry.blocked_on } : null;
  });
}

/* Once per page: forget records whose entry is gone (sent, dead-lettered or
   cleared by an earlier session before it could re-key) and records a
   chain never got to push, then let the queue re-check what is blocked. */
export function _prunePendingCreates(q: Window['v2Queue']) {
  var map = _idmap();
  var now = Date.now();
  var changed = false;
  var unread = !!q.stats && q.stats().unread; // the outbox's store may hold saves this page cannot read, this among them
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      var rec = map[cid][key];
      var stale = rec.queued ? !unread && !q.has(rec.entryId) : now - (rec.at || 0) > 5 * 60 * 1000;
      if (!stale || _readBackOwed(q, rec)) return; // a criterion whose id the page before this one had not read back
      delete map[cid][key];
      changed = true;
    });
    if (Object.keys(map[cid]).length === 0) delete map[cid];
  });
  if (changed) _writeIdmap(map);
  if (typeof q.rewrite === 'function') {
    q.rewrite(function (entry: QueueEntry) {
      if (!Array.isArray(entry.blocked_on) || !entry.blocked_on.length) return null;
      return { payload: entry.payload, blockedOn: _blockedLocalIds(entry.endpoint, entry.payload) };
    });
  }
}

/* Rows in a saved array that still have local ids and no pending create get
   one now, before the save's chain runs, so a write made in the same tick
   already waits on them. */
export function _registerLocalRows(
  cid: string,
  kind: string,
  rows: { id?: string | null }[] | null | undefined,
  endpoint: string,
) {
  if (!_isUuid(cid)) return;
  (rows || []).forEach(function (row, idx: number) {
    if (!row || !row.id || _isUuid(row.id)) return;
    if (_resolveKnownId(kind, row.id) !== row.id) return;
    _registerPendingCreate(cid, kind, row.id, endpoint, kind === 'student' ? { rosterPosition: idx } : null);
  });
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

// _registerRubricRows is in shared/data-map-helpers.js, beside _registerLearningMapRows.

/* Categories (getCategories, saveCategories, getCategoryById, _persistCategoriesToCanonical, _guardCategorySave, getCategoryDraft)
   are in shared/data-categories.js, which loads just after this file. */

/* Student profile summaries (getStudentProfileSummaries, loadStudentProfileSummaries, _applyStudentProfileSummaries) are in
   shared/data-profile-summaries.js, which loads just after this file. _isMissingRpcError stays here: other code uses it. */

export function _isMissingRpcError(error: { code?: string; message?: string; details?: string } | null | undefined) {
  var msg = '';
  if (error && error.code) msg += error.code + ' ';
  if (error && error.message) msg += error.message + ' ';
  if (error && error.details) msg += error.details + ' ';
  return /PGRST202|function .*not found|could not find the function|schema cache/i.test(msg);
}

// A roster row as a server list sends it (snake case) or as a client copy holds it (camel case): either spelling.
export interface RosterRow {
  enrollment_id?: string;
  enrollmentId?: string;
  id?: string;
  student_id?: string;
  studentId?: string;
  person_id?: string;
  personId?: string;
  first_name?: string;
  firstName?: string;
  last_name?: string;
  lastName?: string;
  preferred_name?: string;
  preferred?: string;
  preferred_first_name?: string;
  preferredFirstName?: string;
  pronouns?: string;
  student_number?: string;
  local_student_number?: string;
  studentNumber?: string;
  email?: string;
  date_of_birth?: string;
  dateOfBirth?: string;
  designations?: string[];
  designation_codes?: string[];
  enrolled_at?: string;
  enrolled_on?: string;
  enrolled_date?: string;
  enrolledDate?: string;
  attendance?: unknown[];
  sort_name?: string;
  roster_position?: number | string;
  rosterPosition?: number | string;
  is_flagged?: boolean | null;
  isFlagged?: boolean | null;
}
export function _canonicalRosterRowsToStudents(rows: RosterRow[] | null | undefined) {
  return (rows || [])
    .map(function (r) {
      return {
        id: (r.enrollment_id || r.enrollmentId || r.id || r.student_id || r.studentId) as string,
        personId: r.student_id || r.studentId || r.person_id || r.personId || null,
        firstName: r.first_name || r.firstName || '',
        lastName: r.last_name || r.lastName || '',
        preferred: r.preferred_name || r.preferred || r.preferred_first_name || r.preferredFirstName || '',
        pronouns: r.pronouns || '',
        studentNumber: r.student_number || r.local_student_number || r.studentNumber || '',
        email: r.email || '',
        dateOfBirth: r.date_of_birth || r.dateOfBirth || '',
        designations: r.designations || r.designation_codes || [],
        enrolledDate: _dateOnly(r.enrolled_at || r.enrolled_on || r.enrolled_date || r.enrolledDate),
        attendance: r.attendance || [],
        sortName: r.sort_name || '',
        rosterPosition: Number(r.roster_position || r.rosterPosition || 0),
        isFlagged: !!(r.is_flagged ?? r.isFlagged),
      };
    })
    .sort(function (a, b) {
      if (a.rosterPosition && b.rosterPosition && a.rosterPosition !== b.rosterPosition) {
        return a.rosterPosition - b.rosterPosition;
      }
      return fullName(a).localeCompare(fullName(b));
    });
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

export function _assessmentFromDetail(existing: FvAssessment | null | undefined, detail: FvAssessmentDetail) {
  existing = existing || ({} as FvAssessment);
  var a = ((detail && detail.assessment) || {}) as NonNullable<FvAssessmentDetail['assessment']>;
  var linkedTags =
    detail && Array.isArray(detail.linked_tags)
      ? detail.linked_tags
      : detail && Array.isArray(detail.linkedTags)
        ? detail.linkedTags
        : [];
  var tagIds = linkedTags
    .map(function (tag: { id?: string }) {
      return tag && tag.id;
    })
    .filter(Boolean) as string[];
  var next = Object.assign({}, existing);
  if (a.id) next.id = a.id;
  if (a.title !== undefined) next.title = a.title || '';
  if (a.description !== undefined) next.description = a.description || '';
  if (a.category_id !== undefined) {
    next.categoryId = a.category_id || null;
    next.category_id = a.category_id || null;
  }
  if (a.score_mode !== undefined) {
    next.scoreMode = a.score_mode || 'proficiency';
    next.score_mode = a.score_mode || 'proficiency';
  }
  if (a.max_points !== undefined) {
    next.maxPoints = a.max_points != null ? Number(a.max_points) : null;
    next.max_points = next.maxPoints;
  }
  if (a.weight !== undefined) next.weight = a.weight != null ? Number(a.weight) : 1;
  if (a.date_assigned !== undefined) {
    next.date = _dateOnly(a.date_assigned);
    next.assigned_at = _dateOnly(a.date_assigned);
  }
  if (a.due_date !== undefined) {
    next.dueDate = _dateOnly(a.due_date);
    next.due_date = _dateOnly(a.due_date);
  }
  if (a.rubric_id !== undefined) next.rubricId = a.rubric_id || '';
  if (a.module_id !== undefined) next.moduleId = a.module_id || '';
  if (a.copy_group !== undefined) next.copyGroup = a.copy_group || null;
  if (a.is_draft !== undefined) next.isDraft = !!a.is_draft;
  if (a.students_see_factored !== undefined) next.studentsSeeFactored = !!a.students_see_factored;
  if (a.core_competency_ids !== undefined) next.coreCompetencyIds = _coreCompetencyIdsOf(a.core_competency_ids);
  if (a.evidence_type !== undefined) next.evidenceType = a.evidence_type || '';
  if (a.collab_mode !== undefined) next.collaboration = _localCollabModeFromCanonical(a.collab_mode || 'individual');
  if (a.collab_config !== undefined && a.collab_config) {
    if (a.collab_config.pairs) next.pairs = a.collab_config.pairs;
    if (a.collab_config.groups) next.groups = a.collab_config.groups;
    if (a.collab_config.excludedStudents) next.excludedStudents = a.collab_config.excludedStudents;
    if (a.collab_config.groupCount) next.groupCount = a.collab_config.groupCount;
    if (a.collab_config.gradedSeparately) next.gradedSeparately = a.collab_config.gradedSeparately;
    _groupKeysFromConfig(next, a.collab_config); // groupGradeAside, eachStudent, apart (shared/data-group-rows.js)
  }
  // The server's list is the truth, empty included: an assessment whose last
  // competency was unlinked has none.
  var sentTags = detail && (Array.isArray(detail.linked_tags) || Array.isArray(detail.linkedTags));
  if (tagIds.length || sentTags || !Array.isArray(next.tagIds)) {
    next.tagIds = tagIds;
    next.tag_ids = tagIds;
  }
  next.has_rubric = !!(a.rubric_id || detail.rubric);
  return next;
}

export function _pushHydratedScore(scores: Record<string, FvScoreEntry[]>, sid: string, entry: FvScoreEntry) {
  if (!sid || !entry || !entry.assessmentId) return;
  if (!scores[sid]) scores[sid] = [];
  var keyTag = entry.tagId || '';
  var existing = scores[sid].find(function (candidate) {
    return candidate.assessmentId === entry.assessmentId && (candidate.tagId || '') === keyTag;
  });
  if (existing) {
    // A criterion note the server no longer has is gone here too.
    if (!entry.critNote) delete existing.critNote;
    if (!entry.critBeyond) delete existing.critBeyond;
    if (!entry.critOwn) delete existing.critOwn;
    Object.assign(existing, entry);
  } else scores[sid].push(entry);
}

export function _scoreEntryFromCanonical(
  cid: string,
  assessment: FvAssessment,
  tagId: string,
  value: number | string | null | undefined,
  comment: string | null | undefined,
  modifier?: number | string | null,
  criterionComment?: string | null,
  criterionBeyond?: string | null,
  reportNote?: string | null,
  criterionOwn?: string | null,
) {
  var entry: FvScoreEntry = {
    // Deterministic, so loading the same server data twice writes the same
    // localStorage string: a changing value here made every load look like an
    // edit to other tabs, which then reloaded too.
    id: [assessment.id, tagId || 'overall'].join(':'),
    assessmentId: assessment.id,
    tagId: tagId || '',
    // No value on points or Complete/Incomplete work is no score (a 0 there
    // is a score); on proficiency work 0 is unscored.
    score: value == null || value === '' ? (isPointsScored(assessment) ? null : 0) : Number(value),
    date: assessment.date || assessment.assigned_at || courseToday(cid),
    type: scoreTypeFor(assessment),
    note: comment || '',
    created: assessment.date || assessment.assigned_at || '',
  };
  var mod = normalizeScoreMod(entry.score, modifier);
  if (mod) entry.mod = mod;
  // The teacher's note on a rubric criterion (set on every score key the
  // criterion fans out to) or on a competency, printed on the rubric handout.
  if (criterionComment) entry.critNote = String(criterionComment);
  // A single-point rubric's Went Beyond note (rubric_score.beyond).
  if (criterionBeyond) entry.critBeyond = String(criterionBeyond);
  // Pair and group work: the line for this student alone under the
  // group's comment (rubric_score.own_comment). Never copied to the group.
  if (criterionOwn) entry.critOwn = String(criterionOwn);
  // The Note for the Report on the whole piece (score.report_note), set on
  // every score entry of the cell, like the overall comment.
  if (reportNote) entry.reportNote = String(reportNote);
  return entry;
}

/* A piece of work as this page holds it (getAssessments), the copy every
   screen draws from, so a grade is saved for the piece as the teacher sees
   it: its competencies, scoring, rubric and groups as they are now. The
   row the class load sent (_cache.v2Gradebook) is read only for a piece
   this page does not hold. Reading the load's row first sent a competency
   added since the load, and every competency of work switched from points,
   as the piece's overall score, and filled no group-mates: that row has
   collab_mode and collab_config, not collaboration and groups. */
export function _assessmentById(cid: string, aid: string) {
  var mine = _assessmentInClass(cid, aid); // shared/data-assessments.js: by an index kept with the list
  if (mine) return mine;
  var gb = _cache.v2Gradebook && _cache.v2Gradebook[cid];
  return (
    (gb &&
      (gb.assessments || []).find(function (assessment: FvAssessment) {
        return assessment && assessment.id === aid;
      })) ||
    null
  );
}

export function _rubricForAssessment(cid: string, assessment: FvAssessment) {
  if (!assessment) return null;
  var rubricId = assessment.rubricId || assessment.rubric_id;
  if (!rubricId) return null;
  return getRubricById(cid, rubricId) || null;
}

export function _rubricCriterionById(cid: string, assessment: FvAssessment, criterionId: string) {
  var rubric = _rubricForAssessment(cid, assessment);
  if (!rubric || !criterionId) return null;
  return (
    (rubric.criteria || []).find(function (criterion: FvCriterion) {
      return criterion && criterion.id === criterionId;
    }) || null
  );
}

/* The key an unscored entry carrying only the overall comment (or Note for
   the Report) sits under. Rubric work keys entries by criterion, and an
   entry under a competency there is moved onto its criteria
   (_migrateRubricScoreKeys), so it takes the first criterion. */
export function _noteOnlyScoreKey(cid: string, assessment: FvAssessment) {
  var rubric = _rubricForAssessment(cid, assessment);
  var first = rubric && (rubric.criteria || [])[0];
  if (first && first.id) return first.id;
  return scoreTagIds(assessment)[0] || '';
}

// A server rubric_score row is kept under its criterion's own id.
export function _rubricCriterionTagIds(cid: string, assessment: FvAssessment, criterionId: string) {
  return [criterionId];
}

/* What a score key names, for column headers and grading rows: a
   competency, a rubric criterion with no competency, or the one overall
   score. `tag` is set only for a competency. */
export function scoreKeyInfo(cid: string, assessment: FvAssessment, key: string) {
  var tag = getTagById(cid, key);
  if (tag) return { id: key, label: tag.label, text: tag.text, tag: tag };
  if (isUnlinkedTag(key)) return { id: key, label: 'Overall', text: 'Not linked to a competency' };
  var criterion = _rubricCriterionById(cid, assessment, key);
  if (criterion) {
    var name = criterion.name || 'Criterion';
    var codes = (criterion.tagIds || [])
      .map(function (tid: string) {
        var t = getTagById(cid, tid);
        return t ? t.code || t.label || '' : '';
      })
      .filter(Boolean);
    return {
      id: key,
      label: name,
      text: codes.length ? name + ' \u00b7 ' + codes.join(', ') : name + ': counts toward the overall grade only',
    };
  }
  return null;
}

export async function _hydrateAssessmentDetails(cid: string) {
  if (!window.v2 || typeof window.v2.getAssessmentDetail !== 'function') return;
  var assessments = getAssessments(cid).slice();
  if (assessments.length === 0) {
    _persistLoadedField(cid, 'scores', {});
    _persistLoadedField(cid, 'statuses', {});
    return;
  }

  var byId: Record<string, FvAssessment> = {};
  assessments.forEach(function (assessment: FvAssessment) {
    if (assessment && assessment.id) byId[assessment.id] = assessment;
  });
  var scores = structuredClone(getScores(cid) || {});
  var statuses = structuredClone(getAssignmentStatuses(cid) || {});
  var batchSize = 4;

  for (var i = 0; i < assessments.length; i += batchSize) {
    var batch = assessments.slice(i, i + batchSize);
    var results = await Promise.all(
      batch.map(function (assessment: FvAssessment) {
        if (!assessment || !_isUuid(assessment.id)) return Promise.resolve(null);
        return window.v2.getAssessmentDetail(assessment.id).catch(function (e) {
          return { error: e };
        });
      }),
    );

    results.forEach(function (res, idx: number) {
      if (!res || res.error) {
        if (res && res.error) console.warn('get_assessment_detail failed:', res.error);
        return;
      }
      var detail = _rpcObject(res.data !== undefined ? res.data : res);
      if (!detail || !detail.assessment || !detail.assessment.id) return;
      var merged = _assessmentFromDetail(batch[idx], detail);
      byId[merged.id] = merged;

      (detail.cells || []).forEach(function (cell: FvGradebookCell) {
        var sid = (cell.enrollment_id || cell.enrollmentId) as string; // checked just below
        if (!sid) return;
        var comment = (cell.score && cell.score.comment) || '';
        var status = cell.score && cell.score.status;
        if (status) statuses[sid + ':' + merged.id] = status;

        var tagScores = isPointsScored(merged) ? [] : cell.tag_scores || cell.tagScores || [];
        (tagScores || []).forEach(function (tagScore: FvGradebookTagScore) {
          var tagId = tagScore && (tagScore.tag_id || tagScore.tagId);
          if (!tagId) return;
          _pushHydratedScore(
            scores,
            sid,
            _scoreEntryFromCanonical(cid, merged, tagId, tagScore.value, comment, tagScore.modifier, tagScore.comment),
          );
        });
        var rubricScores = cell.rubric_scores || cell.rubricScores || [];
        (rubricScores || []).forEach(function (rubricScore: FvGradebookRubricScore) {
          var criterionId = rubricScore && (rubricScore.criterion_id || rubricScore.criterionId);
          if (!criterionId) return;
          _rubricCriterionTagIds(cid, merged, criterionId).forEach(function (tagId) {
            _pushHydratedScore(
              scores,
              sid,
              _scoreEntryFromCanonical(
                cid,
                merged,
                tagId,
                rubricScore.value,
                comment,
                rubricScore.modifier,
                rubricScore.comment,
                rubricScore.beyond,
                undefined,
                rubricScore.own,
              ),
            );
          });
        });
        // Rubric work's level lives in its rubric_scores, never under a tag.
        // A comment saved before any level (value null) keeps its entry too.
        if (
          cell.score &&
          (cell.score.value != null || (comment && tagScores.length === 0 && rubricScores.length === 0)) &&
          ((tagScores.length === 0 && rubricScores.length === 0) || isPointsScored(merged))
        ) {
          var fallbackTag = cell.score.value == null ? _noteOnlyScoreKey(cid, merged) : scoreTagIds(merged)[0];
          var fromRow = _scoreEntryFromCanonical(cid, merged, fallbackTag, cell.score.value, comment);
          _pushHydratedScore(scores, sid, _withOwnTotal(merged, cell.score, fromRow));
        }
      });
    });
  }

  _persistLoadedField(
    cid,
    'assessments',
    assessments.map(function (assessment: FvAssessment) {
      return byId[assessment.id] || assessment;
    }),
  );
  _persistLoadedField(cid, 'scores', scores);
  _persistLoadedField(cid, 'statuses', statuses);
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Observation helpers and loading (_observationDims, _observationLevel, _observationsPayloadToBlob,
   _hydrateObservations, _loadOlderObservations) are in shared/data-observations.js, which loads just after this file. */

export async function _hydrateCanonicalDetails(cid: string) {
  await Promise.all([_hydrateLearningMap(cid), _hydrateObservations(cid)]);
  try {
    var canonicalRubrics = await _loadCanonicalRubrics(cid);
    _persistLoadedField(cid, 'rubrics', canonicalRubrics || []);
  } catch (e) {
    console.warn('Rubric read failed for ' + cid + '; keeping existing rubrics:', e);
  }
  await _hydrateAssessmentDetails(cid);
}

export function _gradebookCellsToScoreCache(
  cid: string,
  assessments: FvAssessment[],
  cells: Record<string, Record<string, FvGradebookCell>>,
) {
  var byAssessment: Record<string, FvAssessment> = {};
  (assessments || []).forEach(function (assessment: FvAssessment) {
    if (assessment && assessment.id) byAssessment[assessment.id] = assessment;
  });
  var scores: Record<string, FvScoreEntry[]> = {};
  var statuses: Record<string, string> = {};
  Object.keys(cells || {}).forEach(function (sid) {
    var studentCells = cells[sid] || {};
    Object.keys(studentCells).forEach(function (aid) {
      var cell = studentCells[aid] || {};
      var assessment = byAssessment[aid] || { id: aid, tagIds: [] };
      var comment = (cell.score && cell.score.comment) || '';
      var reportNote = (cell.score && cell.score.report_note) || '';
      if (cell.score && cell.score.status) statuses[sid + ':' + aid] = cell.score.status;
      (cell.tag_scores || cell.tagScores || []).forEach(function (tagScore: FvGradebookTagScore) {
        var tagId = tagScore && (tagScore.tag_id || tagScore.tagId);
        if (!tagId) return;
        _pushHydratedScore(
          scores,
          sid,
          _scoreEntryFromCanonical(
            cid,
            assessment,
            tagId,
            tagScore.value,
            comment,
            tagScore.modifier,
            tagScore.comment,
            null,
            reportNote,
          ),
        );
      });
      (cell.rubric_scores || cell.rubricScores || []).forEach(function (rubricScore: FvGradebookRubricScore) {
        var criterionId = rubricScore && (rubricScore.criterion_id || rubricScore.criterionId);
        if (!criterionId) return;
        _rubricCriterionTagIds(cid, assessment, criterionId).forEach(function (tagId) {
          _pushHydratedScore(
            scores,
            sid,
            _scoreEntryFromCanonical(
              cid,
              assessment,
              tagId,
              rubricScore.value,
              comment,
              rubricScore.modifier,
              rubricScore.comment,
              rubricScore.beyond,
              reportNote,
              rubricScore.own,
            ),
          );
        });
      });
      var hasAssessmentEntry =
        scores[sid] &&
        scores[sid].some(function (entry: FvScoreEntry) {
          return entry.assessmentId === aid;
        });
      // A comment or Note for the Report saved before any level is a score
      // row with no value: it still needs an entry to carry it (score null
      // on points and Complete/Incomplete work, where a 0 is a score).
      var noteOnly = !!(comment || reportNote);
      if (cell.score && (cell.score.value != null || noteOnly) && !hasAssessmentEntry) {
        var made = _scoreEntryFromCanonical(
          cid,
          assessment,
          cell.score.value == null ? _noteOnlyScoreKey(cid, assessment) : scoreTagIds(assessment)[0],
          cell.score.value,
          comment,
          isPointsScored(assessment) ? 0 : cell.score.modifier,
          null,
          null,
          reportNote,
        );
        // With the score's own total (score.out_of): score-own-total.js.
        _pushHydratedScore(scores, sid, _withOwnTotal(assessment, cell.score, made));
      }
    });
  });
  return { scores: scores, statuses: statuses };
}

/* Convert v2 get_gradebook(cid) payload → per-course cache blobs.
   Payload shape (read-paths.sql §2.1):
     { course, students:[{enrollment_id, student_id, first_name, last_name,
                          roster_position, is_flagged}],
       assessments:[{id, title, category_id, score_mode, max_points,
                     has_rubric, date_assigned, due_date, display_order}],
       cells: { enrollment_id → { assessment_id → {kind, value,
                                                   score:{value,status,comment}} } },
       row_summaries: { enrollment_id → {letter, overall_proficiency, counts} } } */
export function _v2GradebookToCache(cid: string, payload: FvGradebookPayload) {
  payload = payload || {};
  var categories = (payload.categories || [])
    .map(function (c: FvCategoryRow) {
      return {
        id: c.id,
        name: c.name || '',
        weight: Number(c.weight || 0),
        displayOrder: Number(c.display_order || c.displayOrder || 0),
        calcMode: categoryCalcMode(c),
      };
    })
    .sort(function (a, b) {
      return a.displayOrder - b.displayOrder;
    });
  var students = _canonicalRosterRowsToStudents(payload.students || []).map(function (student: FvStudent) {
    return migrateStudent(Object.assign({}, student, { isFlagged: !!student.isFlagged }));
  });

  var assessments = (payload.assessments || []).map(function (a: FvAssessmentRow) {
    var categoryId = a.category_id || null;
    var maxPts = a.max_points != null ? Number(a.max_points) : null;
    var sMode = a.score_mode || 'proficiency';
    var tIds = a.tag_ids || a.tagIds || [];
    var assessment: FvAssessment = {
      id: a.id,
      title: a.title || '',
      description: a.description || '',
      date: _dateOnly(a.date_assigned),
      type: a.assessment_kind || (categoryId ? 'summative' : 'formative'),
      categoryId: categoryId,
      category_id: categoryId,
      tagIds: tIds,
      tag_ids: tIds,
      scoreMode: sMode,
      score_mode: sMode,
      maxPoints: sMode === 'complete' ? COMPLETE_MAX_POINTS : maxPts,
      max_points: sMode === 'complete' ? COMPLETE_MAX_POINTS : maxPts,
      weight: a.weight != null ? Number(a.weight) : 1,
      evidenceType: a.evidence_type || '',
      rubricId: a.rubric_id || '',
      moduleId: a.module_id || '',
      copyGroup: a.copy_group || null,
      coreCompetencyIds: _coreCompetencyIdsOf(a.core_competency_ids),
      isDraft: !!a.is_draft,
      studentsSeeFactored: !!a.students_see_factored,
      has_rubric: !!a.has_rubric,
      due_date: _dateOnly(a.due_date),
      assigned_at: _dateOnly(a.date_assigned),
      display_order: Number(a.display_order || 0),
      created_at: a.created_at || undefined, // when the piece was made (calc.js _pieceMadeAt); sent once the bundle has it
    };
    var collabMode = a.collab_mode || a.collabMode;
    var collabConfig = a.collab_config || a.collabConfig || {};
    if (collabMode) assessment.collaboration = _localCollabModeFromCanonical(collabMode);
    if (collabConfig.pairs) assessment.pairs = collabConfig.pairs;
    if (collabConfig.groups) assessment.groups = collabConfig.groups;
    if (collabConfig.excludedStudents) assessment.excludedStudents = collabConfig.excludedStudents;
    if (collabConfig.groupCount) assessment.groupCount = collabConfig.groupCount;
    if (collabConfig.gradedSeparately) assessment.gradedSeparately = collabConfig.gradedSeparately;
    _groupKeysFromConfig(assessment, collabConfig);
    return assessment;
  });

  _persistLoadedField(cid, 'categories', categories);
  _categoriesVersionLoaded(cid, payload.course);
  _persistLoadedField(cid, 'students', students);
  _persistLoadedField(cid, 'assessments', assessments);

  // Modules: hydrate from payload when the server returned them. If the server
  // omits the field (older migration not yet deployed), preserve whatever's
  // already in cache/localStorage so we don't blank a populated module list
  // during a client/server version skew.
  if (Array.isArray(payload.modules)) {
    var modules = payload.modules.map(function (m) {
      return {
        id: m.id,
        name: m.name || '',
        color: m.color || null,
        sortOrder: Number(m.display_order != null ? m.display_order : m.sortOrder || 0),
        created: m.created_at || m.created || null,
      };
    });
    _persistLoadedField(cid, 'modules', modules);
  }

  _cache.v2Gradebook[cid] = payload;
  var cellCache = _gradebookCellsToScoreCache(cid, assessments, payload.cells || {});
  _persistLoadedField(cid, 'scores', cellCache.scores);
  _persistLoadedField(cid, 'statuses', cellCache.statuses);

  // These fields come from follow-up reads in _doInitData(), and term ratings,
  // report config and course config aren't read from the server at all yet.
  // Keep what this device already has and default only what it doesn't:
  // blanking them here erased local report-card work on every load, and left
  // fields empty whenever a follow-up read failed.
  _keepOrDefaultField(cid, 'observations', {});
  _keepOrDefaultField(cid, 'courseConfigs', {});
  _keepOrDefaultField(cid, 'reportConfig', null);
  _keepOrDefaultField(
    cid,
    'learningMaps',
    (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || { subjects: [], sections: [] },
  );
  _keepOrDefaultField(cid, 'termRatings', {});
  _keepOrDefaultField(cid, 'flags', {});
  _keepOrDefaultField(cid, 'goals', {});
  _keepOrDefaultField(cid, 'reflections', {});
  _keepOrDefaultField(cid, 'overrides', {});
  _keepOrDefaultField(cid, 'studentProfileSummaries', {});

  _cache.notes[cid] = _readCopy('notes', cid, {});
  _cache.modules[cid] = _readCopy('modules', cid, _readCopy('units', cid, [])) || [];
  _cache.rubrics[cid] = _readCopy('rubrics', cid, []);
  _noteRubricsSet(cid);
  _cache.customTags[cid] = _readCopy('custom-tags', cid, []);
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

export function retryActiveCourseLoad() {
  var cid = getActiveCourse();
  if (cid) return _handleExternalCourseUpdate(cid, 'gradebook');
  return Promise.resolve();
}
window.retryActiveCourseLoad = retryActiveCourseLoad;

export function courseLoadFailed(cid: string) {
  return !!(cid && _loadError[cid]);
}

export function _loadCourseFromLS(cid: string) {
  if (_noCopyToOpen(cid)) return; // kept in the cache with no usable copy: not drawn (data-class-bundle.js)
  bumpGradeData();
  _cache.students[cid] = _readCopy('students', cid, []).map(migrateStudent);
  // A copy saved before every save made its snake_case fields agree.
  _cache.assessments[cid] = _assessmentFieldsAgree(_readCopy('assessments', cid, [])) as FvAssessment[];
  _cache.scores[cid] = _readCopy('scores', cid, {}, true);
  _cache.overrides[cid] = _readCopy('overrides', cid, {});
  _cache.notes[cid] = _readCopy('notes', cid, {});
  _cache.flags[cid] = _readCopy('flags', cid, {});
  _cache.goals[cid] = _readCopy('goals', cid, {});
  _cache.reflections[cid] = _readCopy('reflections', cid, {});
  _cache.statuses[cid] = _readCopy('statuses', cid, {}, true);
  _cache.observations[cid] = _readCopy('quick-obs', cid, {});
  _cache.termRatings[cid] = _readCopy('term-ratings', cid, {});
  _cache.customTags[cid] = _readCopy('custom-tags', cid, []);
  _cache.courseConfigs[cid] = _readCopy('courseconfig', cid, {});
  _noteSettingsRead(cid);
  _cache.reportConfig[cid] = _readCopy('report-config', cid, null);
  _cache.studentProfileSummaries[cid] = _readCopy('student-profile-summaries', cid, {});
  _cache.withdrawn[cid] = _readCopy('withdrawn', cid, []);
  _cache.rubrics[cid] = _readCopy('rubrics', cid, []);
  _noteRubricsSet(cid);
  _cache.rubricChecks[cid] = _readCopy('rubric-checks', cid, {});
  _cache.rubricPrints[cid] = _readCopy('rubric-prints', cid, {});
  delete _cache.gradeReturns[cid]; // read again when asked for (getGradeReturns)
  delete _cache.gradeReturnsNone[cid];
  delete _serverStudentPage[cid]; // and the server's word on its student page (_serverSaysStudentPage)

  // Learning map: check localStorage first, then fall back to LEARNING_MAP constant
  const lmRaw = _readCopy('learningmap', cid, null);
  if (lmRaw && lmRaw._customized) {
    _cache.learningMaps[cid] = lmRaw;
  } else {
    _cache.learningMaps[cid] = _builtInLearningMap(cid);
  }

  // Modules: try new key, fall back to legacy 'gb-units-' key
  let modData = _readCopy('modules', cid, null);
  if (!modData) {
    modData = _readCopy('units', cid, null);
    if (modData) {
      _saveCopy('modules', cid, JSON.stringify(modData));
      ClassCopies.remove('units', cid);
    }
  }
  _cache.modules[cid] = modData || [];
}

// keep: the text read is this tab's own copy (_keepText). read: how, for a saved copy.
export function _safeParseLS<F>(key: string, fallback: F, keep?: boolean | undefined, read?: () => string | null) {
  try {
    const raw = read ? read() : localStorage.getItem(key);
    if (keep) _keepText(key, raw);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    if (keep) _keepText(key, null);
    console.warn('LS read fallback:', e);
    return fallback;
  }
}

/* kind 'copy' (the open class) or 'background' (preloadClasses): what the server sent, so failing loses nothing and
   leaves the sync dot alone; the phone said it lost changes at sign-in once classes outgrew 5 MB (Nov 25, 2026). */
/**
 *@param [write] how, for a saved copy
 */
export function _safeLSSet(key: string, value: string, kind?: string | undefined, write?: () => void) {
  function save() {
    if (write) write();
    else localStorage.setItem(key, value);
    _storageSaved(key);
    if (key === 'gb-config') tellData('data'); // the teacher's own choices are saved from several places
    _keepText(key, value);
    return true;
  }
  try {
    return save();
  } catch (e) {
    var keyClass = /^gb-/.test(key) && key.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
    var full = (e as Error).name === 'QuotaExceededError';
    if (full && kind === 'background') _preloadFull = true;
    else if (full && /^gb-/.test(key) && _evictOldestSavedCopy(keyClass ? keyClass[1] : null)) {
      try {
        return save();
      } catch (retryError) {
        e = retryError;
      }
    }
    console.warn('localStorage write failed (' + key + '):', e);
    if (key.indexOf('gb-scores-') === 0) _scoresApart[key] = true;
    _copyKeyUnsaved(key);
    // Every other quota failure counts until that key saves again (getSaveProblem, the sync dot).
    if (full && !kind && !_storageFullKeys.has(key) && ClassCopies.turnsDotRed(key)) {
      _storageFullKeys.add(key);
      _saveProblemChanged();
    }
    return false;
  }
}

/**
 * A saved copy (shared/class-copies.js), read as above.
 *
 */
export function _readCopy<F>(part: string, cid: string | null, fallback: F, keep?: boolean) {
  return _safeParseLS(ClassCopies.key(part, cid), fallback, keep, () => ClassCopies.get(part, cid));
}
/** And saved as above. `onlyStudent` when nothing but that student's own marks changed (bumpGradeData). */
export function _saveCopy(part: string, cid: string | null, text: string, kind?: string, onlyStudent?: string) {
  if (_GRADE_PARTS.has(part)) bumpGradeData(onlyStudent);
  tellData('data');
  return _safeLSSet(ClassCopies.key(part, cid), text, kind, () => ClassCopies.set(part, cid, text));
}

export function _storageSaved(key: string) {
  _copyKeySaved(key);
  if (_storageFullKeys.delete(key)) _saveProblemChanged();
}

export function _loadCoursesFromLS(isSignedIn?: boolean) {
  try {
    const stored = JSON.parse(ClassCopies.get('courses') as string);
    if (stored && Object.keys(stored).length > 0) return stored;
  } catch (e) {
    console.warn('Courses parse error:', e);
  }
  // Demo Mode's class is in shared/seed-data.js, which the apps always hold:
  // for a signed-in teacher nothing stored means no classes.
  return !isSignedIn && typeof DEFAULT_COURSES !== 'undefined' ? structuredClone(DEFAULT_COURSES) : {};
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Helper: write to cache + sync */
export function _saveCourseField(field: string, cid: string, value: unknown, onlyStudent?: string) {
  (_cache as CacheByField)[field][cid] = value;
  if (_GRADE_FIELDS.has(field)) bumpGradeData(onlyStudent);
  if (field === 'rubrics') _noteRubricsSet(cid);
  delete _returnedSets[cid]; // Draft and Returned: the returned set is built again
  _markLocalWrite(field, cid, onlyStudent);
  // Persist to localStorage (primary store in v2; remote writes happen through
  // the dispatcher functions at each save site, not via this field-save path).
  var dataKey = _DATA_KEYS[field];
  var lsOk = true;
  if (dataKey) lsOk = _saveCopy(dataKey, cid, JSON.stringify(value), undefined, onlyStudent);
  _broadcastChange(cid, field);
  return lsOk;
}

export function _loadPersistedCourseFieldSnapshot(field: string, cid: string, fallbackValue: unknown) {
  var dataKey = _DATA_KEYS[field];
  if (dataKey) {
    try {
      var raw = ClassCopies.get(dataKey, cid);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* fall through to clone fallback */
    }
  }
  try {
    return structuredClone(fallbackValue);
  } catch (e) {
    if (Array.isArray(fallbackValue)) {
      return fallbackValue.map(function (item) {
        return item && typeof item === 'object' ? Object.assign({}, item) : item;
      });
    }
    return Object.assign({}, fallbackValue || {});
  }
}

/* Convert v2 list_teacher_courses() response → COURSES blob shape.
   v2 row:       { id, name, grade_level, description, color, is_archived,
                   display_order, grading_system, calc_method, decay_weight,
                   timezone, late_work_policy, created_at, updated_at }
   App shape:    { [id]: { id, name, gradeLevel, description, color, archived,
                           displayOrder, gradingSystem, calcMethod, decayWeight,
                           timezone, lateWorkPolicy } }
   Policy fields (gradingSystem/calcMethod/decayWeight/lateWorkPolicy/timezone)
   are populated here; legacy get_course_policy() is retired in v2.
   curriculumTags (the BC Curriculum Link, e.g. ['HIST12']) is the server's
   curriculum_tags (migrations/20261102_course_curriculum_tags.sql). Null
   there means the link was never saved on the server, so a link this device
   kept from before (`prev`) stays, and _sendUpCurriculumTags saves it. */
export function _canonicalCoursesToBlob(
  rows: Partial<NonNullable<RpcResult<'list_teacher_courses'>['data']>[number]>[],
  prev: Record<string, FvCourse> | null | undefined,
) {
  var out: Record<string, FvCourse> = {};
  var unsent = _unsentCourseChangesByClass();
  (rows || []).forEach(function (r) {
    if (!r || !r.id) return;
    var mine = (
      prev && prev[r.id] && Array.isArray(prev[r.id]!.curriculumTags) ? prev[r.id]!.curriculumTags : []
    ) as string[];
    // A change made on this device and not yet sent (a name or grading
    // style changed offline) stays: the server's row is from before it.
    r = Object.assign({}, r, unsent[r.id]);
    out[r.id as string] = {
      id: r.id as string,
      name: r.name || 'Untitled Class',
      description: r.description || '',
      gradeLevel: r.grade_level || '',
      color: r.color || '',
      archived: !!r.is_archived,
      displayOrder: r.display_order != null ? r.display_order : 0,
      gradingSystem: (r.grading_system || null) as string, // null when the server has none yet
      calcMethod: r.calc_method || null,
      decayWeight: r.decay_weight,
      timezone: r.timezone || null,
      lateWorkPolicy: r.late_work_policy || null,
      block: r.block || '',
      curriculumTags: Array.isArray(r.curriculum_tags) ? r.curriculum_tags.slice() : mine.slice(),
    };
  });
  return out;
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

export function _coursesBeforeBoot() {
  if (_cache.courses && Object.keys(_cache.courses).length) return _cache.courses;
  try {
    return JSON.parse(ClassCopies.get('courses') || '{}') || {};
  } catch (e) {
    return {};
  }
}

// Score and status saves: one score cell, one status, sent to the server (part) is in shared/data-write-scores.js.

// Report notes: rubric criterion notes, competency comments, overall comment, note for the report is in shared/data-report-notes.js.

/* The small shared helpers (cssColor, displayName, formatDate, uid, _rpcRows, _isUuid and the rest)
   are in shared/data-utilities.js, which loads just before this file. */

/* ══════════════════════════════════════════════════════════════════
   Courses — cache-through
   ══════════════════════════════════════════════════════════════════ */
export function loadCourses() {
  // If cache is populated (initAllCourses was called), use it
  if (_cache.courses) return _cache.courses;
  // Otherwise fall back to localStorage (pre-init or file:// mode)
  return _loadCoursesFromLS();
}
export function saveCourses(obj: Record<string, FvCourse>) {
  bumpGradeData();
  _cache.courses = obj;
  COURSES = obj;
  _saveCopy('courses', null, JSON.stringify(obj)); // each save site sends its own change (updateCourse, createCourse)
  // The grade level sets the course %'s rounding, and the method and grading style are read from the class too.
}

export let COURSES: Record<string, FvCourse> = loadCourses();

/* Classes and reporting terms (createCourse, updateCourse, deleteCourseData, getReportingTerms, setActiveCourse, switchActiveCourse, getPickerCourses) are in
   shared/data-courses-terms.js, which loads just after this file. What runs while this file loads stays here: COURSES, loadCourses, saveCourses, getActiveCourse, isCourseArchived. */

/* The BC curriculum index (CURRICULUM_INDEX, buildLearningMapFromTags) is in shared/data-curriculum-index.js. */

/* The learning map (getLearningMap, saveLearningMap, _persistLearningMapToCanonical, competency groups, sections and tags)
   is in shared/data-learning-map.js, which loads just after this file. */

/* Modules (getModules, saveModules, getModuleById) are in shared/data-student-records.js, which loads just after this file. */

// Score and status saves: one score cell, one status, sent to the server (part) is in shared/data-write-scores.js.

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

/* Student cards (listStudentCards, makeStudentCards, Cards Work Until) are in shared/data-student-cards.js, which loads just after this file. */

/* Rubrics (getRubrics, saveRubrics, _persistRubricsToCanonical, getRubricChecks, moveRubricScores, setRubricPrints, competency descriptors, deleteRubric)
   are in shared/data-rubrics.js, which loads just after this file. _noteRubricsSet stays here, beside the scores it serves. */

/* ══════════════════════════════════════════════════════════════════
   Core data accessors — cache-through
   ══════════════════════════════════════════════════════════════════ */
export function getConfig() {
  if (_cache.config !== null) return _cache.config;
  try {
    return JSON.parse(localStorage.getItem('gb-config') as string) || {};
  } catch (e) {
    console.warn('Config parse fallback:', e);
    return {};
  }
}

/* Class settings (saveConfig, getCourseConfig, saveCourseConfig, _sendableCoursePatch, _discardWrite) are in shared/data-config-settings.js, which loads
   just after this file. getConfig stays here: saveCourses(COURSES) runs while this file loads and can reach it (getActiveCourse). */

/* Student Migration, and where scores are kept and saved (getScores, saveScores), are in shared/data-shape-upgrades.js, which loads just before this file. */

/* The class list (getStudents, saveStudents, _persistStudentsToCanonical, window.reorderRoster, window.importRosterCsv)
   is in shared/data-roster.js, which loads just after this file. */
/* Assessments (getAssessments, saveAssessments, _persistAssessmentsToCanonical, window.duplicateAssessment, window.saveCollab, _cleanOrphanedScores)
   are in shared/data-assessments.js, which loads just after this file. */
/* Notes (getNotes, saveNotes) are in shared/data-student-records.js, which loads just after this file. */

/*
  Score storage: gb-scores-{courseId}
  { studentId: [ { id, assessmentId, tagId, score(1-4), date, type, note, created } ] }
  Each score entry = one score for one student, one assessment, one tag.
  An assessment with 4 tags produces 4 score entries per student.
*/
/* Rubric criterion scores were once kept under the criterion's competencies,
   one slot shared by every criterion on that competency; each now sits
   under its own criterion id (docs/DECISIONS.md, "Rubric criteria score on
   their own"). Scores from an older save are moved once: each criterion
   takes the entry under its first competency, and rubric work's
   competency-keyed entries are dropped. It runs again when the class's
   rubrics change, so a rubric loaded later still moves its scores, and
   when a piece of work gains, changes or loses its rubric, so marks given
   by competency move as soon as the work is given a rubric, as a reload
   moves them. */
export var _rubricKeyedScores = new WeakMap();
// Counts up each time a class's rubrics are set (cache, save, load, re-key),
// so a scores object moved under one set of rubrics is looked at again under
// the next, and never otherwise.
export var _rubricsRev: Record<string, number> = {};
export function _noteRubricsSet(cid: string) {
  _rubricsRev[cid] = (_rubricsRev[cid] || 0) + 1;
}

// Student Migration (part) is in shared/data-shape-upgrades.js.

/* ── Draft and Returned (S0-F2) ──────────────────────────────────────────
   Every grade is Draft or Returned (docs/plans/student-page-build-plan.md
   1.2). The rule is shared/grade-state.js; this block keeps its rows beside
   the scores and runs it on every score write, so any screen's save follows
   it, in Demo Mode and offline too.

   The rows: { assessmentId: { studentId: row } } in the cache
   (gradeReturns) and in localStorage under gb-grade-returns-<cid>. A row is
   the server's grade_return row with nulls left out: { is_draft,
   returned_at, returned_copy, previous_copy, updated_at, seen_at }, the
   shape the server's list of a class's rows will come in.

   Rows are kept only while the class's student page is on (the build
   switch, courseConfig.student_page_enabled). With it off nothing is kept:
   a grade is Returned as soon as it is saved, as it always was.

   Every score writer calls _gradeBefore before it saves and _gradeAfter
   once the save is done: the one-cell writers that save the scores
   themselves (_upsertScoreOne, _saveRubricCriterionNote,
   _saveTagCommentOne, _saveScoreCommentOne), saveScores (fills, clears,
   undo, group copies), and the two tick writers. _gradeBefore reads the
   grades as they were from the saved copy; _gradeAfter compares cell by
   cell and runs the rule on each cell that changed. A one-cell writer
   whose saved copy is this tab's own compares its own cell only, from the
   entries it held before the write (_savedScoresAreMine). Neither can stop or
   reorder a save: both read the switch from the class's settings before
   anything else, touch GradeState only when it is on, and catch and report
   a failure (_gradeStateFailed). Loads, re-keys, withdrawing a student and
   moveRubricScores do not grade, and do not run the rule.

   THE SERVER (S0-W1). The database keeps the same rows by triggers
   (migrations/2026110902_grade_return.sql). For a signed-in teacher:
   1. The two settings are the server's. They come on the course row with
      the class (_applyBundleCourseConfig), and the switch counts only once
      the server has said it is on (_serverSaysStudentPage): a value this
      device merely holds (a restored backup, a copied class, an old saved
      copy's settings object) shows nothing and sends nothing.
   2. They are sent ONLY by the actions that change them, through
      saveReturnSettings: the Return Grades choice, the build switch, and a
      class made on this device going up with the choice it was made with
      (Duplicate Class). saveCourseConfig never sends either, and cannot
      change either for a class the server has: any other settings save
      from a device holding an old copy would otherwise put the old choice
      back, and the server returns every waiting draft when a class stops
      holding. An update_course that carries either beside another setting
      has them taken out as it is sent (_onlyOwnReturnSettings).
   3. A change that STARTS a class holding grades (the switch turned on,
      When I Return Them chosen) is made on the server first, with the
      teacher waiting, and on this device only when the server has
      answered: a grade can then never be saved as a draft here and
      returned there. A change that stops it is made here at once and
      queued: both sides return what waits (the server by a trigger in that
      update_course, this device in _returnSettingsSaved) and no return is
      sent.
   4. The rows are the server's too: list_course_grade_returns, read when
      the class loads, after a change from another device (both in
      _doInitData) and once this device's own grade writes, Return or
      setting change have landed (_refreshGradeReturnsSoon). The read is
      made only for a class whose student page is on.
   5. Between a save here and that read, the row is the one the rule in
      shared/grade-state.js gives (_gradeRule): the same rule the triggers
      keep, held to them by one file of cases. Rows read from the server
      are never put over a newer change made here (_fetchGradeReturns).
   6. Return is queued for the server (_sendReturns), a call for each
      student, under the cell's outbox key so it follows that cell's score
      writes; the outbox also holds it behind any queued write to the whole
      student or the whole piece of work (shared/offline-queue.js).
   7. A write of any of these that the server refuses leaves this device
      and the server apart: the class's settings and rows are read again,
      and that read is retried until it works (_convergeOnServer). The same
      after an ask of the server that fails or is not answered (a change
      that starts holding, the count of drafts): the server may have made
      the change and only the answer been lost.
   A signed-in class that holds grades has rows that are NOT LOADED until
   _loadGradeReturns has run for it this session, which is not the same as
   none: getReturnedScores throws, so no draft is ever counted as returned.
   The class move (_migrateCourseDataLocalToCanonical) replays saveScores
   and must not run the rule while it does (_movingClass). */
export var _returnedSets: Record<
  string,
  {
    working: Record<string, FvScoreEntry[]>;
    slot: B20GradeRows | undefined;
    set: Record<string, import('./calc.ts').Score[]>;
  }
> = {}; // cid → { working, slot, set }: the returned set for one working copy and one set of rows
export var _gradeReturnsLoadedFor = {}; // cid → true once _loadGradeReturns has run for the class
// cid → true once the class's rows have been read from the server in this session (or since its
// student page was turned on): a load that is not the first is redrawn by its own caller.
export var _gradeReturnsReadThisSession = {};
export var _gradeReturnsStale = {}; // cid → true when the rows must be read again whatever the class's version says
export var _movingClass = false; // a class is being moved to its server id: its scores are replayed, not graded
export var _serverStudentPage: Record<string, boolean | undefined> = {}; // cid → what the server last said of the class's switch (see _serverSaysStudentPage)
export var START_HOLDING_WAIT_MS = 3000; // how long a change that needs the server waits for unsent writes to go first
export var RETURN_SETTINGS_ASK_MS = 15000; // how long an ask of the server (a change that starts holding, the count) waits for its answer

// Draft and Returned (S0-F2) (part) is in shared/data-draft-returned.js.
if (typeof window !== 'undefined' && 'addEventListener' in window) ClassCopies.onOtherTab(_gradeReturnsElsewhere);

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.
/* This device changed a grade, returned one or changed how the class
   returns them. Once those writes have landed and the teacher has paused
   (_waitForQuietCourse), the rows are read again, so what this device
   worked out by the rule gives way to what the server holds: its times, a
   grade marked Updated because the student had opened it, and anything
   another writer did. One read for a burst of grading, however long. A
   read that fails is a class load that failed: the rows are marked to be
   read again, the sync dot says the class could not be loaded, and the
   load is retried until it works (_courseLoadFailed). */
export var _gradeReturnsRefresh: Record<string, { again?: boolean; running?: boolean }> = {}; // cid → { again, running }

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.
/* Each Return this device has made and not yet heard back about: the row as
   it was (a draft) and as the Return left it. In memory only: after a
   reload the class's rows are read from the server, which is the truth. */
export var _returnedHere = {}; // 'cid:aid:sid' → { was, now }

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.

/* The class's scores as students have been given them, in the shape of
   getScores: the working entries where nothing is a draft, the returned
   grade where a draft sits on a returned grade, nothing where a grade was
   never returned (GradeState.returnedScores). That is all it decides:
   calc.js reads both sets by one set of rules (what a piece measures now,
   Missing and Excused, same-date order), and statuses are not here.
   A class that does not hold grades (the student page off, or As Soon As I
   Save) has no draft by rule: this is getScores' own object. So it is in a
   class that holds grades with no draft waiting. A class that holds grades
   whose rows are not loaded throws: "not loaded" must never read as "every
   grade returned" (calc.js then works out no grade).
   Always a plain object with a list for every student in it, an empty one
   when nothing of theirs is returned: calc.js takes nothing else, and
   fails closed for the whole class on anything else.
   Built once for each working copy and each set of rows; any save of the
   class's data has it built again. Checklist ticks are not in it
   (getScores holds none); the returned ticks are kept in each row's
   returned_copy for a reader to come (S2).
   It is set on window, not declared: calc.js looks for it by name and fails
   closed when it is gone, which its tests prove by taking it away or putting
   their own in its place; a declared function could be neither. This file
   too calls it through window, so their stub reaches it (rules.mjs, TEST_SEAMS). */
/* The code on the error getReturnedScores throws when a class that holds
   grades has not loaded its Draft and Returned rows: the one refusal a page
   waits out (ReportScores.ready). Any other error is a fault. */
export var RETURNED_NOT_LOADED = 'RETURNED_NOT_LOADED';
export const getReturnedScores: (cid: string) => Record<string, import('./calc.ts').Score[]> | null =
  function readReturnedScores(cid): Record<string, import('./calc.ts').Score[]> | null {
    // Preview as Student only (withStudentsToday): work dated after the class's today is left out.
    var seen = _studentsTodayScope;
    if (seen && seen.cid === cid) {
      _studentsTodayScope = null;
      var all: Record<string, import('./calc.ts').Score[]> | null;
      try {
        all = readReturnedScores(cid);
      } finally {
        _studentsTodayScope = seen;
      }
      var shown: Record<string, import('./calc.ts').Score[]> = {};
      Object.keys(all!).forEach(function (sid) {
        shown[sid] = (all![sid] || []).filter(function (e) {
          return !(e && (seen as NonNullable<typeof seen>).later[e.assessmentId]);
        });
      });
      return shown;
    }
    // Revisions (S11): inside getRevisionFirstCell only, one student's piece
    // is read as its first version's grade. Never kept; every other call is
    // as below.
    var first = _firstVersionScope;
    if (first && first.cid === cid) {
      _firstVersionScope = null;
      var base;
      try {
        base = readReturnedScores(cid);
      } finally {
        _firstVersionScope = first;
      }
      var scoped: Record<string, import('./calc.ts').Score[]> = Object.assign({}, base!);
      scoped[first.sid] = (base![first.sid] || [])
        .filter(function (e) {
          return !(e && e.assessmentId === (first as NonNullable<typeof first>).aid);
        })
        .concat(first.entries as import('./calc.ts').Score[]);
      return scoped;
    }
    var working = getScores(cid) || {};
    var kept = _returnedSets[cid];
    if (kept && kept.working === working && kept.slot === _cache.gradeReturns[cid]) return kept.set;
    var set = working;
    var klass = getReturnSettings(cid);
    if (klass.student_page && GradeState.holds(klass)) {
      if (!_gradeReturnsLoaded(cid)) {
        // Marked (code RETURNED_NOT_LOADED) so a page can tell this refusal from a fault: ReportScores.ready.
        var notLoaded = new Error(
          'This class holds grades until they are returned, and which of its grades are returned has not loaded. ' +
            'No returned grade was worked out, so no draft is shown.',
        ) as Error & { code?: string };
        notLoaded.code = RETURNED_NOT_LOADED;
        throw notLoaded;
      }
      // A DIBELS benchmark has no returned grade: any row for one is passed
      // over, so its entries are the working copy's.
      var rows: B20GradeRows = {};
      var every = getGradeReturns(cid);
      Object.keys(every).forEach(function (aid) {
        if (!isDibelsScored(_assessmentById(cid, aid))) rows[aid] = every[aid];
      });
      var anyDraft = Object.keys(rows).some(function (aid) {
        return Object.keys(rows[aid] || {}).some(function (sid) {
          return GradeState.waits(rows[aid][sid]);
        });
      });
      if (anyDraft) {
        set = GradeState.returnedScores(working, rows, function (sid: string, aid: string, copy, own) {
          return _gradeCopyEntries(cid, sid, aid, copy, own, working);
        });
      }
    }
    // A working copy that is not a plain object of lists (a damaged saved
    // copy) is given as one: a student with no list has no grades.
    var plain = _plainObject(set) && Object.getPrototypeOf(set) === Object.prototype;
    var lists =
      plain &&
      Object.keys(set).every(function (sid) {
        return Array.isArray(set[sid]);
      });
    if (!lists) {
      var tidy: Record<string, import('./calc.ts').Score[]> = {};
      Object.keys(_plainObject(set) ? set : {}).forEach(function (sid) {
        tidy[sid] = Array.isArray(set[sid]) ? set[sid] : [];
      });
      set = tidy;
    }
    _returnedSets[cid] = { working: working, slot: _cache.gradeReturns[cid], set: set };
    return set;
  };

/* The Advanced Rubric ticks one student has been given on one piece: the
   returned set's ticks, which getReturnedScores leaves out (getScores holds
   none). The rule is GradeState.returnedCheckIds. A class that holds
   grades whose rows have not loaded throws, as getReturnedScores does; a
   DIBELS benchmark has no ticks to hold, so it gives the working ones; in
   any other class this is getRubricCheckIds. Set on window for the same
   reason as getReturnedScores. (S2-F1) */
export const getReturnedRubricCheckIds = function readReturnedRubricCheckIds(cid: string, sid: string, aid: string) {
  window.getReturnedScores(cid);
  var working = getRubricCheckIds(cid, sid, aid);
  if (isDibelsScored(_assessmentById(cid, aid))) return working;
  var klass = getReturnSettings(cid);
  var holds = klass.student_page && GradeState.holds(klass);
  return GradeState.returnedCheckIds(holds ? getGradeReturn(cid, sid, aid) : null, working, holds);
};

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

export var _groupWriteDepth = 0;

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

/* ── Active Course ──────────────────────────────────────────── */
export function getActiveCourse() {
  const cfg = getConfig();
  if (cfg.activeCourse && COURSES[cfg.activeCourse] && !isCourseArchived(cfg.activeCourse)) return cfg.activeCourse;
  const ids = Object.keys(COURSES);
  const firstActive = ids.find(function (cid) {
    return !isCourseArchived(cid);
  });
  return firstActive || (ids.length > 0 ? ids[0] : null);
}

export function isCourseArchived(cid: string) {
  return !!(cid && COURSES && COURSES[cid] && COURSES[cid].archived);
}

/* Flags, goals, goal dates, Core Competency self-assessments and reflections are in shared/data-student-records.js. */

/* Quick observations and sentence starters (getQuickObs, addQuickOb, getObservationTemplates, window.createObservationRich) are in shared/data-observations.js, which loads just after this file. */

/* ── v2 learning-map + structural helpers (Phase 4.5) ───────────────────
   Namespaced under window.v2 to avoid colliding with the existing
   blob-based local client functions (saveLearningMap, deleteRubric, etc.).
   New UI code calls v2.<name>() directly; the legacy blob saves stay (write-path
   plan, Phase 5): each save diffs against the server baseline and sends only
   the rows that changed. */
export const v2: V2Api = window.v2 || {};
window.v2 = v2; // bridged here, not below: the lines that follow add to it through window.v2 as this file loads

export function _isSessionExpiredRpcError(err: RpcError) {
  var status = Number(err && (err.status || err.statusCode || err.code || 0));
  if (status === 401) return true;
  var msg = '';
  if (err && err.message) msg += err.message + ' ';
  if (err && err.details) msg += err.details + ' ';
  if (err && err.hint) msg += err.hint + ' ';
  return /jwt.*expired|session.*expired|refresh.*token|not authenticated|unauthorized|invalid jwt|auth session missing|401/i.test(
    msg,
  );
}

export function _handledSessionExpiredError(
  sourceError: { message?: string; code?: string; handledSessionExpired?: boolean } | null | undefined,
) {
  return {
    message: 'session_expired',
    status: 401,
    handledSessionExpired: true,
    sourceError: sourceError || null,
  };
}

export function _buildLongFormRetryKey(name: string, options: RpcCallOptions) {
  options = options || {};
  return options.retryKey || [name, options.retryId || ''].filter(Boolean).join(':');
}

/* A write from the outbox stays queued while the session is expired (the
   outbox pauses), so signing in again resumes the outbox rather than sending
   the write a second time beside it. */
export function _queueLongFormSessionRetry<N extends RpcName>(
  name: N,
  params: RpcCallArgs<N>,
  options: RpcCallOptions,
  sourceError: RpcError | null | undefined,
) {
  var ctx = getLongFormAuthContext();
  if (!ctx || !window.UI || typeof window.UI.queueSessionExpiredRetry !== 'function') {
    return Promise.resolve({ data: null, error: sourceError || null });
  }
  window.UI.queueSessionExpiredRetry({
    key: _buildLongFormRetryKey(name, options),
    getDraftText: ctx.getDraftText as (() => string) | undefined,
    retry: function () {
      var q = window.v2Queue;
      if (options && options.viaOutbox && q && typeof q.resume === 'function') {
        return q.resume().then(function () {
          return { data: null, error: null };
        });
      }
      return _callRpcWithAuthGuard(name, params, Object.assign({}, options, { suppressSessionExpiredModal: true }));
    },
  });
  return Promise.resolve({ data: null, error: _handledSessionExpiredError(sourceError) });
}

/* What a caller may ask of _callRpcWithAuthGuard / _writeRpc. A caller may add its own fields, read by its own guard. */
export interface RpcCallOptions {
  suppressSessionExpiredModal?: boolean;
  viaOutbox?: boolean;
  versionAsked?: boolean;
  entryId?: string;
  key?: string;
  retryKey?: string;
  retryId?: string;
  guard?: import('../types/strict/L5-29').CategoryGuard;
  onSuccess?: (res: unknown) => void;
  [field: string]: unknown;
}

// What _sendableCoursePatch settles with: the write to send, or the answer to hand back instead.
interface SettledCoursePatch {
  params?: unknown;
  answer?: unknown;
}

export async function _callRpcWithAuthGuard<N extends RpcName>(
  name: N,
  params: RpcCallArgs<N>,
  options?: RpcCallOptions,
): Promise<RpcResult<N>> {
  options = options || {};
  var sb = getSupabase();
  if (!sb || _isDemoSession()) return { data: null, error: null };
  // Start-up's sign-in re-check has not answered (_holdForSignIn): a read
  // is asked beside it and its answer waits; anything else waits to be sent.
  var hold = _signInWait;
  if (hold && !_isReadRpc(name)) await hold;

  // Draft and Returned: no update_course carries the student page's switch
  // or Return Grades beside another setting, whoever queued it.
  params = _onlyOwnReturnSettings(name, params as import('../types/strict/L2-19').UpdateCourseParams) as typeof params;
  // Class settings: a write from this build goes as it is; one a build from
  // before it queued (a device's whole copy) is checked against the server
  // first, and may be cut down or not sent at all.
  // Only the check of an old write waits (it reads the class): a write from
  // this build goes out in the same turn it always did.
  if (name === 'update_course') {
    var checked: SettledCoursePatch | Promise<SettledCoursePatch> = _sendableCoursePatch(params, options) as
      SettledCoursePatch | Promise<SettledCoursePatch>;
    if (checked && typeof (checked as Promise<SettledCoursePatch>).then === 'function') checked = await checked;
    // Settled by the line above.
    if ((checked as SettledCoursePatch).answer) return (checked as SettledCoursePatch).answer as RpcResult<N>;
    params = (checked as SettledCoursePatch).params as RpcCallArgs<N>;
  }

  // A list of categories that waited in the outbox is sent only over the
  // list it was made for, or not at all.
  if (name === 'save_categories') {
    var guarded:
      | import('../types/strict/L5-29').CategoryGuardAnswer
      | Promise<import('../types/strict/L5-29').CategoryGuardAnswer | null>
      | null = _guardCategorySave(params as import('../types/strict/L5-29').CategorySaveParams, options);
    if (guarded) {
      guarded = await guarded;
      if (guarded && guarded.answer) return guarded.answer as RpcResult<N>;
    }
  }

  // Before either retry below can fire, so every attempt at this write carries
  // the same key and the server returns the first result instead of inserting
  // a second row.
  _stampIdempotencyKey(name, params);

  if (!options.suppressSessionExpiredModal && consumeLongFormSessionExpired()) {
    return _queueLongFormSessionRetry(name, params, options, { message: 'idle_timeout', status: 401 });
  }

  async function execRpc() {
    try {
      return await (sb as FvSupabase).rpc(name, params);
    } catch (err) {
      return { data: null, error: err as RpcError };
    }
  }

  var res = await execRpc();
  if (hold) await hold;
  if (res && res.error && _isSessionExpiredRpcError(res.error)) {
    var refreshed = false;
    if (typeof refreshSupabaseSession === 'function') {
      try {
        var refreshedSession = await refreshSupabaseSession();
        refreshed = !!(refreshedSession && refreshedSession.session);
      } catch (e) {
        refreshed = false;
      }
    }
    if (refreshed) {
      res = await execRpc();
    }
    if (res && res.error && _isSessionExpiredRpcError(res.error)) {
      if (!options.suppressSessionExpiredModal && isLongFormAuthContextActive()) {
        return _queueLongFormSessionRetry(name, params, options, res.error);
      }
      if (typeof showSessionExpiredToast === 'function') showSessionExpiredToast();
    }
  }
  if (res && !res.error && typeof options.onSuccess === 'function') {
    options.onSuccess(res);
  }
  return res;
}

/* A write RPC the server doesn't have means a migration never reached
   production, and every call to it is silently lost. Report it once per name
   so it shows up in Sentry instead of hiding. */
export var _reportedMissingRpcs: Record<string, boolean> = {};
export function _reportMissingRpc(
  name: string,
  error: { message?: string; code?: string; handledSessionExpired?: boolean } | null | undefined,
) {
  if (_reportedMissingRpcs[name]) return;
  _reportedMissingRpcs[name] = true;
  console.error('Server is missing RPC ' + name + ' — this write was not saved:', error);
  if (window.Sentry && typeof window.Sentry.captureMessage === 'function') {
    window.Sentry.captureMessage('Missing RPC: ' + name, 'error');
  }
}

export function _isReadRpc(name: string) {
  return /^(get|list)_/i.test(name || '');
}

/* Can writes be queued? True when signed in to Supabase, including while
   cloud sync is paused (degraded): those writes wait in the outbox and go out
   on recovery. False in demo mode and local-only dev. */
export function _writesEnabled() {
  return (_useSupabase || _supabaseDegraded) && localStorage.getItem('gb-demo-mode') !== '1';
}

/* Demo Mode stays on this computer: no RPC reaches Supabase and nothing
   waits in the outbox. The anon client still exists there, so a
   getSupabase() check alone lets calls through (and they fail as anon). */
export function _isDemoSession() {
  return typeof isDemoMode === 'function' && isDemoMode();
}

export var _outboxConfigured = false;
export var _outboxUnsubscribe: (() => void) | null = null;
export function _outbox() {
  var q = window.v2Queue;
  if (!q || typeof q.push !== 'function') return null;
  if (!_outboxConfigured) {
    _outboxConfigured = true;
    q.configure({
      send: function (name: string, params: QueuePayload, options: QueueSendOptions) {
        if (!getSupabase()) return { data: null, error: { message: 'no_supabase' } };
        return _callRpcWithAuthGuard(
          name as RpcName,
          params as RpcCallArgs<RpcName>,
          Object.assign({}, options, { viaOutbox: true }) as RpcCallOptions,
        );
      },
      isPaused: function () {
        return _supabaseDegraded || !!_signInWait;
      },
      onSend: _noteOutboxSend,
    });
    // Creates are re-keyed from the outbox's own events, so a create that
    // lands after a reload (no .then waiting for it) still re-keys.
    if (typeof _outboxUnsubscribe === 'function') _outboxUnsubscribe();
    _outboxUnsubscribe = typeof q.subscribe === 'function' ? q.subscribe(_onOutboxEvent) : null;
    // Not before the outbox has loaded (IndexedDB answers late): an entry not yet read would look gone.
    if (typeof q.has === 'function')
      q.whenLoaded ? q.whenLoaded(() => _prunePendingCreates(q)) : _prunePendingCreates(q);
  }
  return q;
}

/* Every write RPC goes through here and on to the outbox
   (shared/offline-queue.js), which keeps writes to one record in order and
   retries network failures until the server accepts them. Resolves with the
   final { data, error }. Without the outbox (unit tests that don't load it)
   the write is sent directly.

   options.entryId names the outbox entry (a pending create's record uses
   it; for idempotent endpoints it is the idempotency key too). A payload
   naming a local id whose create is still queued is held behind that
   create and re-keyed when it lands; without the outbox such a write has
   nothing to wait in, so it is dropped with a warning.

   Every entry remembers the baseline row its write was diffed against, so
   a rejection can put it back (_baselineUndo). A write the outbox refuses
   (full) resolves { error: { refused } } and counts in _writeRefusals. */
export function _writeRpc<N extends string>(
  name: N,
  params: any, // any: a write's arguments; ~14 typed wrappers pass their own shapes (typing it per RPC name is the next step)
  options?: any, // any: as params
): Promise<QueueReply<N>> & { refused?: string } {
  if (_isDemoSession()) return Promise.resolve({ data: null, error: null });
  params = params || {};
  options = options || {};
  if (
    options.entryId &&
    typeof FV_IDEMPOTENT_RPCS !== 'undefined' &&
    (FV_IDEMPOTENT_RPCS as Record<string, unknown>)[name]
  ) {
    params.p_idempotency_key = options.entryId;
  }
  _stampIdempotencyKey(name, params);
  _applyKnownRekeys(name, params);
  var blockedOn = _blockedLocalIds(name, params);
  var outbox = _outbox();
  if (outbox) {
    var entryId = options.entryId || params.p_idempotency_key || _idempotencyKey() || uid();
    var undo = _snapshotBaselineRow(name, params);
    var pushed = outbox.push(name, params, {
      id: entryId,
      key: options.key,
      blockedOn: blockedOn,
      sendOptions: options,
      guard: options.guard,
    });
    if (pushed && pushed.refused) {
      _onWriteRefused(name, params, undo, pushed.refused, options.entryId);
      return pushed;
    }
    if (_outboxRefused) {
      _outboxRefused = false;
      _saveProblemChanged();
    }
    // A cell write that replaced a queued one already holds the older row.
    if (undo && !_baselineUndo[entryId]) _baselineUndo[entryId] = undo;
    if (options.entryId) _markPendingQueued(options.entryId);
    return pushed;
  }
  if (blockedOn.length) {
    console.warn(name + ' not sent: waits on a record with no server id yet (' + blockedOn.join(', ') + ')');
    return Promise.resolve({ data: null, error: { message: 'blocked on local id', blocked: true } });
  }
  var sb = getSupabase();
  if (!sb) return Promise.resolve({ data: null, error: null });
  if (options.entryId) _markPendingQueued(options.entryId);
  if (options.entryId && name === 'upsert_rubric') _sentDirect[options.entryId] = params;
  return _callRpcWithAuthGuard(name as RpcName, params, options) as Promise<QueueReply<N>>;
}

export function _rpcOrNoop(
  name: string,
  params: any, // any: as _writeRpc
  options?: any, // any: as _writeRpc
) {
  var sb = getSupabase();
  if (!sb || _isDemoSession()) return Promise.resolve({ data: null, error: null });
  var call = _isReadRpc(name)
    ? _callRpcWithAuthGuard(name as RpcName, params, options)
    : _writeRpc(name, params, options);
  return _trackWriteSync(
    name,
    call.then(function (res: RpcResult<RpcName>) {
      if (res.error && !res.error.handledSessionExpired) {
        if (_isMissingRpcError(res.error)) _reportMissingRpc(name, res.error);
        else console.warn(name + ' failed:', res.error);
      }
      return res;
    }),
  );
}

/* The v2 server-call wrappers (window.v2.upsertSubject through window.v2.getAssessmentDetail) are in
   shared/data-rpc-wrappers.js, which loads just after this file. */

/* Withdrawn students (withdrawStudent, reenrolStudent, getWithdrawnStudents, deleteWithdrawnStudent, _takeStudentRecords, forgetStudentServerState)
   are in shared/data-withdrawn.js, which loads just after this file. */

/* ── v2 write RPCs from Phase 5.5 ─────────────────────────────────────── */

/**
 *@param [opts] when the change was made
 */
window.v2.saveTermRating = function (
  enrollmentId,
  term,
  payload: Record<string, unknown>,
  opts: { madeAt?: string | null },
) {
  payload = payload || {};
  var wire: Record<string, unknown> = {};
  if ('narrativeHtml' in payload) wire.narrative_html = payload.narrativeHtml;
  if ('workHabitsRating' in payload) wire.work_habits_rating = payload.workHabitsRating;
  if ('participationRating' in payload) wire.participation_rating = payload.participationRating;
  if ('socialTraits' in payload) wire.social_traits = payload.socialTraits || [];
  if (payload.habits && typeof payload.habits === 'object')
    wire.habits = _habitsWire(payload.habits as Record<string, unknown>);
  if ('approved' in payload) wire.approved = !!payload.approved;
  // What the report prints for the grade, and the IE's deadline
  // (20261031_term_rating_reporting_basis). A server without the columns
  // ignores both keys.
  if ('reportingBasis' in payload) wire.reporting_basis = payload.reportingBasis || 'grade';
  if ('ieDeadline' in payload) wire.ie_deadline = payload.ieDeadline || null;
  // What an approved comment was built from (20261031_term_rating_draft_meta),
  // for the marks-changed check. A server without the column ignores it.
  if ('draftMeta' in payload) {
    wire.draft_meta = payload.draftMeta && typeof payload.draftMeta === 'object' ? payload.draftMeta : null;
  }
  if (Array.isArray(payload.dimensions)) {
    // A section goes by its server id; one whose own save waits holds this send (_rowParamIds); another is left out.
    wire.dimensions = payload.dimensions
      .map(d => ({ section_id: _resolveKnownId('section', d.sectionId), rating: Number(d.rating) }))
      .filter(d => _isSendableId(d.section_id));
  }
  if (Array.isArray(payload.strengthTagIds)) {
    wire.strength_tags = payload.strengthTagIds.filter(_isUuid);
  }
  if (Array.isArray(payload.growthTagIds)) {
    wire.growth_tags = payload.growthTagIds.filter(_isUuid);
  }
  if (Array.isArray(payload.mentionAssessmentIds)) {
    wire.mention_assessments = payload.mentionAssessmentIds.filter(_isUuid);
  }
  if (Array.isArray(payload.mentionObservationIds)) {
    wire.mention_observations = payload.mentionObservationIds.filter(_isUuid);
  }
  return _trackPendingSync(
    _writeRpc(
      'save_term_rating',
      {
        p_enrollment_id: enrollmentId,
        p_term: Number(term),
        p_payload: wire,
      },
      { retryKey: 'save_term_rating:' + enrollmentId + ':' + Number(term), madeAt: opts && opts.madeAt },
    ).then(function (res: RpcResult<RpcName>) {
      if (res.error && !res.error.handledSessionExpired) console.warn('save_term_rating failed:', res.error);
      return res;
    }),
  );
};

/* Custom tags, the tag resolver and the assignment feedback readers (window.createCustomTag, getCustomTags, resolveTag, getAssignmentObs) are in shared/data-observations.js. */

/* Term ratings and attendance (getTermRatings, upsertTermRating, getTermAttendance) are in shared/data-term-ratings.js, which loads just after this file. */

/* ── DIBELS 8 benchmark scores ─────────────────────────────
   Raw scores for one student on one DIBELS assessment, in up to three
   windows (Beginning, Middle and End of Year): oral reading fluency words
   read correctly and errors, and Maze correct and incorrect. Kept on
   dibels_score (migrations/20261027_dibels_scores.sql) and here keyed
   'sid:aid' like statuses. Accuracy, the adjusted Maze score and the
   benchmark levels are worked out from these, never stored. */
export var DIBELS_PERIODS = ['boy', 'moy', 'eoy'];
export var _DIBELS_FIELDS = [
  ['orfWrc', 'orf_wrc'],
  ['orfErrors', 'orf_errors'],
  ['mazeCorrect', 'maze_correct'],
  ['mazeIncorrect', 'maze_incorrect'],
];

// DIBELS functions is in shared/data-dibels.js.

/* The term rating save helpers (_termNumber, _termRatingPatch, HABIT_KEYS), the report setup and the teacher's card, dashboard and view settings are in shared/data-term-ratings.js. */

/* Student work (getCourseSubmissions, getStudentSubmission, getStudentWork, Add Work and their server side) is in shared/data-student-work.js, which loads after this file.
   Its fv:id-rekeyed listener (_studentWorkRekeyed) and its window load listener stay here, so every listener keeps its place in the order. */

/* A student or assessment made offline gets its server id: the photos
   waiting for it take the new id too, so they upload to its real folder
   (kanban f2). The queue refuses anything that is not a server id. */
export function _studentWorkRekeyed(e: Event) {
  var d = e && (e as CustomEvent<{ kind: string; from: string; to: string }>).detail;
  var q = window.PhotoQueue;
  // A live class's uploads on their way name the piece and the student too.
  if (d && (d.kind === 'assessment' || d.kind === 'student') && _isUuid(d.to)) {
    var uploads = _workUploads();
    var field = d.kind === 'assessment' ? 'aid' : 'sid';
    var moved = false;
    Object.keys(uploads).forEach(function (k) {
      if (uploads[k] && uploads[k][field as 'aid' | 'sid'] === d.from) {
        uploads[k][field as 'aid' | 'sid'] = d.to;
        moved = true;
      }
    });
    if (moved) _workUploadsSave(uploads);
    if (d.kind === 'assessment' && _workAssessHere[d.from]) {
      _workAssessHere[d.to] = _workAssessHere[d.from];
      delete _workAssessHere[d.from];
    }
  }
  if (!d || (d.kind !== 'assessment' && d.kind !== 'student') || !q || typeof q.rekey !== 'function') {
    return Promise.resolve(null);
  }
  return Promise.resolve()
    .then(function () {
      return q.rekey(d.from, d.to);
    })
    .then(null, function () {
      return null;
    });
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('fv:id-rekeyed', _studentWorkRekeyed);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('load', function () {
    setTimeout(_resumeWorkUploads, 0);
  });
}

/* Mark Up and Reflect on Feedback for a signed-in teacher (_FB_ENDPOINTS, _onFeedbackWriteEvent, refreshCourseFeedback, _returnWorkLive)
   is in shared/data-feedback-live.js, which loads after this file. */

/* Mark Up (getPageMarkup, saveMarkup, returnWork, getStudentMarkCounts, the Demo Mode feedback store _studentFeedbackDraft)
   is in shared/data-markup.js, which loads after this file. */

/* Reflect on Feedback (getCourseFeedbackOptions, setCourseFeedbackOptions, getReflectOnFeedback, answerReflection, getStudentFeedback, saveDemoReflections)
   is in shared/data-reflect.js, which loads after this file. */

/* Revisions (revisionsOn, returnForRevision, setRevisionRequest, cancelRevision, getRevisionRequest, saveDemoRevisions) are in shared/data-revisions.js,
   which loads after this file. _firstVersionScope (getReturnedScores reads it) and withStudentsToday stay here. */
export var _firstVersionScope: { cid: string; sid: string; aid: string; entries: unknown } | null = null; // { cid, sid, aid, entries } while getRevisionFirstCell reads

/* Preview as Student shows what the student's page shows. The page lists,
   and the server sends, only assigned work (not a Draft) whose date has come
   in the class's time zone, or that has no date (student_submit.page:
   date_assigned is null or on or before today). So while Preview works a student's grades out
   (shared/student-view.js fromCache), a returned grade or a status on work
   dated after today is not read: getReturnedScores and getAssignmentStatuses
   leave it out for that class, and only inside `fn`. calc.js's caches are
   cleared before and after, so nothing worked out inside is kept for the
   teacher's own screens, and nothing of theirs is read inside. `fn` must
   finish at once. */
export var _studentsTodayScope: { cid: string; later: Record<string, boolean> } | null = null; // { cid, later: { aid: true } } while Preview as Student works grades out
export function withStudentsToday<T>(cid: string, fn: () => T) {
  var today = courseToday(cid);
  var later: Record<string, boolean> = {};
  (getAssessments(cid) || []).forEach(function (a: FvAssessment) {
    var d = a && a.date ? String(a.date).slice(0, 10) : '';
    if (a && a.id && ((d && d > today) || a.isDraft)) later[a.id] = true;
  });
  if (!Object.keys(later).length) return fn();
  var was = _studentsTodayScope;
  _studentsTodayScope = { cid: cid, later: later };
  if (typeof clearProfCache === 'function') clearProfCache();
  try {
    return fn();
  } finally {
    _studentsTodayScope = was;
    if (typeof clearProfCache === 'function') clearProfCache();
  }
}

/* ── Namespace ──────────────────────────────────────────────── */
export var _mobileRerender: (() => void) | null = null;

export function hasPendingLocalCid(cid: string) {
  return !!cid && (_pendingLocalCids.has(cid) || !!_pendingCreateFor('course', cid));
}

export const GB = {
  getSyncStatus,
  isSupabaseDegraded,
  retrySupabaseRecovery,
  hasPendingLocalCid,
  getLastSyncedAt,
  // retrySyncs + refreshFromSupabase removed in Phase 6.1; v2 offline path
  // exposes `window.v2Queue.flush()` as the retry entry point.
  registerMobileRerender: function (fn: () => void) {
    _mobileRerender = fn;
  },
  esc,
};

/* Demo Mode (loadSeedIfNeeded, applyDemoStudentPage, resetDemoData, leaveDemoMode and the rest)
   is in shared/data-demo.js, which loads just after this file. */

/* Report a Problem (teacher/ui.js): one report to submit_support_report
   (migrations/20261105_support_report.sql). It goes through the outbox like
   every write (and counts on the sync dot until it lands), so a report
   written offline is sent when the device is back online. The fields are the teacher's text and what the form shows as
   attached: the page's name, the build and the browser. Never student data. */
export const submitSupportReport = function (
  report: { page?: string; message?: string; browser?: string; appVersion?: string } | null | undefined,
) {
  report = report || {};
  return _rpcOrNoop('submit_support_report', {
    p_page: String(report.page || '').slice(0, 200),
    p_message: String(report.message || '').slice(0, 5000),
    p_browser: report.browser ? String(report.browser).slice(0, 300) : null,
    p_app_version: report.appVersion ? String(report.appVersion).slice(0, 100) : null,
  });
};

/* ══════════════════════════════════════════════════════════════════
   Handouts and Links (the assessment form's Handouts and Links; the
   student page's For This Assignment)
   ══════════════════════════════════════════════════════════════════
   A teacher adds to an assessment a handout (a PDF, turned into JPEG pages
   on this device by shared/photo-shrink.js and shared/photo-readers.js, 20
   pages at most) and links (any http:// or https:// address, with an
   optional name students see). Students see them on the assignment's card.
   The contract: start_handout_upload, finish_handout_upload,
   add_assessment_link, remove_assessment_resource and list_course_resources
   (public, each write idempotent through p_idempotency_key);
   student_submit.page's assessments[].resources and student_submit.
   handout_links through the student-submit edge function.

   Handout files (a web page, a text file, an EPUB): shared/data-handout-files.js.

   Kept on this device as gb-assessment-resources-<cid>:
     { rows: [ { id, assessment_id, kind: 'pdf' | 'link' | 'html' | 'txt' |
                 'epub', title, url, page_count, bytes, status: 'uploading'
                 | 'ready', position, created_at, pages: [ path ] | null,
                 file: path | null } ],
       gone: [ id ] }  removed here, the removal not yet landed
   A page still on this device has the path "photo-queue:<id>" (the photo
   queue, IndexedDB), which openAssessmentHandoutPage turns into an
   address. In Demo Mode everything stays there: the queue never sends.

   A signed-in class whose student page is on (_serverKeepsRows) goes to
   the server, the way Add Work does: the pages wait in the photo queue
   under a local resource id, start_handout_upload goes through the outbox
   (the id is re-keyed when it lands, _rekey 'resource'), each page uploads
   to the path the server named, and the queue's commit hands them in with
   finish_handout_upload under the batch's key. Offline, both wait. Any
   other signed-in class is offered none of this.

   A link or a handout added to a new assessment waits behind its
   create_assessment in the outbox (p_assessment_id is held on a local id
   like any write). Sync problems show on the sync dot only: a refused
   write through the outbox's dead letters, a page that will not send
   through the photo queue's failed count. */
export var RESOURCE_MAX_PAGES = 20;
export var RESOURCE_TITLE_MAX = 200;
export var RESOURCE_URL_MAX = 2000;
export var _HANDOUT_UPLOADS_KEY = 'gb-handout-uploads';
export var _RES_REFRESH_MS = 30000;
export var _resMemo = {}; // cid → { raw, value }
export var _resReadAt = {}; // cid → when list_course_resources last answered
export var _resReading = {}; // cid → the read under way
export var _resMissing = false; // the server has no list_course_resources yet: nothing is offered
export var _RES_ENDPOINTS: Record<string, boolean> = {
  add_assessment_link: true,
  start_handout_upload: true,
  start_handout_file: true,
  start_handout_original: true,
  remove_assessment_resource: true,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _DATA_KEYS,
  _storageFullKeys,
  _BOOTSTRAP_RETRY_DELAYS_MS,
  _RECOVERY_PROBE_INTERVAL_MS,
  _pendingLocalCids,
  _markLocalWrite,
  _localWriteCount,
  getSyncStatus,
  getLastSyncedAt,
  waitForPendingSyncs,
  _trackWriteSync,
  _withTimeout,
  _updateSyncIndicator,
  isSupabaseDegraded,
  _isGradebookField,
  _runCourseRefresh,
  _waitForQuietCourse,
  _refreshMustSkip,
  _ECHO_SAFE_RPCS,
  _noteOutboxSend,
  _isOwnChangeEcho,
  _unsubscribeCourseSyncCursor,
  _subscribeCourseSyncCursor,
  _initCrossTab,
  _broadcastChange,
  _applyRemoteRekey,
  _initVisibilityRefresh,
  classesToPreload,
  preloadClasses,
  _initClassData,
  _hasUnsentWrites,
  _hasLocalCopy,
  courseDayOf,
  _settingsRead,
  _persistLoadedField,
  _SERVER_STATE_FIELDS,
  _cloneValue,
  _rememberServerState,
  _hasServerState,
  _serverStateOr,
  _forgetServerState,
  _keepText,
  _keptValue,
  _baselineUndo,
  _dismissOverriddenScoreWrites,
  _dismissOverriddenStatusWrites,
  _onWriteRefused,
  _applyIdRekeysToScores,
  _applyIdRekeysToStatuses,
  _idmap,
  _writeIdmap,
  _pendingKey,
  _registerPendingCreate,
  _unregisterPendingCreate,
  _pendingCreateFor,
  _pendingCreatesByEntry,
  _isPendingLocalId,
  _isSendableId,
  _P_ID_KINDS,
  _paramKind,
  _blockedLocalIds,
  _resolveKnownId,
  _applyKnownRekeys,
  _rekeyField,
  _rekeyRowId,
  _rekeyObjectKey,
  _rekey,
  _onCreateLanded,
  _onCreateAbandoned,
  _onOutboxEvent,
  _prunePendingCreates,
  _registerLocalRows,
  _isMissingRpcError,
  _canonicalRosterRowsToStudents,
  _assessmentFromDetail,
  _pushHydratedScore,
  _scoreEntryFromCanonical,
  _assessmentById,
  _rubricForAssessment,
  _rubricCriterionById,
  _noteOnlyScoreKey,
  scoreKeyInfo,
  _gradebookCellsToScoreCache,
  _v2GradebookToCache,
  _courseLoadFailed,
  courseLoadFailed,
  _loadCourseFromLS,
  _readCopy,
  _saveCopy,
  _loadCoursesFromLS,
  _saveCourseField,
  _loadPersistedCourseFieldSnapshot,
  _canonicalCoursesToBlob,
  _coursesBeforeBoot,
  loadCourses,
  saveCourses,
  getConfig,
  _rubricKeyedScores,
  _rubricsRev,
  _noteRubricsSet,
  _gradeReturnsReadThisSession,
  _gradeReturnsStale,
  _serverStudentPage,
  _gradeReturnsRefresh,
  _returnedHere,
  RETURNED_NOT_LOADED,
  _reportMissingRpc,
  _outbox,
  DIBELS_PERIODS,
  _DIBELS_FIELDS,
  _studentWorkRekeyed,
  withStudentsToday,
  hasPendingLocalCid,
  RESOURCE_MAX_PAGES,
  RESOURCE_TITLE_MAX,
  RESOURCE_URL_MAX,
  _HANDOUT_UPLOADS_KEY,
  _RES_REFRESH_MS,
  _resMemo,
  _resReadAt,
  _resReading,
  getReturnedScores,
  getReturnedRubricCheckIds,
  GB,
  submitSupportReport,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _cache: {
    get: () => _cache,
    set: value => {
      bumpGradeData(); // every class's data is replaced at once (sign-out wipe, a test's fresh cache)
      _cache = value;
    },
    configurable: true,
  },
  _useSupabase: { get: () => _useSupabase, set: value => (_useSupabase = value) },
  _teacherId: { get: () => _teacherId, set: value => (_teacherId = value) },
  _initPromise: { get: () => _initPromise, set: value => (_initPromise = value) },
  _outboxRefused: { get: () => _outboxRefused, set: value => (_outboxRefused = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getSaveProblem: { get: () => getSaveProblem, set: value => (getSaveProblem = value), configurable: true },
  _supabaseDegraded: { get: () => _supabaseDegraded, set: value => (_supabaseDegraded = value) },
  _degradedReason: { get: () => _degradedReason, set: value => (_degradedReason = value) },
  _recoveryProbeTimer: { get: () => _recoveryProbeTimer, set: value => (_recoveryProbeTimer = value) },
  _recoveryProbeInFlight: { get: () => _recoveryProbeInFlight, set: value => (_recoveryProbeInFlight = value) },
  _localWrites: { get: () => _localWrites, set: value => (_localWrites = value), configurable: true },
  _REFRESH_QUIET_MS: { get: () => _REFRESH_QUIET_MS, set: value => (_REFRESH_QUIET_MS = value), configurable: true },
  _syncStatus: { get: () => _syncStatus, set: value => (_syncStatus = value) },
  _pendingSyncs: { get: () => _pendingSyncs, set: value => (_pendingSyncs = value) },
  _lastSyncedAt: { get: () => _lastSyncedAt, set: value => (_lastSyncedAt = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _trackPendingSync: { get: () => _trackPendingSync, set: value => (_trackPendingSync = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  retryFromSyncDot: { get: () => retryFromSyncDot, set: value => (retryFromSyncDot = value), configurable: true },
  _migrateCourseDataLocalToCanonical: {
    get: () => _migrateCourseDataLocalToCanonical,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_migrateCourseDataLocalToCanonical = value),
    configurable: true,
  },
  _courseSyncChannel: { get: () => _courseSyncChannel, set: value => (_courseSyncChannel = value) },
  _courseSyncCourseId: { get: () => _courseSyncCourseId, set: value => (_courseSyncCourseId = value) },
  _refreshState: { get: () => _refreshState, set: value => (_refreshState = value), configurable: true },
  _handleExternalCourseUpdate: {
    get: () => _handleExternalCourseUpdate,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_handleExternalCourseUpdate = value),
    configurable: true,
  },
  _echoNeedsReload: { get: () => _echoNeedsReload, set: value => (_echoNeedsReload = value) },
  _applyingRemoteRekey: { get: () => _applyingRemoteRekey, set: value => (_applyingRemoteRekey = value) },
  _rerenderDeferred: { get: () => _rerenderDeferred, set: value => (_rerenderDeferred = value) },
  _invalidateAndRerender: {
    get: () => _invalidateAndRerender,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_invalidateAndRerender = value),
    configurable: true,
  },
  _classLoads: { get: () => _classLoads, set: value => (_classLoads = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isClassLoaded: { get: () => isClassLoaded, set: value => (isClassLoaded = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  loadClass: { get: () => loadClass, set: value => (loadClass = value), configurable: true },
  _preloadFull: { get: () => _preloadFull, set: value => (_preloadFull = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  initData: { get: () => initData, set: value => (initData = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  courseToday: { get: () => courseToday, set: value => (courseToday = value), configurable: true },
  _serverState: { get: () => _serverState, set: value => (_serverState = value), configurable: true },
  _keptText: { get: () => _keptText, set: value => (_keptText = value), configurable: true },
  _scoresApart: { get: () => _scoresApart, set: value => (_scoresApart = value), configurable: true },
  _writeRefusals: { get: () => _writeRefusals, set: value => (_writeRefusals = value) },
  _idRekeys: { get: () => _idRekeys, set: value => (_idRekeys = value), configurable: true },
  _idmapRaw: { get: () => _idmapRaw, set: value => (_idmapRaw = value) },
  _idmapCache: { get: () => _idmapCache, set: value => (_idmapCache = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _newEntryId: { get: () => _newEntryId, set: value => (_newEntryId = value), configurable: true },
  _loadError: { get: () => _loadError, set: value => (_loadError = value), configurable: true },
  _loadRetryTimer: { get: () => _loadRetryTimer, set: value => (_loadRetryTimer = value) },
  _loadRetryCount: { get: () => _loadRetryCount, set: value => (_loadRetryCount = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _safeParseLS: { get: () => _safeParseLS, set: value => (_safeParseLS = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _safeLSSet: { get: () => _safeLSSet, set: value => (_safeLSSet = value), configurable: true },
  COURSES: { get: () => COURSES, set: value => (COURSES = value) },
  _returnedSets: { get: () => _returnedSets, set: value => (_returnedSets = value), configurable: true },
  _gradeReturnsLoadedFor: {
    get: () => _gradeReturnsLoadedFor,
    set: value => (_gradeReturnsLoadedFor = value),
    configurable: true,
  },
  _movingClass: { get: () => _movingClass, set: value => (_movingClass = value) },
  START_HOLDING_WAIT_MS: {
    get: () => START_HOLDING_WAIT_MS,
    set: value => (START_HOLDING_WAIT_MS = value),
    configurable: true,
  },
  RETURN_SETTINGS_ASK_MS: {
    get: () => RETURN_SETTINGS_ASK_MS,
    set: value => (RETURN_SETTINGS_ASK_MS = value),
    configurable: true,
  },
  _groupWriteDepth: { get: () => _groupWriteDepth, set: value => (_groupWriteDepth = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getActiveCourse: { get: () => getActiveCourse, set: value => (getActiveCourse = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isCourseArchived: { get: () => isCourseArchived, set: value => (isCourseArchived = value), configurable: true },
  _callRpcWithAuthGuard: {
    get: () => _callRpcWithAuthGuard,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_callRpcWithAuthGuard = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _writesEnabled: { get: () => _writesEnabled, set: value => (_writesEnabled = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _isDemoSession: { get: () => _isDemoSession, set: value => (_isDemoSession = value), configurable: true },
  _outboxConfigured: { get: () => _outboxConfigured, set: value => (_outboxConfigured = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _writeRpc: { get: () => _writeRpc, set: value => (_writeRpc = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _rpcOrNoop: { get: () => _rpcOrNoop, set: value => (_rpcOrNoop = value), configurable: true },
  _firstVersionScope: { get: () => _firstVersionScope, set: value => (_firstVersionScope = value) },
  _studentsTodayScope: { get: () => _studentsTodayScope, set: value => (_studentsTodayScope = value) },
  _resMissing: { get: () => _resMissing, set: value => (_resMissing = value) },
});
// The class list's first save runs after the bridge: a save can reach other files, which read this file's names there.
if (!ClassCopies.get('courses') && !_useSupabase) saveCourses(COURSES);

// Handouts and Links (part) is in shared/data-resources.js.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('fv:id-rekeyed', _resAssessmentRekeyed);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('load', function () {
    setTimeout(_resumeHandoutUploads, 0);
  });
}
