// @ts-check
/* Classes and reporting terms: createCourse, updateCourse, deleteCourseData, the grading scale, reporting terms and term spans, switching class,
   load timings and blocks. Moved from shared/data.js on 2026-11-12 (S19 split, move only). loadCourses, saveCourses, COURSES, getActiveCourse and isCourseArchived stayed. */

/* Canonical create: mints a real course_offering UUID server-side and inserts a
   default course_policy row. Falls back to a local-only stub if Supabase is
   unavailable so offline-mode teachers can still scaffold a course. */
import { ClassCopies } from './class-copies.js';
import { _COURSE_ROW_FIELD, setPageLock } from './data-class-bundle.js';
import { _changedOnly, _resolveCanonicalCourseId, saveConfig } from './data-config-settings.js';
import { _studentFeedback } from './data-markup.js';

/** @param {B20CourseInput} data */
export function createCourse(data) {
  const localId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const course = {
    id: localId,
    // Marker that survives the create_course RPC rekey (see line ~2666
    // below). The curriculum wizard reads this on the migrated record so
    // it can find the canonical course id before dispatching subjects /
    // sections / tags to V2.
    __pendingLocalId: localId,
    name: data.name || 'Untitled Class',
    gradingSystem: data.gradingSystem || 'proficiency',
    calcMethod: data.calcMethod || 'average',
    decayWeight: data.decayWeight || 0.65,
    description: data.description || '',
    gradeLevel: data.gradeLevel || '',
    timezone: data.timezone || 'America/Vancouver',
    lateWorkPolicy: data.lateWorkPolicy || null,
    block: normalizeCourseBlock(data.block),
  };
  COURSES[localId] = course;
  _saveCopy('courses', null, JSON.stringify(COURSES));
  saveLearningMap(localId, { subjects: [], sections: [], _customized: true, _version: 1 });

  if (_useSupabase) {
    const sb = getSupabase();
    if (sb) {
      // v2 create_course(p_name, p_grade_level, p_description, p_color,
      //                   p_grading_system, p_calc_method, p_decay_weight,
      //                   p_timezone, p_late_work_policy, p_subjects text[])
      // → uuid.  Policy fields (grading_system / calc_method / decay_weight)
      // live on the course row directly — save_course_policy was merged
      // into the course table per ERD "Merged CoursePolicy into Course".
      // Mark this id as pending so any course-level edits made during the
      // create_course round-trip can be migrated + replayed when the
      // canonical UUID arrives (P6.2). The record outlives this page: a
      // create that lands after a reload still re-keys and replays
      // (_onCourseCreated, driven from the outbox's success event).
      _pendingLocalCids.add(localId);
      var rec = _registerPendingCreate(localId, 'course', localId, 'create_course', { row: course });
      var createPromise = _writeRpc(
        'create_course',
        {
          p_name: course.name,
          p_grade_level: course.gradeLevel || null,
          p_description: course.description || null,
          p_grading_system: course.gradingSystem || 'proficiency',
          p_calc_method: course.calcMethod || 'average',
          p_decay_weight: course.decayWeight != null ? Number(course.decayWeight) : null,
          p_timezone: course.timezone,
          p_late_work_policy: course.lateWorkPolicy || null,
          p_block: course.block || null,
        },
        { entryId: rec ? rec.entryId : undefined },
      )
        .then(function (/** @type {B20WriteResult} */ res) {
          if (res.error) {
            if (!res.error.cancelled) console.warn('create_course RPC failed:', res.error);
            _onCreateAbandoned(rec && rec.entryId, false);
            _pendingLocalCids.delete(localId);
            return;
          }
          // Usually already done from the outbox event; a no-op then.
          _onCreateLanded(rec && rec.entryId, res.data);
          _pendingLocalCids.delete(localId);
        })
        .catch(function (/** @type {unknown} */ err) {
          console.warn('create_course threw:', err);
          _onCreateAbandoned(rec && rec.entryId, false);
          _pendingLocalCids.delete(localId);
        });
      _trackPendingSync(createPromise);
    }
  }
  return course;
}

