// @ts-check
/* data-class-bundle.js — Class loading: the class bundle, saved copies and applying a bundle. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* ── One request per class (docs/class-loading-plan.md, Phase 3) ──────────
   get_class_bundle returns what the separate per-class reads (_doInitData and
   the _hydrate* functions in shared/data.js) return, in one response. Each section keeps the shape of the call it replaces and goes
   through the same converter. window.__FV_CLASS_BUNDLE = false switches back
   to the separate reads. */
import { ClassCopies } from './class-copies.js';
import { _clearClassUnavailable, commitClassCopy } from './class-state.js';
import { _bundleScoreOf } from './score-own-total.js';
import { _setServerStudentPage } from './data-draft-returned.js';
import { noteDeviceOnlyLoad } from './device-only-count.js';
import { StudentRecordsSync } from './student-records-sync.js';
import { _sendTermRatingsServerLacks } from './term-ratings-load-send.js';
import { DeadLeftovers } from './dead-leftovers.js';

export var _classBundleMissing = false;
/** @type {Record<string, any>} */
export var _classVersion = {}; // cid → version of the data in the cache

export function _classBundleEnabled() {
  return window.__FV_CLASS_BUNDLE !== false && !_classBundleMissing;
}

/* Scores arrive as compact rows that point into the roster, assessment, tag
   and criterion lists by position. Rebuild get_gradebook's cells from them,
   sorted so the same data always produces the same cache. */
/** @param {B20BundleGradebook} gb */
export function _bundleCells(gb) {
  var students = gb.students || [];
  var assessments = gb.assessments || [];
  var tags = gb.tag_index || [];
  var criteria = gb.criterion_index || [];
  /** @type {Record<string, Record<string, B20BundleCell>>} */
  var cells = {};
  /**
   * @param {number} si
   * @param {number} ai
   * @returns {B20BundleCell | null}
   */
  function cellFor(si, ai) {
    var sid = students[si] && students[si].enrollment_id;
    var aid = assessments[ai] && assessments[ai].id;
    if (!sid || !aid) return null;
    var row = cells[sid] || (cells[sid] = {});
    return row[aid] || (row[aid] = { score: null, tag_scores: [], rubric_scores: [] });
  }
  /** @param {any[][] | null | undefined} rows */
  function sorted(rows) {
    return (rows || []).slice().sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1] || (a[2] || 0) - (b[2] || 0);
    });
  }
  sorted(gb.score_rows).forEach(function (r) {
    var cell = cellFor(r[0], r[1]);
    // A sixth value, the + / −, from migrations/20261022_score_modifier.sql;
    // a seventh, the Note for the Report, from
    // migrations/20261031_score_report_note.sql; an eighth, its own total, 2026120502 (_bundleScoreOf).
    if (cell) cell.score = _bundleScoreOf(r);
  });
  sorted(gb.tag_rows).forEach(function (r) {
    var cell = cellFor(r[0], r[1]);
    // A sixth value, the competency's comment, from migrations/20261027_score_comments.sql.
    if (cell && tags[r[2]])
      cell.tag_scores.push({ tag_id: tags[r[2]], value: r[3], modifier: r[4], comment: r[5] || null });
  });
  sorted(gb.criterion_rows).forEach(function (r) {
    var cell = cellFor(r[0], r[1]);
    if (cell && criteria[r[2]])
      // A seventh value, Went Beyond, from migrations/20261027_single_point_rubric.sql;
      // an eighth, the line for one student, from migrations/2026112410_criterion_own_line.sql.
      cell.rubric_scores.push({
        criterion_id: criteria[r[2]],
        value: r[3],
        modifier: r[4],
        comment: r[5] || null,
        beyond: r[6] || null,
        own: r[7] || null,
      });
  });
  // A points-scored assessment is scored as a whole; get_assessment_detail
  // ignored any competency scores left on it, and so does this.
  assessments.forEach(function (a) {
    if (!a || a.score_mode !== 'points') return;
    Object.keys(cells).forEach(function (sid) {
      if (cells[sid][a.id]) cells[sid][a.id].tag_scores = [];
    });
  });
  return cells;
}

/* check_rows → { 'sid:aid': [checkId, …] }, each list in index order so the
   same data always produces the same cache. */
/** @param {B20BundleGradebook} gb */
export function _bundleRubricChecks(gb) {
  var students = gb.students || [];
  var assessments = gb.assessments || [];
  var checks = gb.check_index || [];
  /** @type {Record<string, string[]>} */
  var out = {};
  (gb.check_rows || [])
    .slice()
    .sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    })
    .forEach(function (r) {
      var sid = students[r[0]] && students[r[0]].enrollment_id;
      var aid = assessments[r[1]] && assessments[r[1]].id;
      var checkId = checks[r[2]];
      if (!sid || !aid || !checkId) return;
      var key = sid + ':' + aid;
      if (!out[key]) out[key] = [];
      if (out[key].indexOf(checkId) < 0) out[key].push(checkId);
    });
  return out;
}

/* print_rows → { 'sid:aid': { at, hash } }: the completed rubrics printed
   (migrations/20261102_rubric_print.sql). Keys are written in row order so
   the same data always produces the same cache. */
