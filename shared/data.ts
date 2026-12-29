// @ts-check
/* data.ts — what is left of the data layer's first file after its split (docs/plans/data-split-map.md): the redraw
   after a change, the listeners added as the page loads, today's date in the class's time zone, COURSES and the
   line that fills it, and GB. The rest is in the shared/data-*.ts files, which load before this one: the cache in
   data-state.ts, opening a class in data-class-loading.ts, calling the server in data-server-calls.ts
   (docs/ARCHITECTURE.md lists them all).
   - get*() functions read from _cache (synchronous)
   - save*() functions update _cache and send the change to the server in the background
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
import { bumpGradeData } from './calc.ts';
import { tellData } from './data-heard.ts';
import { _isUuid } from './data-utilities.ts';
import { _gradeReturnsElsewhere } from './data-draft-returned.ts';
import { _resAssessmentRekeyed, _resumeHandoutUploads } from './data-resources.ts';
// _readBackOwed, _resolveRubricCriteria (rubric-rows-as-sent.js): globals, not imports; a test reruns it as a new page.
import { ClassCopies } from './class-copies.ts';
import { retrySupabaseRecovery } from './data-landing.ts';
import { loadCourses, saveCourses } from './data-course-list.ts';
import { getLastSyncedAt, getSyncStatus, isSupabaseDegraded } from './data-sync-status.ts';
import { hasPendingLocalCid } from './data-pending-ids.ts';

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
  // old-app-only: start
  // Re-render current page (desktop)
  var currentPage = typeof Router !== 'undefined' && Router.getCurrentPage ? Router.getCurrentPage() : null;
  if (currentPage && currentPage.render) {
    try {
      currentPage.render();
    } catch (e) {
      /* page may not be ready */
    }
  }
  // old-app-only: end
  // Re-render current tab (mobile)
  if (window.__MOBILE && typeof _mobileRerender === 'function') {
    try {
      _mobileRerender();
    } catch (e) {
      /* mobile may not be ready */
    }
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

export let COURSES: Record<string, FvCourse> = loadCourses();

// Draft and Returned (S0-F2) (part) is in shared/data-draft-returned.js.
if (typeof window !== 'undefined' && 'addEventListener' in window) ClassCopies.onOtherTab(_gradeReturnsElsewhere);

/* Custom tags, the tag resolver and the assignment feedback readers (window.createCustomTag, getCustomTags, resolveTag, getAssignmentObs) are in shared/data-observations.js. */

/* Term ratings and attendance (getTermRatings, upsertTermRating, getTermAttendance) are in shared/data-term-ratings.js, which loads just after this file. */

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

/* ── Namespace ──────────────────────────────────────────────── */
export var _mobileRerender: (() => void) | null = null;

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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  courseDayOf,
  _studentWorkRekeyed,
  GB,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _rerenderDeferred: { get: () => _rerenderDeferred, set: value => (_rerenderDeferred = value) },
  _invalidateAndRerender: {
    get: () => _invalidateAndRerender,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_invalidateAndRerender = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  courseToday: { get: () => courseToday, set: value => (courseToday = value), configurable: true },
  COURSES: { get: () => COURSES, set: value => (COURSES = value) },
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
