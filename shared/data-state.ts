// @ts-check
/* data-state.ts — The data layer's shared state: the cache, the flags and the small tables every other part reads.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _markSavedCopyDirty } from './data-class-bundle.ts';
import { bumpGradeData } from './calc.ts';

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
export const _GRADE_FIELDS = new Set([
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
export const _GRADE_PARTS = new Set([...[..._GRADE_FIELDS].map(f => _DATA_KEYS[f] || f)]);

export let _useSupabase = false;
export let _teacherId: string | null | undefined = null;
export let _initPromise: (Promise<void> & { _cid?: string }) | null = null; // dedup concurrent initData calls
/* A save this device couldn't keep: localStorage keys that failed for lack of room, whether the outbox has refused a
   write since its last accepted one, and a save the outbox's store had no room for (stats().storageFull). Shown only
   on the sync dot (getSaveProblem), never as a message. */
export const _storageFullKeys = new Set();
export let _outboxRefused = false;

export function _saveProblemChanged() {
  // old-app-only: start
  if (typeof refreshSyncStatusUI === 'function') {
    refreshSyncStatusUI();
    return;
  }
  // old-app-only: end
  _updateSyncIndicator();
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
/** Classes made here that got their server id on this page: a class list asked for before then lacks them. */
export const _landedCids = new Set<string>();

/* Local-write tracking (docs/ARCHITECTURE.md, "Other tabs and other devices").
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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _DATA_KEYS,
  _storageFullKeys,
  _BOOTSTRAP_RETRY_DELAYS_MS,
  _RECOVERY_PROBE_INTERVAL_MS,
  _pendingLocalCids,
  _markLocalWrite,
  _localWriteCount,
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
  _supabaseDegraded: { get: () => _supabaseDegraded, set: value => (_supabaseDegraded = value) },
  _degradedReason: { get: () => _degradedReason, set: value => (_degradedReason = value) },
  _recoveryProbeTimer: { get: () => _recoveryProbeTimer, set: value => (_recoveryProbeTimer = value) },
  _recoveryProbeInFlight: { get: () => _recoveryProbeInFlight, set: value => (_recoveryProbeInFlight = value) },
  _localWrites: { get: () => _localWrites, set: value => (_localWrites = value), configurable: true },
  _REFRESH_QUIET_MS: { get: () => _REFRESH_QUIET_MS, set: value => (_REFRESH_QUIET_MS = value), configurable: true },
});
