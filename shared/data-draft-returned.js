// @ts-check
/* data-draft-returned.js — Draft and Returned (S0-F2). Moved from shared/data.js
   on 2026-12-03 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */
import { bumpGradeData } from './calc.js';
import { ClassCopies } from './class-copies.js';
/* Whether the server has said this class's student page is on. Kept apart
   from the class's settings object, which backups, Duplicate Class and any
   caller of saveCourseConfig can copy: the class's saved-copy record
   (gb-bundle-meta-<cid>) holds it, written only when the class's row comes
   from the server and when the server answers a change of the switch. */
/** @param {string} cid */
export function _serverSaysStudentPage(cid) {
  if (!cid) return false;
  if (_serverStudentPage[cid] === undefined) {
    _serverStudentPage[cid] = (_classMeta(cid) || {}).studentPage === true;
  }
  return _serverStudentPage[cid];
}
/** @param {string} cid @param {boolean | undefined} on */
export function _setServerStudentPage(cid, on) {
  if (!cid) return;
  _serverStudentPage[cid] = on === true;
  if ((_classMeta(cid) || {}).studentPage !== (on === true)) _saveClassMeta(cid, { studentPage: on === true });
  delete _returnedSets[cid];
}

/* The class's two settings, as the rule reads them: { student_page,
   return_grades }. return_grades is 'on_return' (When I Return Them),
   'on_save' (As Soon As I Save) or null for no choice made, which works as
   on_save. `saved` reads them from a copy of the class's settings in place
   of the ones in the cache. For a signed-in teacher the switch is on only
   when the server has said so as well. */
/** @param {string} cid @param {Record<string, unknown> | null} [saved] */
export function getReturnSettings(cid, saved) {
  var cfg = saved || getCourseConfig(cid) || {};
  var choice = cfg.return_grades;
  return {
    student_page: cfg.student_page_enabled === true && (!_writesEnabled() || _serverSaysStudentPage(cid)),
    return_grades: choice === 'on_return' || choice === 'on_save' ? choice : null,
  };
}
// True when rows are kept for the class: the switch alone, nothing else read.
/** @param {string} cid */
export function _gradesKept(cid) {
  return (
    (getCourseConfig(cid) || {}).student_page_enabled === true && (!_writesEnabled() || _serverSaysStudentPage(cid))
  );
}
/* True when the class's rows are read from the server: a signed-in
   teacher's class, with its server id, whose student page is on. Every
   call this build adds for a class asks this first, so a class with the
   switch off is sent nothing new. */
/** @param {string} cid */
export function _serverKeepsRows(cid) {
  return _useSupabase && _writesEnabled() && _isUuid(cid) && _gradesKept(cid);
}
/* The rule failed. The save it followed is done; the failure goes to the
   error channel, never to the teacher (no banner, no toast). */
/** @param {string} doing @param {unknown} e */
export function _gradeStateFailed(doing, e) {
  console.error('Draft and Returned: ' + doing + ' failed.', e);
  try {
    if (window.Sentry && typeof window.Sentry.captureException === 'function') window.Sentry.captureException(e);
  } catch (ignored) {
    /* reporting is best effort */
  }
}

/* The build switch, from the console (Class Settings turns it with its
   hidden Student Page switch, teacher/cm-student-page.js):
     setStudentPageSwitch(getActiveCourse(), true)             on
     setStudentPageSwitch(getActiveCourse(), true, 'on_save')  on, As Soon As I Save
     setStudentPageSwitch(getActiveCourse(), false)            off again
   A class kept on this device (Demo Mode): done at once, and answers true.
   Turned on with no choice given it keeps its choice, or starts on When I
   Return Them. Turning it off returns every waiting draft.
   A signed-in teacher's class: answers saveReturnSettings' promise. Turned
   on, it keeps the choice the server holds for it, unless one is given. */