/** @param {string} id @param {B20CourseUpdates} updates */
export function updateCourse(id, updates) {
  if (!COURSES[id]) return;
  Object.assign(COURSES[id], updates);
  saveCourses(COURSES);
  // A class load on its way must not put the older row back over this
  // (_applyBundleCourseRow). The counter only: the class list is not part
  // of the class's saved copy, so that copy is not marked as edited.
  var edits = _localWrites[id] || (_localWrites[id] = { at: 0, fields: {} });
  edits.fields[_COURSE_ROW_FIELD] = (edits.fields[_COURSE_ROW_FIELD] || 0) + 1;

  if (_useSupabase) {
    const sb = getSupabase();
    if (sb) {
      // v2 update_course(p_id, p_patch jsonb). Policy fields (grading_system,
      // calc_method, decay_weight, timezone, late_work_policy) are columns on
      // the course row so one jsonb patch covers the full surface.
      const patch = {};
      if (updates.name !== undefined) patch.name = updates.name;
      if (updates.description !== undefined) patch.description = updates.description;
      if (updates.gradeLevel !== undefined) patch.grade_level = updates.gradeLevel;
      if (updates.color !== undefined) patch.color = updates.color;
      if (updates.gradingSystem !== undefined) patch.grading_system = updates.gradingSystem;
      if (updates.calcMethod !== undefined) patch.calc_method = updates.calcMethod;
      if (updates.decayWeight !== undefined) patch.decay_weight = updates.decayWeight;
      if (updates.timezone !== undefined) patch.timezone = updates.timezone;
      if (updates.lateWorkPolicy !== undefined) patch.late_work_policy = updates.lateWorkPolicy;
      if (updates.block !== undefined) patch.block = updates.block || null;
      if (updates.curriculumTags !== undefined)
        patch.curriculum_tags = Array.isArray(updates.curriculumTags) ? updates.curriculumTags.slice() : null;
      if (Object.keys(patch).length > 0 && _isUuid(id)) {
        _trackPendingSync(
          _writeRpc('update_course', { p_course_id: id, p_patch: _changedOnly(patch) }).then(
            function (/** @type {B20WriteResult} */ res) {
              if (res.error) console.warn('update_course RPC failed:', res.error);
            },
          ),
        );
      }
      // archive toggle goes through archive_course (dedicated RPC).
      if (updates.archived !== undefined && _isUuid(id)) {
        _trackPendingSync(
          _writeRpc('archive_course', { p_course_id: id, p_archived: !!updates.archived }).then(
            function (/** @type {B20WriteResult} */ res) {
              if (res.error) console.warn('archive_course RPC failed:', res.error);
            },
          ),
        );
      }
    }
  }
}

export function _nextVisibleCourseId() {
  var ids = Object.keys(COURSES || {});
  var firstActive = ids.find(function (cid) {
    return !isCourseArchived(cid);
  });
  return firstActive || (ids.length > 0 ? ids[0] : null);
}

/* A deleted class's values that are only on this device (shared/storage-kinds.js). */
export const _CLASS_ONLY_HERE = [
  'gb-category-draft-',
  'gb-student-cards-',
  // Per-student options on the Student Page (shared/data-reflect.js), kept on the device in Demo Mode.
  'gb-student-page-options-',
  'gb-student-work-',
  'gb-student-feedback-',
  // Bulletins (shared/data-bulletins.js): Demo Mode's, and a post waiting to be sent.
  'gb-bulletins-',
  'gb-bulletins-pending-',
  'gb-bulletins-returned-',
  // Quizzes (shared/data-quizzes.js): Demo Mode's questions and answer key, and a save waiting to be sent.
  'gb-quizzes-',
  'gb-quiz-keys-',
  'gb-quiz-unsent-',
  // Quiz results (shared/data-quiz-tries.js): Demo Mode's sent tries.
  'gb-quiz-tries-',
  // What Confirm wrote (shared/data-quiz-tries.js), so a later Confirm keeps the teacher's own.
  'gb-quiz-written-',
];

