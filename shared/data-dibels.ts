// @ts-check
/* data-dibels.js — DIBELS functions. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

// A list_course_dibels row: the window and the student's piece, then the counts by their server names.
interface DibelsRow {
  period: string;
  enrollment_id: string;
  assessment_id: string;
  [field: string]: unknown;
}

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

export function _dibelsCount(v: unknown) {
  if (v === '' || v == null) return null;
  var n = Math.floor(Number(v));
  return isFinite(n) && n >= 0 ? n : null;
}
export function getDibelsScores(cid: string) {
  if (_cache.dibels[cid] !== undefined) return _cache.dibels[cid];
  var stored = _readCopy('dibels', cid, {});
  _cache.dibels[cid] = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return _cache.dibels[cid];
}
/* One window's four numbers (nulls where not entered), or null when none. */
export function getDibelsScore(cid: string, sid: string, aid: string, period: string) {
  var row = (getDibelsScores(cid)[sid + ':' + aid] || {})[period];
  return row ? Object.assign({}, row) : null;
}
/* Saves one window's numbers; blanks are null, all blank clears the window. */
export function saveDibelsScore(
  cid: string,
  sid: string,
  aid: string,
  period: string,
  values: Record<string, unknown> | null | undefined,
) {
  if (!cid || !sid || !aid || DIBELS_PERIODS.indexOf(period) < 0) return false;
  var row: Record<string, number | null> = {};
  var any = false;
  _DIBELS_FIELDS.forEach(function (f) {
    row[f[0]] = _dibelsCount(values && values[f[0]]);
    if (row[f[0]] != null) any = true;
  });
  var all = getDibelsScores(cid);
  var key = sid + ':' + aid;
  var prev = (all[key] || {})[period] || null;
  var same =
    prev &&
    _DIBELS_FIELDS.every(function (f) {
      return prev[f[0]] === row[f[0]];
    });
  if ((!any && !prev) || (any && same)) return true;
  if (!all[key]) all[key] = {};
  if (any) all[key][period] = row;
  else delete all[key][period];
  if (!Object.keys(all[key]).length) delete all[key];
  var lsOk = _saveCourseField('dibels', cid, all);
  if (_writesEnabled() && _isSendableId(sid) && _isSendableId(aid)) {
    var params: Record<string, unknown> = {
      p_enrollment_id: sid,
      p_assessment_id: aid,
      p_period: period,
    };
    _DIBELS_FIELDS.forEach(function (f) {
      params['p_' + f[1]] = row[f[0]];
    });
    _trackPendingSync(
      _writeRpc('upsert_dibels_score', params).then(function (res: B20WriteResult) {
        if (res && res.error) _reportScoreWriteFailure('upsert_dibels_score', res.error);
      }),
    );
  }
  return lsOk;
}
/* The class's saved DIBELS scores from the server, laid over this device's
   copy. Read when a page that shows them opens, so a class still loads in
   one request. Resolves true when it changed anything here. */
export async function loadDibelsScores(cid: string) {
  if (!_useSupabase || !_isUuid(cid)) return false;
  var sb = getSupabase();
  if (!sb) return false;
  if (_signInWait) await _signInWait; // not asked before start-up's re-check has passed
  try {
    var res = await sb.rpc('list_course_dibels', { p_course_id: cid });
    if (!res || res.error) return false;
    var rows = (Array.isArray(res.data) ? res.data : []) as DibelsRow[];
    var next: Record<string, Record<string, Record<string, number | null>>> = {};
    rows.forEach(function (r) {
      if (!r || DIBELS_PERIODS.indexOf(r.period) < 0) return;
      var key = r.enrollment_id + ':' + r.assessment_id;
      if (!next[key]) next[key] = {};
      var row: Record<string, number | null> = {};
      _DIBELS_FIELDS.forEach(function (f) {
        row[f[0]] = _dibelsCount(r[f[1]]);
      });
      next[key][r.period] = row;
    });
    if (JSON.stringify(next) === JSON.stringify(getDibelsScores(cid))) return false;
    _persistLoadedField(cid, 'dibels', next);
    return true;
  } catch (e) {
    console.warn('list_course_dibels failed for ' + cid + ':', e);
    return false;
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { DIBELS_PERIODS, _DIBELS_FIELDS, loadDibelsScores });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getDibelsScores: { get: () => getDibelsScores, set: value => (getDibelsScores = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getDibelsScore: { get: () => getDibelsScore, set: value => (getDibelsScore = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  saveDibelsScore: { get: () => saveDibelsScore, set: value => (saveDibelsScore = value), configurable: true },
});