/** @param {string} cid @param {boolean} on @param {import('../types/strict/L2-19').ReturnChoice} [returnGrades] */
export function setStudentPageSwitch(cid, on, returnGrades) {
  if (!cid) return false;
  var chosen = returnGrades === 'on_return' || returnGrades === 'on_save';
  if (_writesEnabled()) {
    /** @type {import('../types/strict/L2-19').ReturnPatch} */
    var change = { student_page_enabled: !!on };
    if (on && chosen) change.return_grades = returnGrades;
    return saveReturnSettings(cid, change);
  }
  var cfg = Object.assign({}, getCourseConfig(cid));
  if (on) {
    cfg.student_page_enabled = true;
    if (chosen) cfg.return_grades = returnGrades;
    else if (cfg.return_grades !== 'on_save') cfg.return_grades = 'on_return';
  } else delete cfg.student_page_enabled;
  saveCourseConfig(cid, cfg);
  return true;
}

/* saveCourseConfig, for a signed-in teacher: the settings to save, with the
   two that are not this function's to change put back as the class holds
   them (the saved copy; a caller may have changed the cached object in
   place). A class the server does not have yet (one being made on this
   device) keeps the Return Grades choice it is handed, which goes up when
   the class does, and never the switch. Never throws. */
/** @param {string} cid @param {Record<string, unknown>} obj */
export function _keepReturnSettings(cid, obj) {
  try {
    if (!obj || typeof obj !== 'object') return obj;
    /** @param {object | null} o @param {string} key */
    var has = function (o, key) {
      return !!o && Object.prototype.hasOwnProperty.call(o, key);
    };
    var held = _readCopy('courseconfig', cid, null);
    if (!_plainObject(held)) held = null;
    var out = Object.assign({}, obj);
    if (held && held.student_page_enabled === true && _serverSaysStudentPage(cid)) out.student_page_enabled = true;
    else delete out.student_page_enabled;
    if (held || _isUuid(cid)) {
      if (has(held, 'return_grades')) out.return_grades = held.return_grades;
      else delete out.return_grades;
    }
    // The caller's own object when it already says the same.
    var same =
      has(out, 'student_page_enabled') === has(obj, 'student_page_enabled') &&
      out.student_page_enabled === obj.student_page_enabled &&
      has(out, 'return_grades') === has(obj, 'return_grades') &&
      out.return_grades === obj.return_grades;
    return same ? obj : out;
  } catch (e) {
    _gradeStateFailed('keeping the class settings as they are', e);
    return obj;
  }
}

/* An update_course on its way out: when its patch carries the switch or
   Return Grades beside any other setting, the two are taken out. Only a
   patch of nothing but them is a change of them (saveReturnSettings). This
   is what stops a write queued by an earlier build, or by a caller this
   file does not know, from carrying a device's old copy of them. */
/** @param {string} name @param {import('../types/strict/L2-19').UpdateCourseParams} params */
export function _onlyOwnReturnSettings(name, params) {
  if (name !== 'update_course' || !params || !_plainObject(params.p_patch)) return params;
  var patch = params.p_patch;
  var theirs = 'student_page_enabled' in patch || 'return_grades' in patch;
  var others = Object.keys(patch).some(function (k) {
    return k !== 'student_page_enabled' && k !== 'return_grades';
  });
  if (!theirs || !others) return params;
  var clean = Object.assign({}, patch);
  delete clean.student_page_enabled;
  delete clean.return_grades;
  return Object.assign({}, params, { p_patch: clean });
}