/** @param {string} id */
export function _clearCourseLocalState(id) {
  if (!id) return;

  // The class's saved copies, then what is only on this device.
  [
    'students',
    'assessments',
    'scores',
    'overrides',
    'courseconfig',
    'learningmap',
    'modules',
    'rubrics',
    'rubric-checks',
    'rubric-prints',
    'grade-returns',
    'statuses',
    'quick-obs',
    'term-ratings',
    'notes',
    'flags',
    'goals',
    'reflections',
    'custom-tags',
    'obs-templates',
    'report-config',
    'categories',
    'student-profile-summaries',
    'withdrawn',
    'bundle-meta',
    'assessment-resources',
  ].forEach(part => ClassCopies.remove(part, id));
  _CLASS_ONLY_HERE.forEach(key => localStorage.removeItem(key + id));
  if (window.QuizPictures) window.QuizPictures.forget(id); // its quizzes' pictures kept on this device, and their files
  _forgetServerState(id);
  delete (/** @type {AnyMap} */ (_classVersion)[id]);
  delete (/** @type {AnyMap} */ (_serverStudentPage)[id]);
  delete (/** @type {AnyMap} */ (_gradeReturnsStale)[id]);
  delete (/** @type {AnyMap} */ (_studentWork)[id]);
  delete (/** @type {AnyMap} */ (_studentFeedback)[id]);

  // Clear cache
  for (const field of Object.keys(_DATA_KEYS)) {
    delete _cache[field][id];
  }

  delete COURSES[id];
  saveCourses(COURSES);

  var cfg = Object.assign({}, getConfig() || {});
  if (cfg.activeCourse === id) {
    cfg.activeCourse = _nextVisibleCourseId();
    saveConfig(cfg);
  }
}

/** @param {string} id */
export async function deleteCourseData(id) {
  // Soft-delete in Supabase before clearing local state so a failed delete
  // never leaves the class hidden locally while still visible remotely.
  if (_useSupabase && _isUuid(id)) {
    const sb = getSupabase();
    if (sb) {
      const res = await _writeRpc('delete_course', { p_course_id: id });
      if (res.error) throw res.error;
    }
  }

  _clearCourseLocalState(id);
}

/* ── Grading Scale ─────────────────────────────────────────── */
/** @param {string} cid */
export function getGradingScale(cid) {
  const cc = getCourseConfig(cid);
  return cc.gradingScale || DEFAULT_GRADING_SCALE;
}

/* ── Reporting terms ───────────────────────────────────────────
   Up to six per class, stored on the course row as reporting_terms and
   carried in the course config blob with the server's keys:
   { ordinal: 1..6, label, starts_on: 'YYYY-MM-DD', ends_on: 'YYYY-MM-DD' }.
   docs/DECISIONS.md, "Reporting periods". */
export var REPORTING_TERMS_MAX = 6;
export var _DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The class's reporting terms, sorted by ordinal. Empty when it has none.
 * A list of FvReportingTerm, typed loosely: callers elsewhere map and index it
 * without a guard, and their code is left alone.
 * @param {string} cid
 * @returns {any}
 */
export function getReportingTerms(cid) {
  var cc = getCourseConfig(cid) || {};
  /** @type {B20TermInput[]} */
  var terms = Array.isArray(cc.reportingTerms) ? cc.reportingTerms : [];
  return terms
    .map(function (t) {
      return {
        ordinal: Number(t.ordinal),
        label: String(t.label || ''),
        starts_on: String(t.starts_on || t.startsOn || ''),
        ends_on: String(t.ends_on || t.endsOn || ''),
      };
    })
    .sort(function (a, b) {
      return a.ordinal - b.ordinal;
    });
}

/** Why a list of terms can't be saved, or null when it can. The server's
 * check constraint enforces the same rules except overlap.
 * @param {FvReportingTerm[]} terms
 * @returns {string | null}
 */
export function reportingTermsError(terms) {
  if (!Array.isArray(terms)) return 'Terms must be a list.';
  if (terms.length > REPORTING_TERMS_MAX) return 'A class can have up to ' + REPORTING_TERMS_MAX + ' terms.';
  /** @type {Record<number, boolean>} */
  var seen = {};
  for (var i = 0; i < terms.length; i++) {
    var t = /** @type {FvReportingTerm} */ (terms[i] || {});
    var n = Number(t.ordinal);
    if (!Number.isInteger(n) || n < 1 || n > REPORTING_TERMS_MAX) return 'Each term needs a number from 1 to 6.';
    if (seen[n]) return 'Two terms have the same number.';
    seen[n] = true;
    if (!String(t.label || '').trim()) return 'Every term needs a name.';
    if (!_DATE_ONLY_RE.test(t.starts_on || '') || !_DATE_ONLY_RE.test(t.ends_on || ''))
      return 'Every term needs a start date and an end date.';
    if (t.starts_on > t.ends_on) return (t.label || 'A term') + ' ends before it starts.';
  }
  var sorted = terms.slice().sort(function (a, b) {
    return a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : 0;
  });
  for (var j = 1; j < sorted.length; j++) {
    if (sorted[j].starts_on <= sorted[j - 1].ends_on)
      return (sorted[j - 1].label || 'A term') + ' and ' + (sorted[j].label || 'the next term') + ' overlap.';
  }
  return null;
}

