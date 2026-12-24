// @ts-check
/* data-server-changes.ts — Changes arriving from the server: the subscription, waiting for a quiet moment, the reload, telling its own echo apart, coming back to the tab.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _classBundleEnabled } from './data-class-bundle.ts';
import { _demo, _isUuid } from './data-utilities.ts';
import { retrySupabaseRecovery } from './data-landing.ts';
import { _localWriteCount } from './data-state.ts';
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
  otherTab?: boolean;
}
export var _refreshState: Record<string, RefreshState> = {}; // cid → { kind, running, snapshot, skipped }

/* A course changed on the server (another device, another tab, or our own
   writes landing). Refresh it once it's safe: see _localWrites above. `otherTab`: another tab on this device said so. */
export function _handleExternalCourseUpdate(cid: string, kind: string, otherTab?: boolean) {
  if (!cid) return Promise.resolve();
  var st = _refreshState[cid] || (_refreshState[cid] = {});
  st.kind = st.kind === 'gradebook' || kind === 'gradebook' ? 'gradebook' : 'student-records';
  if (otherTab) st.otherTab = true;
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
      // Demo Mode's class has no version to compare, so another tab's word is taken for it.
      const told = st.otherTab && _demo();
      st.otherTab = false;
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
      var changed = told || !_classBundleEnabled() || _classVersion[cid] !== versionBefore || st.skipped || switched;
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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _isGradebookField,
  _runCourseRefresh,
  _waitForQuietCourse,
  _refreshMustSkip,
  _ECHO_SAFE_RPCS,
  _noteOutboxSend,
  _isOwnChangeEcho,
  _unsubscribeCourseSyncCursor,
  _subscribeCourseSyncCursor,
  _initVisibilityRefresh,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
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
});