/** @param {B20BundleGradebook} gb */
export function _bundleRubricPrints(gb) {
  var students = gb.students || [];
  var assessments = gb.assessments || [];
  /** @type {Record<string, { at: string, hash: string }>} */
  var out = {};
  (gb.print_rows || [])
    .slice()
    .sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1];
    })
    .forEach(function (r) {
      var sid = students[r[0]] && students[r[0]].enrollment_id;
      var aid = assessments[r[1]] && assessments[r[1]].id;
      if (!sid || !aid || !r[2] || !r[3]) return;
      out[sid + ':' + aid] = { at: String(r[2]), hash: String(r[3]) };
    });
  return out;
}

/**
 * @param {string} cid
 * @param {B20Bundle} bundle
 */
export function _bundleToCache(cid, bundle) {
  var gb = bundle.gradebook || {};
  _clearClassUnavailable(cid); // this load worked

  // Rubrics first: rubric scores are mapped to competencies through them.
  var rb = bundle.rubrics || {};
  _persistLoadedField(
    cid,
    'rubrics',
    _canonicalRubricRowsToCache(rb.rubrics, rb.criteria, rb.criterion_tags, rb.criterion_checks, rb.rubric_tags),
  );
  // Ticked Advanced Rubric checkboxes: [student, assessment, check] rows
  // pointing into the roster, assessment and check lists. A bundle from
  // before the checks has none; the class then has no ticks.
  _persistLoadedField(cid, 'rubricChecks', _bundleRubricChecks(gb));
  // Printed rubrics: [student, assessment, printed_at, hash] rows. A bundle
  // from before them has none; nothing in the class shows as printed.
  _persistLoadedField(cid, 'rubricPrints', _bundleRubricPrints(gb));

  var map = _canonicalLearningMapToCache(cid, bundle.learning_map || {});
  var emptyMap = !(map.subjects && map.subjects.length) && !(map.sections && map.sections.length);
  if (emptyMap) map = (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || map;
  _persistLoadedField(cid, 'learningMaps', map);

  _v2GradebookToCache(cid, Object.assign({}, gb, { cells: _bundleCells(gb) }));
  // Before observations and term ratings, which name withdrawn students too.
  _applyBundleWithdrawn(cid, bundle.withdrawn_students);
  // The fields get_assessment_detail used to add (due date, collaboration), and a quiz piece's (QuizPiece.fromBundle).
  /** @type {Record<string, B20BundleAssessment>} */
  var rawById = {};
  (gb.assessments || []).forEach(function (a) {
    if (a && a.id) rawById[a.id] = a;
  });
  _persistLoadedField(
    cid,
    'assessments',
    /** @type {FvAssessment[]} */ (_cache.assessments[cid] || []).map(function (assessment) {
      var raw = rawById[assessment.id];
      if (!raw) return assessment;
      var tagIds = raw.tag_ids || [];
      return _assessmentFromDetail(Object.assign({}, assessment, QuizPiece.fromBundle(gb, raw)), {
        assessment: raw,
        linked_tags: tagIds.map(function (id) {
          return { id: id };
        }),
      });
    }),
  );

  var observationPayload = bundle.observations || {};
  _persistLoadedField(cid, 'observations', _observationsPayloadToBlob(observationPayload, cid));
  var observationsLoaded = (observationPayload.observations || []).length;
  if (Number(observationPayload.total) > observationsLoaded) _loadOlderObservations(cid, observationsLoaded);
  _applyStudentProfileSummaries(cid, bundle.profiles || []);
  _applyBundleTermRatings(cid, bundle.term_ratings || []);
  // A course's report_config row exists from creation with no blocks; only
  // a saved layout replaces the default one the Reports page builds.
  var rc = bundle.report_config;
  if (rc && rc.blocks_config && typeof rc.blocks_config === 'object' && Object.keys(rc.blocks_config).length > 0) {
    _persistLoadedField(
      cid,
      'reportConfig',
      Object.assign({}, rc.blocks_config, rc.preset ? { _preset: rc.preset } : {}),
    );
  } else if (_writesEnabled()) StudentRecordsSync.sendLayout(cid); // counted, and sent once if only this device has it
  if (Array.isArray(bundle.custom_tags)) _persistLoadedField(cid, 'customTags', bundle.custom_tags.slice());
  // A server without the starters bank sends no list; keep this device's.
  if (Array.isArray(bundle.observation_templates)) {
    _persistLoadedField(
      _STARTER_SCOPE,
      'observationTemplates',
      DeadLeftovers.fromServer(_observationTemplatesFromServer(bundle.observation_templates)),
    );
  }
  _applyBundleCourseConfig(
    cid,
    bundle.course_config,
    /** @type {B20ServerRow} */ (bundle.gradebook && bundle.gradebook.course),
  );
  _applyBundleCourseRow(cid, /** @type {B20ServerRow} */ (bundle.gradebook && bundle.gradebook.course));
  _applyBundleCurriculumTags(cid, bundle.gradebook && bundle.gradebook.course);
  // After the class settings: it works out and caches levels, and on a first
  // load this device has none of the settings yet.
  _fillOverrideCalculated(cid);

  // A field skipped because the teacher edited it mid-load is fetched again, and a piece deleted here that the server
  // had not yet hidden is taken out (RecentlyDeleted.loaded): either way the cache isn't the server's version.
  var st = RecentlyDeleted.loaded(cid, bundle) ? { skipped: true } : _refreshState[cid];
  if (!(st && st.skipped) && bundle.version != null) _recordClassSaved(cid, bundle.version);
}

/* A class downloaded from the server is saved: its version, owner and age go in its record, and the classCopiesIdb
   cache (below) commits its 14 parts with them. */
/** @param {string} cid @param {unknown} serverVersion */
function _recordClassSaved(cid, serverVersion) {
  _classVersion[cid] = Number(serverVersion);
  _classFresh[cid] = true;
  _dirtyMarked[cid] = false;
  var now = Date.now();
  const record = {
    version: _classVersion[cid],
    savedAt: now,
    lastOpenedAt: cid === getActiveCourse() ? now : (_classMeta(cid) || {}).lastOpenedAt || 0,
    owner: _teacherId,
    schema: _BUNDLE_SCHEMA,
    dirty: false,
    settings: _SAVED_SETTINGS,
  };
  if (!ClassCopies.cached(cid))
    _saveClassMeta(cid, Object.assign(record, { store: undefined })); // a cache no longer backs it
  else {
    // Committed: `store` holds owner and version, and the record has none at the top, so an older build downloads
    // instead of trusting old keys. Not committed: none of the three, and the class downloads at its next opening.
    const store = commitClassCopy(cid, record.version);
    const rest = Object.assign({}, record, { owner: undefined, version: undefined, store: store || undefined });
    if (store) _saveClassMeta(cid, rest);
    else _makeClassUnopenable(cid, rest);
  }
  _classReadFromServer(cid);
}

/* ── Saved copy first (docs/class-loading-plan.md, Phase 4) ───────────────
   A class this device has saved opens from that copy at once; a request
   carrying its version then asks whether anything changed, and only a
   changed class is downloaded. gb-bundle-meta-<cid> records the copy's
   version, owner and age. FV_CACHE_FIRST (constants.js) or
   window.__FV_CACHE_FIRST = false turns this off. */
// 4 (2026-10-29): rubric scores are keyed by criterion. A schema 3 copy is still used unless it keeps rubric scores
// under competencies (_savedCopyUsable), so only those classes are downloaded again in full.
// 5 (2026-11-03): rubrics carry tagIds, the competencies the whole rubric scores. A schema 4 copy is still used.
// 6 (2026-11-10): assessments carry created_at, when the piece was made, which orders same-date work (calc.js
// _sameDatePieceOrder). No older copy is used as it is: the server answers "not modified" for a class that has
// not changed, so an older copy would never get the times. Each class is downloaded in full once instead.
// 7 (2026-12-16): nothing new in the copy. Each class is downloaded in full once, so the load reaches the sends of
// a report layout and term ratings only this device has (shared/student-records-sync.js; "not modified" skips them).
export var _BUNDLE_SCHEMA = 7;
/* Whose settings a saved copy holds. 1 (2026-11-10): every class setting in
   it was taken from the server when it was saved, the calculation method
   and decay weight included. A copy saved before that kept this device's
   own method and weight whatever the server held, and the server answers
   "not modified" for a class that has not changed since, so such a copy
   would go on grading with them. It is still shown at once, but not taken
   as the server's: the class is downloaded in full once (_loadSavedCopy). */
export var _SAVED_SETTINGS = 1;
export var _SAVED_COPY_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
/** @type {Record<string, any>} */
export var _classFresh = {}; // cid → the server confirmed or replaced this copy since it was shown
/** @type {Record<string, boolean>} */
export var _dirtyMarked = {}; // cid → the saved copy has been flagged as holding local edits

export function _cacheFirstEnabled() {
  if (window.__FV_CACHE_FIRST === false) return false;
  return typeof FV_CACHE_FIRST === 'undefined' || !!FV_CACHE_FIRST;
}

/** @param {string} cid */
export function _classMeta(cid) {
  return _readCopy('bundle-meta', cid, null);
}

/* A class's saved copy with a part this device could not save (the browser's
   storage was full): cid → the keys that failed. Such a copy is never
   opened from, because it reads as a class with nothing in that part: on
   Nov 18 2026 a phone whose scores would not fit reopened History 12 after
   Safari reloaded the page with every Missing mark and no scores, so every
   student read IE 0%, and the server answered "not modified" to the copy's
   version, so it stayed that way. Its record (gb-bundle-meta) is made
   unopenable instead, and the class is downloaded in full the next time it opens. */
/** @type {Record<string, Set<string>>} */
export var _copyKeysUnsaved = {};
/** @param {unknown} key */
export function _classOfCopyKey(key) {
  if (typeof key !== 'string' || key.indexOf('gb-') !== 0 || key.indexOf('gb-bundle-meta-') === 0) return null;
  var m = key.match(/-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return m ? m[1] : null;
}
/** @param {string} key */
export function _copyKeyUnsaved(key) {
  var cid = _classOfCopyKey(key);
  if (!cid) return;
  (_copyKeysUnsaved[cid] || (_copyKeysUnsaved[cid] = new Set())).add(key);
  _makeClassUnopenable(cid);
}
/** @param {string} key */
export function _copyKeySaved(key) {
  var cid = _classOfCopyKey(key);
  if (!cid || !_copyKeysUnsaved[cid]) return;
  _copyKeysUnsaved[cid].delete(key);
  if (!_copyKeysUnsaved[cid].size) delete _copyKeysUnsaved[cid];
}
/** @param {string} cid */
export function _dropClassMeta(cid) {
  try {
    ClassCopies.remove('bundle-meta', cid);
  } catch (e) {
    /* storage unreadable: there is no copy to open from either */
  }
}

/* A class whose copy must not be opened from: its record loses its owner and version, so _savedCopyUsable says no and
   the server is never asked "not modified" for it, but keeps what only this device knows (noSendUp, the lock a
   discarded save leaves; dirty; when it was last opened). The record is shorter than before, so a full storage takes
   it; if it will not, the record goes. Written past _safeLSSet: making room must not make room again. */
/** @param {string} cid @param {Record<string, unknown>} [patch] */
export function _makeClassUnopenable(cid, patch) {
  var meta = _classMeta(cid);
  if (!meta && !patch) return;
  meta = Object.assign({}, meta, patch);
  delete meta.owner;
  delete meta.version;
  delete meta.store; // the cache's copy of the class is then never opened from (its records are swept)
  if (!ClassCopies.trySet('bundle-meta', cid, JSON.stringify(meta))) _dropClassMeta(cid);
}
// The cache dropped a class (a write refused, the database lost, a newer copy in another tab): it downloads next time.
ClassCopies.onDrop(function (cid) {
  _makeClassUnopenable(cid);
});

/**
 * @param {string} cid
 * @param {Record<string, unknown>} patch
 */
export function _saveClassMeta(cid, patch) {
  var meta = Object.assign({}, _classMeta(cid) || {}, patch);
  // An incomplete copy keeps a record it is never opened from.
  if (_copyKeysUnsaved[cid]) {
    _makeClassUnopenable(cid, patch);
    return meta;
  }
  _saveCopy('bundle-meta', cid, JSON.stringify(meta));
  return meta;
}

/* A saved copy is used only for the teacher who saved it, in the shape this
   code reads, and within 14 days of last being opened. */
/** @param {string} cid */
export function _savedCopyUsable(cid) {
  var meta = _classMeta(cid);
  const cached = ClassCopies.cached(cid);
  // A class kept in the cache is usable only if its stamp and every part are whole (ClassCopies.usable); its owner
  // and version are inside `store`, and a record with a top-level one is an older build's, which the cache never trusts.
  if (cached ? !meta || !ClassCopies.usable(cid, _teacherId) : !meta || !meta.owner || meta.owner !== _teacherId) {
    return false;
  }
  // Only a copy this code saved (see _BUNDLE_SCHEMA). An older one stays in
  // the browser: it is what shows if the download fails, and what is kept
  // while writes wait to be sent (_initClassData).
  if (meta.schema !== _BUNDLE_SCHEMA) return false;
  if (Date.now() - (meta.lastOpenedAt || meta.savedAt || 0) > _SAVED_COPY_MAX_AGE_MS) return false;
  return cached || _hasLocalCopy(cid);
}

/* The copy becomes the server baseline only when it holds no local edits:
   with edits it isn't what the server has, and diffing against it would
   hide them. Without a baseline (or a version) the check downloads the
   class again instead of answering "not modified". */
/** @param {string} cid */
export function _loadSavedCopy(cid) {
  var meta = _classMeta(cid) || {};
  _loadCourseFromLS(cid);
  _cache.categories[cid] = _readCopy('categories', cid, []);
  if (meta.dirty || meta.settings !== _SAVED_SETTINGS) return;
  Object.keys(_SERVER_STATE_FIELDS).forEach(function (field) {
    if (_cache[field][cid] !== undefined) _rememberServerState(field, cid, _cache[field][cid]);
  });
  const version = meta.store ? meta.store.version : meta.version;
  if (version != null) _classVersion[cid] = Number(version);
}

/** @param {string} cid */
export function _markSavedCopyDirty(cid) {
  if (_dirtyMarked[cid] && (_classMeta(cid) || { dirty: true }).dirty) return; // or another tab's download cleared it
  _dirtyMarked[cid] = true;
  if (_classMeta(cid)) _saveClassMeta(cid, { dirty: true });
}

/* Ask the server whether the class on screen changed. Editing waits for the
   answer (usually 100-200 ms) so nothing is typed into data another device
   has replaced; after 3 seconds, or offline, it unlocks anyway and the
   saved copy stays on screen. The "Checking for updates…" note (after
   400 ms) stays until the answer comes, not just while editing is locked:
   when it went at 3 seconds, a class switch showed a score saved on the
   phone as blank for several more seconds, then changed with no word. It
   goes after 30 seconds at most, so a check stuck behind unsent changes
   (offline) doesn't leave it up. */
/** @param {string} cid */
export function _startClassCheck(cid) {
  _classFresh[cid] = false;
  // Only the class on screen holds the page while it is checked; another
  // class checked in the background (preloadClasses) leaves the page alone.
  var offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || cid !== getActiveCourse();
  if (!offline) setPageLock('checking', true);
  var body = typeof document !== 'undefined' ? document.body : null;
  var answered = false;
  function hideNote() {
    if (body && body.classList) body.classList.remove('fv-checking-slow');
  }
  var noteTimer = setTimeout(function () {
    if (!answered && !offline && body && body.classList) body.classList.add('fv-checking-slow');
  }, 400);
  var noteCap = setTimeout(hideNote, 30000);
  var unlocked = false;
  function unlock() {
    if (unlocked || offline) return;
    unlocked = true;
    setPageLock('checking', false);
  }
  var timer = setTimeout(unlock, 3000);
  return _handleExternalCourseUpdate(cid, 'gradebook').finally(function () {
    answered = true;
    clearTimeout(timer);
    clearTimeout(noteTimer);
    clearTimeout(noteCap);
    hideNote();
    unlock();
  });
}

/* Print and export use the server's current data: wait for the check, and
   report whether the class is known to be current. */
/** @param {string} cid */
export function ensureClassFresh(cid) {
  if (!cid || !_useSupabase || !_classBundleEnabled() || _classFresh[cid]) return Promise.resolve(true);
  return _handleExternalCourseUpdate(cid, 'gradebook').then(function () {
    return !!_classFresh[cid];
  });
}

/* Page locks. "switching" covers a class loading with nothing to show yet
   (the old class stays on screen); "checking" covers a saved copy waiting
   for the server's answer. While either holds, #main is inert, which blocks
   the keyboard as well as the mouse. */
/** @type {Record<string, number>} */
export var _pageLocks = { switching: 0, checking: 0 };
/**
 * @param {string} kind
 * @param {unknown} on
 */
export function setPageLock(kind, on) {
  _pageLocks[kind] = Math.max(0, (_pageLocks[kind] || 0) + (on ? 1 : -1));
  var body = typeof document !== 'undefined' ? document.body : null;
  if (!body || !body.classList) return;
  var cls = kind === 'switching' ? 'fv-switching-course' : 'fv-checking-class';
  if (_pageLocks[kind] > 0) body.classList.add(cls);
  else body.classList.remove(cls);
  var locked = _pageLocks.switching > 0 || _pageLocks.checking > 0;
  if (body.setAttribute) {
    if (locked) body.setAttribute('aria-busy', 'true');
    else body.removeAttribute('aria-busy');
  }
  var main = document.getElementById && document.getElementById('main');
  if (main) main.inert = locked;
}

/* Term ratings from the server, merged into this device's copy. The server's
   fields win; the nine "dims" the old questionnaire rated were never stored
   on the server and nothing reads them: they are dropped (dead-leftovers.js).
   The six habits and the approval are on the server since Oct 28 2026; the
   reporting basis and the IE deadline since Oct 31 2026, and what an
   approved comment was built from (draft_meta) after it (a server without
   those columns sends none, and this device's copy is kept). A
   rating this device has and the server doesn't was written while saves
   never reached the server (term ids read as NaN until Oct 2026): it is sent
   now, once. */
/**
 * @param {string} cid
 * @param {B20BundleTermRating[]} rows
 */
export function _applyBundleTermRatings(cid, rows) {
  var local = _cloneValue(getTermRatings(cid) || {}) || {};
  /** @type {Record<string, boolean>} */
  var onServer = {};
  var withdrawn = /** @type {Record<string, boolean>} */ (_withdrawnIds(cid));
  Object.keys(withdrawn).forEach(function (sid) {
    delete local[sid];
  });
  rows.forEach(function (r) {
    if (!r || !r.enrollment_id || !r.term || withdrawn[r.enrollment_id]) return;
    var termId = 'term-' + r.term;
    onServer[r.enrollment_id + '|' + termId] = true;
    if (!local[r.enrollment_id]) local[r.enrollment_id] = {};
    var prev = local[r.enrollment_id][termId] || {};
    local[r.enrollment_id][termId] = Object.assign({}, prev, {
      narrative: r.narrative_html || '',
      habits: r.habits && typeof r.habits === 'object' ? r.habits : {},
      approvedAt: r.approved_at || null,
      reportingBasis: 'reporting_basis' in r ? r.reporting_basis || 'grade' : prev.reportingBasis || 'grade',
      ieDeadline:
        'ie_deadline' in r ? (r.ie_deadline ? String(r.ie_deadline).slice(0, 10) : null) : prev.ieDeadline || null,
      draftMeta:
        'draft_meta' in r
          ? r.draft_meta && typeof r.draft_meta === 'object'
            ? r.draft_meta
            : null
          : prev.draftMeta || null,
      workHabits: r.work_habits_rating || 0,
      participation: r.participation_rating || 0,
      socialTraits: r.social_traits || [],
      strengths: r.strength_tags || [],
      growthAreas: r.growth_tags || [],
      mentionAssessments: r.mention_assessments || [],
      mentionObs: r.mention_observations || [],
      created: r.created_at || prev.created,
      modified: r.updated_at || prev.modified,
    });
  });
  _persistLoadedField(cid, 'termRatings', DeadLeftovers.withoutOldRatings(local));

  if (!_writesEnabled() || !window.v2 || typeof window.v2.saveTermRating !== 'function') return;
  _sendTermRatingsServerLacks(local, onServer);
}

/* The grading scale and category weights saved on the server replace this
   device's. One only this device has was saved before the server stored
   them, so it is sent up rather than dropped: a reset elsewhere saves the
   default scale, never null, so a null on the server always means "never
   saved". get_class_bundle's course_config carries only the scale and the
   weights; the reporting terms come on the course row (gradebook.course),
   so each field is read from course_config, else the course row. Reading
   course_config alone lost a class's terms on every fresh sign-in. */
/** @type {Record<string, string>} */
export var _COURSE_CONFIG_COLUMNS = {
  gradingScale: 'grading_scale',
  categoryWeights: 'category_weights',
  reportingTerms: 'reporting_terms',
};

/* What this device has changed on a class's row and the server has not
   yet taken: the patches of its queued update_course writes, later over
   earlier. A load lays them back over the server's row, so a change made
   here is never shown undone by a load that ran before it was sent. Only
   writes that say they carry what the teacher changed and nothing else
   (FV_SETTINGS_CHANGED_ONLY): not a whole copy an earlier build queued, and
   not the student page's two settings, which have their own rules. */
/**
 * @param {string} cid
 * @returns {B20ServerRow}
 */
export function _unsentCourseChanges(cid) {
  return (cid && _unsentCourseChangesByClass()[cid]) || {};
}
// The same for every class at once: cid → patch.
export function _unsentCourseChangesByClass() {
  /** @type {Record<string, B20ServerRow>} */
  var byClass = {};
  var q = typeof window !== 'undefined' ? window.v2Queue : null;
  if (!q || typeof q.queued !== 'function') return byClass;
  /** @type {B20QueuedEntry[]} */
  var entries;
  try {
    entries = q.queued('update_course') || [];
  } catch (e) {
    return byClass;
  }
  entries.forEach(function (entry) {
    var p = (entry && entry.payload) || {};
    if (!p.p_course_id || !_plainObject(p.p_patch) || !p.p_patch[FV_SETTINGS_CHANGED_ONLY]) return;
    var out = byClass[p.p_course_id] || (byClass[p.p_course_id] = {});
    Object.keys(p.p_patch).forEach(function (col) {
      // Only the server's word turns the student page on or sets Return Grades.
      if (col === FV_SETTINGS_CHANGED_ONLY || col === 'student_page_enabled' || col === 'return_grades') return;
      out[col] = p.p_patch[col];
    });
  });
  return byClass;
}

/* Has this class's row never been updated since it was made? True only
   when the server says so itself: both times there, and the same. */
/** @param {B20ServerRow} row */
export function _courseRowNeverUpdated(row) {
  return (
    _plainObject(row) &&
    typeof row.created_at === 'string' &&
    !!row.created_at &&
    typeof row.updated_at === 'string' &&
    row.updated_at === row.created_at
  );
}

// Does a settings save from an older build still wait in the outbox for this class?
/** @param {string} cid */
export function _oldSettingsSaveWaits(cid) {
  var q = typeof window !== 'undefined' ? window.v2Queue : null;
  if (!cid || !q || typeof q.queued !== 'function') return false;
  try {
    return (q.queued('update_course') || []).some(function (/** @type {B20QueuedEntry | null} */ entry) {
      var p = (entry && entry.payload) || {};
      return p.p_course_id === cid && _isOldSettingsPatch(p.p_patch);
    });
  } catch (e) {
    return false;
  }
}

// What updateCourse counts its edits under (_localWrites): the class's own row.
export var _COURSE_ROW_FIELD = 'courseRow';
/* The class's own row into the class list (COURSES), as list_teacher_courses
   fills it when the app opens (_canonicalCoursesToBlob). A class load used
   to leave these as they were, so a grading style, late work policy, name
   or method changed on another device showed only after the app was closed
   and opened again. */
/**
 * @param {string} cid
 * @param {B20ServerRow} courseRow
 */
export function _applyBundleCourseRow(cid, courseRow) {
  if (!_plainObject(courseRow) || !COURSES || !COURSES[cid]) return;
  // Changed here while this load was on its way (updateCourse): the row is
  // from before that change, so it is left and the load runs again.
  if (_refreshMustSkip(cid, _COURSE_ROW_FIELD)) return;
  var row = Object.assign({}, courseRow, _unsentCourseChanges(cid));
  var course = COURSES[cid];
  var before = JSON.stringify(course);
  if ('name' in row) course.name = row.name || 'Untitled Class';
  if ('description' in row) course.description = row.description || '';
  if ('grade_level' in row) course.gradeLevel = row.grade_level || '';
  if ('color' in row) course.color = row.color || '';
  if ('grading_system' in row) course.gradingSystem = row.grading_system || null;
  if ('calc_method' in row) course.calcMethod = row.calc_method || null;
  if ('decay_weight' in row) course.decayWeight = row.decay_weight;
  if ('timezone' in row) course.timezone = row.timezone || null;
  if ('late_work_policy' in row) course.lateWorkPolicy = row.late_work_policy || null;
  if ('block' in row) course.block = row.block || '';
  if (JSON.stringify(course) !== before) saveCourses(COURSES);
}

/* The class's settings from the server replace this device's copy: the
   server's is the one true copy, and this one a working cache. Every
   setting the course row carries is taken from it, the calculation method
   and decay weight included: those two used to stay as this device last
   had them, so it went on grading with its own (shared/calc.js reads the
   settings copy first) and put them back on the server with its next save.
   A change this device has queued and not yet sent is laid over the row
   first (_unsentCourseChanges); one made while the load runs is kept by
   _persistLoadedField, and the load runs again. */
/**
 * @param {string} cid
 * @param {B20ServerRow | null | undefined} row
 * @param {B20ServerRow} courseRow
 */
export function _applyBundleCourseConfig(cid, row, courseRow) {
  // Cards Work Until is the student cards' own (getCardsWorkUntil), never a setting this device sends up.
  _noteCardsWorkUntil(cid, courseRow);
  // Send Work, the server's (S5-W1): read from here, never sent from here.
  _noteCourseSendWork(cid, courseRow);
  // Reflect on Feedback and Show My Learning, the same (S10-W1).
  _noteCourseFeedbackOptions(cid, courseRow);
  if (!row || typeof row !== 'object') return;
  var config = Object.assign({}, getCourseConfig(cid) || {});
  /** @type {B20ServerRow} */
  var missing = {};
  var hasCourseRow = !!courseRow && typeof courseRow === 'object';
  var unsent = _unsentCourseChanges(cid);
  var serverRow = courseRow; // as the server sent it, before this device's unsent changes
  if (hasCourseRow) courseRow = Object.assign({}, courseRow, unsent);
  // A setting only this device has is sent up, unless a save of this
  // class's settings was discarded (or an older one still waits to be
  // weighed): then nothing of that save may reach the server, and the
  // server's "never set" stands here too.
  var sendUp = !(_classMeta(cid) || {}).noSendUp && !_oldSettingsSaveWaits(cid);
  Object.keys(_COURSE_CONFIG_COLUMNS).forEach(function (field) {
    var column = _COURSE_CONFIG_COLUMNS[field];
    var onServer = column in unsent ? unsent[column] : row[column];
    if (onServer == null && hasCourseRow) onServer = courseRow[column];
    if (onServer && typeof onServer === 'object') config[field] = _cloneValue(onServer);
    else if (config[field] != null) {
      if (sendUp) missing[column] = config[field];
      else delete config[field];
    }
  });
  // The calculation method and decay weight come on the course row. The
  // server never holds null for the method; a null weight is the default.
  //
  // One case keeps this device's instead and sends it up, once: the row
  // has never been updated since it was made (updated_at is created_at).
  // Then no computer has ever changed a setting of this class on the
  // server, so a method this device holds that differs from the row's is
  // not an old copy of something changed elsewhere: it is one the server
  // never got. That is a class restored from a backup by the build before
  // this fix, which sent the server Average 65% whatever the backup's
  // settings said (shared/backup-restore.js restoredCourse) and counted on
  // the next settings save to put it right. Any update of the row since
  // (by any computer, of any setting) ends this: the server's then wins.
  var neverUpdated = _courseRowNeverUpdated(serverRow) && sendUp;
  if (hasCourseRow && 'calc_method' in courseRow) {
    var rowMethod = typeof courseRow.calc_method === 'string' && courseRow.calc_method ? courseRow.calc_method : null;
    if (neverUpdated && typeof config.calcMethod === 'string' && config.calcMethod && config.calcMethod !== rowMethod) {
      missing.calc_method = config.calcMethod;
    } else if (rowMethod) config.calcMethod = rowMethod;
    else delete config.calcMethod;
  }
  if (hasCourseRow && 'decay_weight' in courseRow) {
    var rowDecay =
      courseRow.decay_weight != null && isFinite(Number(courseRow.decay_weight))
        ? Number(courseRow.decay_weight)
        : null;
    var myDecay =
      config.decayWeight != null && isFinite(Number(config.decayWeight)) ? Number(config.decayWeight) : null;
    if (neverUpdated && myDecay != null && myDecay !== rowDecay) missing.decay_weight = myDecay;
    else if (rowDecay != null) config.decayWeight = rowDecay;
    else delete config.decayWeight;
  }
  // "Round to a whole %" comes on the course row. Null there means the class
  // never chose, so it follows its grade level.
  if (courseRow && typeof courseRow === 'object' && 'round_percent' in courseRow) {
    if (typeof courseRow.round_percent === 'boolean') config.roundPercent = courseRow.round_percent;
    else if (typeof config.roundPercent === 'boolean') {
      if (sendUp) missing.round_percent = config.roundPercent;
      else delete config.roundPercent;
    }
  }
  // "Count Only the Most Recent N" comes on the course row too. Null there is
  // All Scores, a choice, so the server's value always wins.
  if (courseRow && typeof courseRow === 'object' && 'recent_score_limit' in courseRow) {
    if (Number(courseRow.recent_score_limit) >= 1) config.recentScoreLimit = Number(courseRow.recent_score_limit);
    else delete config.recentScoreLimit;
  }
  // Rubric Levels (level_order) comes on the course row. The server never
  // holds null there, so its value always wins; a bundle from before the
  // column reads as Extending first.
  if (courseRow && typeof courseRow === 'object' && 'level_order' in courseRow) {
    config.levelOrder = courseRow.level_order === 'asc' ? 'asc' : 'desc';
  }
  // Folders Count as One comes on the course row. The server never holds
  // null there; a bundle from before the column reads as on.
  if (courseRow && typeof courseRow === 'object' && 'folders_count_as_one' in courseRow) {
    if (courseRow.folders_count_as_one === false) config.foldersCountAsOne = false;
    else delete config.foldersCountAsOne;
  }
  // Each Course Counts Equally, the same way; a bundle from before the
  // column reads as off.
  if (courseRow && typeof courseRow === 'object' && 'courses_count_equally' in courseRow) {
    if (courseRow.courses_count_equally === true) config.coursesCountEqually = true;
    else delete config.coursesCountEqually;
  }
  // The student page's build switch and Return Grades come on the course row
  // (migrations/2026110902_grade_return.sql). The server never holds null
  // for the switch; a bundle from before the column reads as off. Return
  // Grades is 'on_return', 'on_save' or null for no choice made: the key is
  // always written, null included, so a class whose settings came from the
  // server can be told from one whose saved copy is from before the column
  // (saveCourseConfig sends Return Grades only when it knows it).
  var hasSwitch = !!courseRow && typeof courseRow === 'object' && 'student_page_enabled' in courseRow;
  if (hasSwitch) {
    if (courseRow.student_page_enabled === true) config.student_page_enabled = true;
    else delete config.student_page_enabled;
  }
  if (courseRow && typeof courseRow === 'object' && 'return_grades' in courseRow) {
    var returnChoice = courseRow.return_grades;
    config.return_grades = returnChoice === 'on_return' || returnChoice === 'on_save' ? returnChoice : null;
  }
  _persistLoadedField(cid, 'courseConfigs', config);
  // The server's word on the switch, kept apart from the settings object
  // (_serverSaysStudentPage). Only when these settings were taken: a load
  // that left them alone for a newer change here is run again.
  if (hasSwitch && _cache.courseConfigs[cid] === config) {
    _setServerStudentPage(cid, courseRow.student_page_enabled === true);
  }
  // The server's settings are this device's now: the lock a discarded save
  // left comes off.
  if (_cache.courseConfigs[cid] === config && (_classMeta(cid) || {}).noSendUp) {
    _saveClassMeta(cid, { noSendUp: false });
  }

  if (!Object.keys(missing).length || !_writesEnabled() || !_isUuid(cid)) return;
  missing[FV_SETTINGS_CHANGED_ONLY] = true;
  noteDeviceOnlyLoad('K settings');
  _trackPendingSync(
    _writeRpc('update_course', { p_course_id: cid, p_patch: missing }).then(
      function (/** @type {B20WriteResult} */ res) {
        if (res.error) console.warn('update_course (course config upload) failed:', res.error);
      },
    ),
  );
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _classBundleEnabled,
  _bundleCells,
  _bundleRubricChecks,
  _bundleRubricPrints,
  _bundleToCache,
  _BUNDLE_SCHEMA,
  _SAVED_SETTINGS,
  _SAVED_COPY_MAX_AGE_MS,
  _cacheFirstEnabled,
  _classMeta,
  _classOfCopyKey,
  _copyKeyUnsaved,
  _copyKeySaved,
  _dropClassMeta,
  _makeClassUnopenable,
  _saveClassMeta,
  _savedCopyUsable,
  _loadSavedCopy,
  _markSavedCopyDirty,
  _startClassCheck,
  ensureClassFresh,
  _pageLocks,
  setPageLock,
  _COURSE_CONFIG_COLUMNS,
  _unsentCourseChanges,
  _unsentCourseChangesByClass,
  _courseRowNeverUpdated,
  _oldSettingsSaveWaits,
  _COURSE_ROW_FIELD,
  _applyBundleCourseRow,
  _applyBundleCourseConfig,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _classBundleMissing: { get: () => _classBundleMissing, set: value => (_classBundleMissing = value) },
  _classVersion: { get: () => _classVersion, set: value => (_classVersion = value), configurable: true },
  _classFresh: { get: () => _classFresh, set: value => (_classFresh = value), configurable: true },
  _dirtyMarked: { get: () => _dirtyMarked, set: value => (_dirtyMarked = value), configurable: true },
  _copyKeysUnsaved: { get: () => _copyKeysUnsaved, set: value => (_copyKeysUnsaved = value), configurable: true },
  _applyBundleTermRatings: {
    get: () => _applyBundleTermRatings,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_applyBundleTermRatings = value),
    configurable: true,
  },
});