/** Number a list of terms in start-date order. Terms keep the numbers they
 * have when those rise with the dates, so a Semester 2 class keeps the
 * school's Terms 3 and 4 (DECISIONS, Reporting periods 9); a term without one
 * takes the next number. Numbers out of date order, or past 6, give 1..n.
 * @param {B20TermInput[] | null | undefined} terms
 * @returns {FvReportingTerm[]}
 */
export function normalizeTermOrdinals(terms) {
  var rows = (terms || []).map(function (t) {
    return {
      ordinal: Number(t.ordinal),
      label: String(t.label || '').trim(),
      starts_on: String(t.starts_on || ''),
      ends_on: String(t.ends_on || ''),
    };
  });
  rows.sort(function (a, b) {
    return a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : 0;
  });
  // Numbers already given must rise with the dates; if they don't, they are
  // stale and every term is renumbered 1..n.
  var given = rows
    .map(function (t) {
      return t.ordinal;
    })
    .filter(function (n) {
      return Number.isInteger(n) && n >= 1;
    });
  var keep = given.every(function (n, i) {
    return i === 0 || n > given[i - 1];
  });
  var prev = 0;
  rows.forEach(function (t) {
    t.ordinal = keep && Number.isInteger(t.ordinal) && t.ordinal > prev ? t.ordinal : prev + 1;
    prev = t.ordinal;
  });
  if (prev > REPORTING_TERMS_MAX)
    rows.forEach(function (t, i) {
      t.ordinal = i + 1;
    });
  return rows;
}

/* ── Which part of the year a class runs ────────────────────────
   Full year, Semester 1 or Semester 2. Not stored: it is read off the
   terms the class carries, split at the day Semester 2 starts. */
export var TERM_SPANS = [
  { value: 'full', label: 'Full Year' },
  { value: 's1', label: 'Semester 1' },
  { value: 's2', label: 'Semester 2' },
];

/** The day Semester 2 starts for a set of terms: the school's Semester 2 term
 * start when they are a school's preset terms, else Feb 1 of their school year.
 * @param {B20TermInput[] | null | undefined} terms
 * @param {string} [fallbackDate]
 * @returns {string | null}
 */
export function semesterTwoStart(terms, fallbackDate) {
  var match = typeof reportingTermsSchoolMatch === 'function' ? reportingTermsSchoolMatch(terms) : null;
  if (match && match.semesterTwoStart) return match.semesterTwoStart;
  var first = /** @type {B20TermInput[]} */ (terms || [])
    .map(function (t) {
      return t.starts_on;
    })
    .filter(Boolean)
    .sort()[0];
  var d = String(first || fallbackDate || '');
  var y = parseInt(d.slice(0, 4), 10);
  var m = parseInt(d.slice(5, 7), 10);
  if (!y || !m) return null;
  return (m >= 8 ? y + 1 : y) + '-02-01';
}

/** The terms of `rows` that fall in a span: Semester 1 is every term that
 * ends before `sem2Start`, Semester 2 every term that starts on or after it.
 * A term that runs across the turnaround belongs to neither.
 * @template {{ starts_on: string, ends_on: string }} T
 * @param {T[] | null | undefined} rows
 * @param {string} span
 * @param {string | null | undefined} sem2Start
 * @returns {T[]}
 */
export function termsInSpan(rows, span, sem2Start) {
  if (span !== 's1' && span !== 's2') return (rows || []).slice();
  if (!sem2Start) return (rows || []).slice();
  return (rows || []).filter(function (r) {
    return span === 's1' ? r.ends_on < sem2Start : r.starts_on >= sem2Start;
  });
}