// A promise that is already settled, with its answer on it as `now`.
/** @param {unknown} answer */
export function _settledNow(answer) {
  var p = /** @type {Promise<any> & { now?: any }} */ (Promise.resolve(answer));
  p.now = answer;
  return p;
}
// Resolves true once nothing waits to be sent, false if `ms` pass first.
/** @param {number} ms */
export async function _unsentWritesGone(ms) {
  var until = Date.now() + ms;
  var q = window.v2Queue;
  while (_hasUnsentWrites()) {
    if (Date.now() >= until) return false;
    try {
      if (q && typeof q.flush === 'function') await q.flush();
    } catch (e) {
      /* the wait below tries again */
    }
    if (!_hasUnsentWrites()) return true;
    await new Promise(function (resolve) {
      setTimeout(resolve, 100);
    });
  }
  return true;
}
export function _isOffline() {
  return _supabaseDegraded || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

/* The one writer of a class's switch and Return Grades choice. `change` is
   { student_page_enabled?: boolean, return_grades?: 'on_return' | 'on_save'
   | null }: only what the action changes. Answers a promise of { ok }, or
   { ok: false, error } when the change could not be made, in which case
   nothing on this device has changed. A change made at once carries its
   answer as `.now` too, so a screen can redraw without waiting.

   - A class kept on this device (Demo Mode): saved at once.
   - A signed-in teacher's class, a change that starts it holding grades
     (the switch turned on; When I Return Them chosen while it is on): the
     server is asked first, directly, after every write this device still
     has to send has gone. Offline, with writes that will not go, or
     refused: not made. Made: the device changes, and the class and its
     rows are read again.
   - Any other change (As Soon As I Save or no choice; the switch off): made
     here at once, the waiting drafts returned here, and queued for the
     server, which returns them itself.
   What is sent is the changed key or keys and nothing else: never this
   device's copy of the other one. */
/** @param {string} cid @param {import('../types/strict/L2-19').ReturnPatch} [change] */
export function saveReturnSettings(cid, change) {
  change = change || {};
  var patch = {};
  if (change.student_page_enabled === true || change.student_page_enabled === false) {
    patch.student_page_enabled = change.student_page_enabled;
  }
  if (Object.prototype.hasOwnProperty.call(change, 'return_grades')) {
    patch.return_grades =
      change.return_grades === 'on_return' || change.return_grades === 'on_save' ? change.return_grades : null;
  }
  if (!cid || !Object.keys(patch).length) return _settledNow({ ok: false, error: { message: 'nothing to change' } });

  if (!_writesEnabled()) {
    var cfg = Object.assign({}, getCourseConfig(cid));
    if (patch.student_page_enabled === true) cfg.student_page_enabled = true;
    else if (patch.student_page_enabled === false) delete cfg.student_page_enabled;
    if ('return_grades' in patch) cfg.return_grades = patch.return_grades;
    saveCourseConfig(cid, cfg);
    return _settledNow({ ok: true });
  }

  // A class the server does not have yet cannot have its student page on,
  // and goes up with its Return Grades choice when it does.
  if (!_useSupabase || !_isUuid(cid)) {
    return _settledNow({ ok: false, error: { message: 'this class is not on the server yet' } });
  }
  var was = getReturnSettings(cid);
  var will = {
    student_page: 'student_page_enabled' in patch ? patch.student_page_enabled : was.student_page,
    return_grades: 'return_grades' in patch ? patch.return_grades : was.return_grades,
  };
  var turningOn = will.student_page && !was.student_page;
  if (turningOn || (GradeState.holds(will) && !GradeState.holds(was))) {
    // Not counted as a write still to send: it waits for those itself.
    return _startHolding(cid, patch, turningOn);
  }

  _applyReturnSettingsHere(cid, patch);
  _trackPendingSync(
    Promise.resolve(_writeRpc('update_course', { p_course_id: cid, p_patch: patch })).then(function (res) {
      if (res && res.error) {
        if (!res.error.handledSessionExpired) console.warn('update_course (Return Grades) failed:', res.error);
        // Refused, by the server or by an outbox with no room: this device
        // has stopped holding and the server has not. (The outbox's own
        // event says the same of a server's refusal, also after a reload.)
        _convergeOnServer(cid);
        return;
      }
      _refreshGradeReturnsSoon(cid);
    }),
  );
  return _settledNow({ ok: true });
}
/** @param {string} cid @param {import('../types/strict/L2-19').ReturnPatch} patch @param {boolean} turningOn */
export async function _startHolding(cid, patch, turningOn) {
  var asked = false;
  try {
    if (_isOffline()) return { ok: false, error: { message: 'offline' } };
    // A grade saved before this must not reach the server after it.
    if (!(await _unsentWritesGone(START_HOLDING_WAIT_MS))) {
      return { ok: false, error: { message: 'changes are still waiting to be sent' } };
    }
    if (_isOffline()) return { ok: false, error: { message: 'offline' } };
    /* From here the server may make the change whatever this device hears
       back: an answer can be lost on the way, or never come. So:
       - realtime's word of the change is not this page's own echo (the
         change is not made here yet): it has the class read;
       - an answer that is an error, or does not come in time, is not taken
         as "nothing happened": the class is read again from the server,
         settings and rows, and that read is retried until it works
         (_convergeOnServer). The device ends where the server is. */
    asked = true;
    _echoNeedsReload = true;
    var res = await _withTimeout(
      _callRpcWithAuthGuard(
        'update_course',
        _stampIdempotencyKey('update_course', { p_course_id: cid, p_patch: patch }),
        { suppressSessionExpiredModal: true },
      ),
      RETURN_SETTINGS_ASK_MS,
      'the change of the class’s setting',
    );
    if (!res || res.error) {
      _convergeOnServer(cid);
      return { ok: false, error: (res && res.error) || { message: 'no answer' } };
    }
    // getSupabase() gone or a Demo session answers with no error and no call.
    if (!_useSupabase || !_writesEnabled()) return { ok: false, error: { message: 'signed out' } };
    // The server holds the class's grades from here. So does this device.
    if (turningOn) _forgetGradeReturns(cid);
    _applyReturnSettingsHere(cid, patch);
    // The class again, whole: the server's own Return Grades choice (this
    // device's copy of it was not sent and may be old), then its rows.
    /** @type {Record<string, boolean>} */ (_gradeReturnsStale)[cid] = true;
    if (turningOn) delete _classVersion[cid];
    _handleExternalCourseUpdate(cid, 'gradebook');
    return { ok: true };
  } catch (e) {
    _gradeStateFailed('asking the server to hold the class’s grades', e);
    if (asked) _convergeOnServer(cid);
    return { ok: false, error: e };
  }
}
/* The change, on this device: the settings saved, the server's word on the
   switch kept, and every waiting draft returned if the class stopped
   holding. Nothing is sent. */
/** @param {string} cid @param {import('../types/strict/L2-19').ReturnPatch} patch */
export function _applyReturnSettingsHere(cid, patch) {
  var held = _returnSettingsBefore(cid);
  var cfg = Object.assign({}, getCourseConfig(cid));
  if (patch.student_page_enabled === true) cfg.student_page_enabled = true;
  else if (patch.student_page_enabled === false) delete cfg.student_page_enabled;
  if ('return_grades' in patch) cfg.return_grades = patch.return_grades;
  if ('student_page_enabled' in patch) _setServerStudentPage(cid, patch.student_page_enabled);
  _saveCourseField('courseConfigs', cid, cfg);
  _returnSettingsSaved(cid, held);
}

/* How many grades in the class wait as drafts: the number the screens ask
   about before a class stops holding them. Answers a promise of { count },
   null when it cannot be known (then the change is not offered). A class
   kept on this device counts its own rows, at once (`.now`). A signed-in
   teacher's class asks the server (course_draft_count), which counts every
   draft it would return: this device's rows leave out a withdrawn
   student's and one under Missing or Excused, and know nothing at all of a
   class it has not loaded this session. Writes still to be sent go first,
   so a draft made a moment ago is counted. */
/** @param {string} cid */
export function draftsWaitingToReturn(cid) {
  if (!_writesEnabled()) {
    var holds = !!cid && GradeState.holds(getReturnSettings(cid));
    return _settledNow({ count: holds ? GradeState.draftsWaiting(cid) : 0 });
  }
  if (!cid || !_useSupabase || !_isUuid(cid) || _isOffline()) return _settledNow({ count: null });
  return (async function () {
    try {
      if (!(await _unsentWritesGone(START_HOLDING_WAIT_MS)) || _isOffline()) return { count: null };
      var res = await _withTimeout(
        _callRpcWithAuthGuard('course_draft_count', { p_course_id: cid }, { suppressSessionExpiredModal: true }),
        RETURN_SETTINGS_ASK_MS,
        'the count of drafts',
      );
      var n = res && !res.error && res.data != null ? Number(res.data) : NaN;
      if (isFinite(n) && n >= 0) return { count: Math.floor(n) };
      // Asked, and no number came back: something is wrong between this
      // device and the server. The class is read again, as after any failed
      // ask, so what the screen shows next is the server's.
      _convergeOnServer(cid);
      return { count: null };
    } catch (e) {
      _convergeOnServer(cid);
      return { count: null };
    }
  })();
}

/* A write of Draft and Returned state or of the two settings was refused
   (by the server, or by an outbox with no room): what this device shows
   and what the server holds may now differ. The class is read again whole,
   its settings and its rows, and the read is retried like any failed class
   load until it works. If the class is not in memory its saved copy is
   marked so that the next time it opens it is downloaded, not trusted. */
/** @param {string | undefined} cid */
export function _convergeOnServer(cid) {
  try {
    if (!cid || !_useSupabase || !_writesEnabled() || !_isUuid(cid)) return;
    /** @type {Record<string, boolean>} */ (_gradeReturnsStale)[cid] = true;
    delete _classVersion[cid];
    _markSavedCopyDirty(cid);
    if (_classMeta(cid)) _saveClassMeta(cid, { dirty: true });
    if (_cache.students[cid] !== undefined) _handleExternalCourseUpdate(cid, 'gradebook');
  } catch (e) {
    _gradeStateFailed('reading the class again after a refused write', e);
  }
}
// The class an assessment in memory belongs to, or null.
/** @param {string | undefined} aid */
export function _classOfAssessment(aid) {
  var cids = Object.keys(_cache.assessments);
  for (var i = 0; i < cids.length; i++) {
    var list = _cache.assessments[cids[i]];
    if (
      Array.isArray(list) &&
      list.some(function (a) {
        return a && a.id === aid;
      })
    )
      return cids[i];
  }
  return null;
}
/* The outbox says the server refused a write (_onOutboxEvent). A refused
   Return puts the row back to the draft it was at once, then both kinds
   have the class read again. */
/** @param {string} endpoint @param {import('../types/strict/L2-19').RefusedPayload} payload */
export function _onReturnWriteRefused(endpoint, payload) {
  try {
    payload = payload || {};
    if (endpoint === 'return_grades' || endpoint === 'return_work') {
      const cid = _classOfAssessment(payload.p_assessment_id);
      if (!cid) return;
      var back = false;
      (payload.p_enrollment_ids || []).forEach(
        /** @param {string} sid */ function (sid) {
          if (_unreturn(cid, /** @type {string} */ (payload.p_assessment_id), sid)) back = true;
        },
      );
      if (back) _invalidateAndRerender();
      _convergeOnServer(cid);
    } else if (endpoint === 'update_course') {
      var patch = payload.p_patch || {};
      if ('student_page_enabled' in patch || 'return_grades' in patch) _convergeOnServer(payload.p_course_id);
    }
  } catch (e) {
    _gradeStateFailed('putting right a refused write', e);
  }
}

/* saveCourseConfig, before it saves: how the class returned grades, from
   the saved copy (a caller may have changed the cached settings in place).
   null unless it held them. Never throws. */
/** @param {string} cid */
export function _returnSettingsBefore(cid) {
  try {
    var was = getReturnSettings(cid, _readCopy('courseconfig', cid, null));
    return was.student_page && was.return_grades === 'on_return' ? was : null;
  } catch (e) {
    _gradeStateFailed('reading the class settings', e);
    return null;
  }
}
/* saveCourseConfig, once the settings are saved and sent. A class that
   stops holding grades (As Soon As I Save is chosen, or the student page
   is turned off) returns every waiting draft as part of the change. */
/** @param {string} cid @param {import('../types/strict/L2-19').ReturnSettings | null} was */
export function _returnSettingsSaved(cid, was) {
  if (!was) return;
  try {
    var rows = getGradeReturns(cid);
    var cells = _gradeCells(getScores(cid), getRubricChecks(cid));
    var out = GradeState.afterSettingChange(
      was,
      getReturnSettings(cid),
      rows,
      function (sid, aid) {
        var a = _assessmentById(cid, aid);
        var cell = (cells[aid] || {})[sid];
        return a && cell ? _gradeOf(a, cell.entries, cell.checks) : null;
      },
      new Date().toISOString(),
    );
    // On the server the same returns are made by a trigger, in the
    // update_course that carries the setting: no return is sent.
    if (out !== rows) _saveGradeReturns(cid, out);
  } catch (e) {
    _gradeStateFailed('returning the waiting drafts', e);
  }
}

/* A class's rows. A class with none saved has none: nothing is put in the
   cache or in localStorage for it. That this device holds none is kept
   (gradeReturnsNone), so a class with its student page off, asked for each
   cell, does not read localStorage each time. It holds until the class's
   cache is dropped (every way rows come in on this page sets the cache
   first) or another tab writes the rows. */
/** @param {string} cid */
export function getGradeReturns(cid) {
  if (_cache.gradeReturns[cid] !== undefined) return _cache.gradeReturns[cid];
  if (_cache.gradeReturnsNone[cid]) return {};
  var stored = _readCopy('grade-returns', cid, null);
  if (!_plainObject(stored)) {
    _cache.gradeReturnsNone[cid] = true;
    return {};
  }
  _cache.gradeReturns[cid] = stored;
  return stored;
}
// Another tab wrote a class's rows, or cleared this device's storage.
/** @param {StorageEvent} e */
export function _gradeReturnsElsewhere(e) {
  if (!e.key) _cache.gradeReturnsNone = {};
  else if (e.key.indexOf(ClassCopies.key('grade-returns', '')) === 0) delete _cache.gradeReturnsNone[e.key.slice(17)];
}

// One student's row on one assessment, or null.
/** @param {string} cid @param {string} sid @param {string} aid */
export function getGradeReturn(cid, sid, aid) {
  return (getGradeReturns(cid)[aid] || {})[sid] || null;
}
/** @param {string} cid @param {GsRows} rows */
export function _saveGradeReturns(cid, rows) {
  _saveCourseField('gradeReturns', cid, rows);
  // Returned-only numbers follow the rows.
  // Revisions (S11, Demo Mode): a Return closes a request, or ends a hide, for good.
  _revisionsAfterRowSave(cid);
}
/* A signed-in class's rows, as loaded from the server
   (_fetchGradeReturns). The only way they get in: it marks the class
   loaded, drops the returned set built from the rows before, and has
   returned-only numbers worked out again. */
/** @param {string} cid @param {unknown} rows */
export function _loadGradeReturns(cid, rows) {
  _cache.gradeReturns[cid] = _plainObject(rows) ? rows : {};
  /** @type {Record<string, boolean>} */ (_gradeReturnsLoadedFor)[cid] = true;
  _saveCopy('grade-returns', cid, JSON.stringify(_cache.gradeReturns[cid]));
  delete _returnedSets[cid];
}
/* A signed-in class's student page was just turned on: the rows this
   device kept from an earlier time it was on are dropped, and the class's
   rows are not loaded until the server's have been read. */
/** @param {string} cid */
export function _forgetGradeReturns(cid) {
  delete (/** @type {Record<string, boolean>} */ (_gradeReturnsReadThisSession)[cid]);
  delete (/** @type {Record<string, boolean>} */ (_gradeReturnsLoadedFor)[cid]);
  delete _returnedSets[cid];
  _cache.gradeReturns[cid] = {};
  try {
    ClassCopies.remove('grade-returns', cid);
  } catch (e) {
    /* nothing kept is nothing to remove */
  }
  bumpGradeData();
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _serverSaysStudentPage,
  _setServerStudentPage,
  _gradesKept,
  _serverKeepsRows,
  _gradeStateFailed,
  setStudentPageSwitch,
  _keepReturnSettings,
  _onlyOwnReturnSettings,
  _unsentWritesGone,
  saveReturnSettings,
  _startHolding,
  draftsWaitingToReturn,
  _classOfAssessment,
  _onReturnWriteRefused,
  _returnSettingsBefore,
  _returnSettingsSaved,
  _gradeReturnsElsewhere,
  _saveGradeReturns,
  _loadGradeReturns,
  _forgetGradeReturns,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getReturnSettings: { get: () => getReturnSettings, set: value => (getReturnSettings = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _convergeOnServer: { get: () => _convergeOnServer, set: value => (_convergeOnServer = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getGradeReturns: { get: () => getGradeReturns, set: value => (getGradeReturns = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getGradeReturn: { get: () => getGradeReturn, set: value => (getGradeReturn = value), configurable: true },
});