/** 'full', 's1' or 's2' for the terms a class carries. No terms is full.
 * @param {{ starts_on: string, ends_on: string }[] | null | undefined} terms
 * @param {string | null | undefined} sem2Start
 * @returns {string}
 */
export function termSpanOf(terms, sem2Start) {
  var list = terms || [];
  if (!list.length || !sem2Start) return 'full';
  var inS1 = termsInSpan(list, 's1', sem2Start).length;
  var inS2 = termsInSpan(list, 's2', sem2Start).length;
  if (inS1 === list.length) return 's1';
  if (inS2 === list.length) return 's2';
  return 'full';
}

/** Save the class's terms, numbered by normalizeTermOrdinals. Returns the
 * error text if the list is invalid; nothing is saved then.
 * @param {string} cid
 * @param {B20TermInput[]} terms
 * @returns {string | null}
 */
export function saveReportingTerms(cid, terms) {
  var clean = normalizeTermOrdinals(terms);
  var err = reportingTermsError(clean);
  if (err) return err;
  var cc = Object.assign({}, getCourseConfig(cid) || {});
  cc.reportingTerms = clean;
  saveCourseConfig(cid, cc);
  if (typeof clearProfCache === 'function') clearProfCache();
  return null;
}

/** The term whose dates contain a date (default today in the class's timezone), or null.
 * @param {string} cid
 * @param {string} [date]
 */
export function reportingTermOn(cid, date) {
  var d = date || courseToday(cid);
  return (
    /** @type {FvReportingTerm[]} */ (getReportingTerms(cid)).find(function (t) {
      return d >= t.starts_on && d <= t.ends_on;
    }) || null
  );
}

/** @param {string | null | undefined} cid */
export function setActiveCourse(cid) {
  // Prefer the canonical uuid once the re-key has landed so the persisted
  // pointer never keeps a placeholder alive. While create_course is still in
  // flight the placeholder is kept — it is a valid local COURSES key, so the
  // UI still resolves the new course — and _migrateCourseDataLocalToCanonical
  // rewrites it when the uuid arrives. Either way the id is sanitized again
  // in _teacherPrefsPatchFromConfig before it reaches the server.
  saveConfig({ ...getConfig(), activeCourse: _resolveCanonicalCourseId(cid) || cid || null });
}

/* Every class picker switches through here. A generation number makes the
   last switch win: when the teacher picks A then B, A's slower load must not
   render after B's. Resolves true when this switch is still the current one
   and the page should render. */
export var _switchGeneration = 0;
/** @param {string} cid */
export async function switchActiveCourse(cid) {
  var gen = ++_switchGeneration;
  var started = _perfNow();
  setActiveCourse(cid);
  var load = function () {
    return initData(cid);
  };
  setPageLock('switching', true);
  try {
    await load();
  } finally {
    setPageLock('switching', false);
  }
  recordLoadTiming('class.switch', cid, _perfNow() - started);
  return gen === _switchGeneration;
}

/* ── A class opened (migrations/2026111704) ────────────────────
   The nightly job deletes a class's photos once it has gone a year without
   being opened (DECISIONS, "Photos stay with the class", Nov 17 2026), so
   the class on screen tells the server it was opened: note_course_opened,
   through the outbox (a failure shows only on the sync dot), at most once a
   day per class on this device (gb-class-opened, cleared at sign-out).
   initData calls noteClassOpenedSoon for every load, the class on screen's
   among them; it sends only for the class on screen, after the load's
   check has answered, so the load never waits on it. A class loaded in the
   background (preloadClasses, a copy between classes) is not the class on
   screen and is never noted. A class picked or opened in Class Settings is
   noted too, archived or not: an archived class is never the class on
   screen, and would otherwise lose its photos a year after it was archived
   however often the teacher looked at it there. Nothing in Demo Mode, and nothing for a class
   with no server id yet: a new class counts from when it was made. */
export var _CLASS_OPENED_KEY = 'gb-class-opened';
/** @type {B20ClassOpened} */
export var _classOpenedHere = { day: '', ids: {} }; // this visit's, kept too in case storage is blocked
// The class load does not carry the stamp, so its echo needs no reload.
_ECHO_SAFE_RPCS.note_course_opened = true;

export function _classOpenedToday() {
  var d = new Date();
  var day =
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  var seen = _classOpenedHere.day === day ? _classOpenedHere : { day: day, ids: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(_CLASS_OPENED_KEY) || 'null');
    if (saved && saved.day === day && saved.ids && typeof saved.ids === 'object')
      seen = { day: day, ids: Object.assign({}, saved.ids, seen.ids) };
  } catch (e) {
    /* storage blocked or unreadable: this visit's list */
  }
  return seen;
}

// Sends the stamp for `cid` unless this device sent it today. True when sent.
/** @param {string} cid */
export function noteClassOpened(cid) {
  if (!_useSupabase || _isDemoSession() || !_isUuid(cid)) return false;
  var seen = _classOpenedToday();
  if (seen.ids[cid]) return false;
  seen.ids[cid] = true;
  _classOpenedHere = seen;
  try {
    localStorage.setItem(_CLASS_OPENED_KEY, JSON.stringify(seen));
  } catch (e) {
    /* storage blocked: this visit remembers it */
  }
  // _writeRpc, not the typed _rpcOrNoop: types/database.d.ts has the function once 2026111704 is applied.
  _writeRpc('note_course_opened', { p_course_id: cid }).then(function (/** @type {B20WriteResult | undefined} */ res) {
    if (res && res.error && !res.error.handledSessionExpired) console.warn('note_course_opened failed:', res.error);
  });
  return true;
}

/* Noted once the class's check has answered. From initData only for the
   class on screen; `picked` is a class the teacher picked or opened in Class
   Settings (dash-class-manager.js), which may be archived and so never the
   class on screen. */
/** @param {string} cid @param {boolean} [picked] */
export function noteClassOpenedSoon(cid, picked) {
  if (!cid || (!picked && cid !== getActiveCourse())) return;
  // Opening is what keeps the photos: its warning line goes (shared/photo-expiry.js).
  if (typeof PhotoExpiry !== 'undefined') PhotoExpiry.opened(cid);
  var check = _refreshState[cid] && _refreshState[cid].running;
  Promise.resolve(check)
    .catch(function () {
      /* a failed check still opened the class */
    })
    .then(function () {
      noteClassOpened(cid);
    });
}

/* Class load timings, kept so changes to the load path can be measured on a
   real device. window.__fvPerf holds the last 50; set localStorage
   'fv-perf' to '1' to also log each one. */
export function _perfNow() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}
/**
 * @param {string} name
 * @param {string} cid
 * @param {number} ms
 * @returns {B20LoadTiming}
 */
export function recordLoadTiming(name, cid, ms) {
  var entry = { name: name, cid: cid, ms: Math.round(ms), at: new Date().toISOString() };
  var buf = (window.__fvPerf = window.__fvPerf || []);
  buf.push(entry);
  if (buf.length > 50) buf.shift();
  try {
    if (localStorage.getItem('fv-perf') === '1') console.info('[fv-perf] ' + name + ' ' + entry.ms + ' ms');
  } catch (e) {
    /* storage blocked */
  }
  return entry;
}

/* The classes a class menu lists: every class that isn't archived, plus the
   open one even if it is, so the menu always names the class on screen.
   Archived copies used to appear beside the real class under the same name,
   and picking one opened an empty class. */
/* ── Blocks ─────────────────────────────────────────────────────
   A class can name its block: one of a school's lettered blocks ("A"–"E"),
   an X block, or a short label for anything else ("Lunch club"). Two
   sections of one course then read differently in every class picker.
   Stored on the course row (migrations/20261020_course_block.sql). */
export var COURSE_BLOCK_CHOICES = ['A', 'B', 'C', 'D', 'E', 'X'];
export var COURSE_BLOCK_MAX = 24;

/** Trimmed block text, letters/digits of one or two characters upper-cased.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeCourseBlock(value) {
  var b = String(value == null ? '' : value)
    .trim()
    .slice(0, COURSE_BLOCK_MAX);
  return /^[a-z0-9]{1,2}$/i.test(b) ? b.toUpperCase() : b;
}

/** "Block A" for a short code, the text itself for a longer label, '' for none.
 * @param {B20BlockCourse | null | undefined} course
 * @returns {string}
 */
export function courseBlockLabel(course) {
  var b = normalizeCourseBlock(course && course.block);
  if (!b) return '';
  return /^[A-Z0-9]{1,2}$/.test(b) ? 'Block ' + b : b;
}

/** The class as menus show it: "Block A · Philosophy 12". The name alone when
 * there is no block or the name already says it.
 * @param {B20BlockCourse | null | undefined} course
 * @returns {string}
 */
export function courseDisplayName(course) {
  var name = (course && course.name) || '';
  var label = courseBlockLabel(course);
  if (!label || name.toLowerCase().indexOf(label.toLowerCase()) >= 0) return name;
  return label + ' \u00B7 ' + name;
}

/** The class as the class pickers show it: "A · Philosophy 12", the block
 * code alone since the menu is a list of blocks. A longer label, or a name
 * that already says its block, reads as courseDisplayName does.
 * @param {B20BlockCourse | null | undefined} course
 * @returns {string}
 */
export function coursePickerName(course) {
  var b = normalizeCourseBlock(course && course.block);
  if (!/^[A-Z0-9]{1,2}$/.test(b)) return courseDisplayName(course);
  var name = (course && course.name) || '';
  if (name.toLowerCase().indexOf(courseBlockLabel(course).toLowerCase()) >= 0) return name;
  return b + ' \u00B7 ' + name;
}

/** Sort key: lettered and numbered blocks in order, then labels, then none.
 * @param {B20BlockCourse | null | undefined} course
 * @returns {string}
 */
export function _courseBlockRank(course) {
  var b = normalizeCourseBlock(course && course.block);
  if (!b) return '3';
  if (/^[A-Z0-9]{1,2}$/.test(b)) return '1' + (b.length === 1 ? ' ' + b : b);
  return '2' + b.toLowerCase();
}

/** Classes in block order; classes without a block keep their own order after.
 * @template {B20BlockCourse} [T=any]
 * @param {T[] | null | undefined} courses
 * @returns {T[]}
 */
export function sortCoursesByBlock(courses) {
  return (courses || [])
    .map(function (c, i) {
      return { c: c, i: i, k: _courseBlockRank(c) };
    })
    .sort(function (a, b) {
      return a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i;
    })
    .map(function (x) {
      return x.c;
    });
}

/** @param {string} [activeCid] */
export function getPickerCourses(activeCid) {
  var list = Object.keys(COURSES || {})
    .filter(function (cid) {
      return !isCourseArchived(cid) || cid === activeCid;
    })
    .map(function (cid) {
      return Object.assign({}, COURSES[cid], { id: cid });
    });
  return sortCoursesByBlock(list).map(function (c) {
    return { id: c.id, name: coursePickerName(c) };
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  createCourse,
  _nextVisibleCourseId,
  _clearCourseLocalState,
  deleteCourseData,
  REPORTING_TERMS_MAX,
  _DATE_ONLY_RE,
  reportingTermsError,
  TERM_SPANS,
  semesterTwoStart,
  termsInSpan,
  termSpanOf,
  saveReportingTerms,
  reportingTermOn,
  _CLASS_OPENED_KEY,
  _classOpenedToday,
  noteClassOpened,
  noteClassOpenedSoon,
  _perfNow,
  recordLoadTiming,
  COURSE_BLOCK_CHOICES,
  COURSE_BLOCK_MAX,
  normalizeCourseBlock,
  courseBlockLabel,
  courseDisplayName,
  coursePickerName,
  _courseBlockRank,
  sortCoursesByBlock,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  updateCourse: { get: () => updateCourse, set: value => (updateCourse = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getGradingScale: { get: () => getGradingScale, set: value => (getGradingScale = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getReportingTerms: { get: () => getReportingTerms, set: value => (getReportingTerms = value), configurable: true },
  normalizeTermOrdinals: {
    get: () => normalizeTermOrdinals,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (normalizeTermOrdinals = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setActiveCourse: { get: () => setActiveCourse, set: value => (setActiveCourse = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  switchActiveCourse: { get: () => switchActiveCourse, set: value => (switchActiveCourse = value), configurable: true },
  _classOpenedHere: { get: () => _classOpenedHere, set: value => (_classOpenedHere = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getPickerCourses: { get: () => getPickerCourses, set: value => (getPickerCourses = value), configurable: true },
});
