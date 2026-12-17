// @ts-check
/* The class list: getStudents and saveStudents, the save to the server (_persistStudentsToCanonical: enrol, update, withdraw),
   and the roster helpers (window.reorderRoster, bulkApplyPronouns, importRosterCsv, setEnrollmentFlag). Moved from shared/data.js on 2026-11-12 (S19 split, move only). */

import { ClassCopies } from './class-copies.js';
import { _changedPatch } from './data-assessments.js';
import { _isUuid } from './data-utilities.js';
import { migrateStudent } from './data-shape-upgrades.js';
/** @typedef {import('../types/strict/L5-29').WriteResult} WriteResult */

/**
 * @param {string} cid
 */
export function getStudents(cid) {
  if (_cache.students[cid] !== undefined) return _cache.students[cid];
  try {
    return (JSON.parse(/** @type {string} */ (ClassCopies.get('students', cid))) || []).map(migrateStudent);
  } catch (e) {
    console.warn('Students parse fallback:', e);
    return [];
  }
}
/**
 * @param {string} cid
 * @param {FvStudent[] | null | undefined} arr
 */
export function saveStudents(cid, arr) {
  var prev = _loadPersistedCourseFieldSnapshot('students', cid, _cache.students[cid] || []).map(migrateStudent);
  _saveCourseField('students', cid, arr);
  // Demo mode and offline both stay local-only. A class that has no server
  // id yet is replayed by _migrateCourseDataLocalToCanonical when it gets one.
  if (!_writesEnabled() || !_isUuid(cid)) return;
  if (!cid || !arr) return;
  // New rows get their pending-create record now, so a score or note
  // entered before the enrol is even pushed already waits on it.
  _registerLocalRows(cid, 'student', arr, 'create_student_and_enroll');
  return _persistStudentsToCanonical(cid, prev, arr);
}

/* Per-course save lock so rapid saves don't double-enroll the same student.
   A save's diff waits only for the earlier save's diff to be dispatched, not
   for the server's answer: the baseline is advanced at dispatch, and a new
   row's pending-create record keeps the next diff from creating it again.
   Waiting for the answer stranded every later save behind one that could not
   be sent offline, so a row removed before its create landed came back after
   a reload. _studentSaveQueue still settles when every save so far has
   landed, for callers that need the server to have them. */
/** @type {Record<string, Promise<unknown>>} */
export var _studentSaveQueue = {}; // cid → Promise of every save so far landing
/** @type {Record<string, Promise<void>>} */
export var _studentDispatchQueue = {}; // cid → Promise of the last diff being dispatched

/* Diff arr vs prev and translate to canonical RPC calls.
   - student.id matching UUID → already enrolled → update_enrollment + update_student
   - student.id local (uid) → new → enroll_student → patches local cache id to canonical
   - prev student missing from arr → withdraw_student (Class Settings
     withdraws through withdrawStudent, which keeps the baseline in step) */
/**
 * @param {string} cid
 * @param {FvStudent[]} prev
 * @param {FvStudent[]} arr
 */
export function _persistStudentsToCanonical(cid, prev, arr) {
  var sb = getSupabase();
  if (!sb) return;
  var tail = _studentDispatchQueue[cid] || Promise.resolve();
  /** @type {Promise<unknown> | null} */
  var landed = null;
  var dispatched = tail.then(function () {
    /** @type {FvStudent[]} */
    var before = _serverStateOr('students', cid, prev);
    /** @type {FvStudent[]} */
    var after = _cache.students[cid] || arr;
    /** @type {Record<string, FvStudent>} */
    var prevById = {};
    before.forEach(function (s) {
      if (s && s.id) prevById[s.id] = s;
    });
    /** @type {Record<string, FvStudent>} */
    var arrById = {};
    after.forEach(function (s) {
      if (s && s.id) arrById[s.id] = s;
    });

    /** @type {Promise<unknown>[]} */
    var ops = [];

    // Adds (any id not in prev)
    after.forEach(function (s, idx) {
      if (s && s.id && !prevById[s.id]) {
        ops.push(_canonicalEnrollStudent(sb, cid, s, idx));
      } else if (s && s.id) _dropUnqueuedPending('student', s.id);
    });
    // Withdrawals (in prev, not in arr). A row whose enrol is still queued
    // is simply not created; one already sent is withdrawn by its server id
    // once that is known.
    before.forEach(function (s) {
      if (!s || !s.id || arrById[s.id]) return;
      var target = _cancelPendingCreateOrResolve(cid, 'student', s.id);
      if (target) ops.push(_canonicalWithdrawEnrollment(sb, target));
    });
    // Updates (in both, with field changes). A row whose enrol is still
    // queued gets its patch queued behind it, and its identity edits too
    // (_personIdOf: the enrol names the person). Each patch holds only the
    // fields that differ from the server baseline, so a stale copy can't
    // revert another device's edits; without a baseline, the whole row.
    var hasBase = _hasServerState('students', cid);
    after.forEach(function (s, idx) {
      var p = s && s.id ? prevById[s.id] : null;
      if (!p || !_isSendableId(s.id)) return;
      var moved = _studentRosterPositionChanged(idx, before, p, s);
      if (moved || Object.keys(_changedPatch(_enrollmentPatchOf(s, idx), _enrollmentPatchOf(p, idx))).length) {
        ops.push(_canonicalUpdateEnrollment(sb, s.id, s, idx, hasBase ? p : null, moved));
      }
      if (_personIdOf(s) && Object.keys(_changedPatch(_studentPatchOf(s), _studentPatchOf(p))).length) {
        ops.push(_canonicalUpdateStudent(sb, _personIdOf(s), s, hasBase ? p : null));
      }
    });

    _rememberServerState('students', cid, after);
    landed = Promise.all(ops).catch(function (err) {
      console.warn('Student sync to canonical RPCs failed for one or more rows:', err);
    });
  });
  _studentDispatchQueue[cid] = dispatched;
  var earlier = _studentSaveQueue[cid] || Promise.resolve();
  _studentSaveQueue[cid] = _trackPendingSync(
    Promise.all([
      earlier,
      dispatched.then(function () {
        return landed;
      }),
    ]).then(function () {}),
  );
  return _studentSaveQueue[cid];
}

/**
 * @param {number} idx
 * @param {FvStudent[]} prevArr
 * @param {FvStudent} prevStudent
 * @param {FvStudent} newStudent
 */
export function _studentRosterPositionChanged(idx, prevArr, prevStudent, newStudent) {
  // Detect a real reorder: prev index of this student differs from new index
  var prevIdx = prevArr.findIndex(function (p) {
    return p && p.id === newStudent.id;
  });
  return prevIdx !== -1 && prevIdx !== idx;
}

/* v2 create_student_and_enroll(p_course_id, p_first_name, p_last_name,
   p_preferred_name, p_pronouns, p_student_number, p_email, p_date_of_birth,
   p_designations, p_existing_student_id) → { student_id, enrollment_id } */
/**
 * @param {unknown} sb
 * @param {string} cid
 * @param {FvStudent} s
 * @param {number} idx
 */
export function _canonicalEnrollStudent(sb, cid, s, idx) {
  var localId = s.id;
  var existingStudentId = _isUuid(s.personId) ? s.personId : null;
  var rec = _registerPendingCreate(cid, 'student', localId, 'create_student_and_enroll', { rosterPosition: idx });
  // The same entry makes the person: an identity edit made before it lands waits on this (_personIdOf).
  if (rec && !existingStudentId) _registerPendingCreate(cid, 'person', localId, rec.endpoint, { entryId: rec.entryId });
  return _writeRpc(
    'create_student_and_enroll',
    {
      p_course_id: cid,
      p_first_name: s.firstName || '',
      p_last_name: s.lastName || null,
      p_preferred_name: s.preferred || null,
      p_pronouns: s.pronouns || null,
      p_student_number: s.studentNumber || null,
      p_email: s.email || null,
      p_date_of_birth: s.dateOfBirth || null,
      p_designations: s.designations || [],
      p_existing_student_id: existingStudentId,
    },
    { entryId: rec ? rec.entryId : undefined },
  ).then(function (/** @type {WriteResult} */ res) {
    if (res.error) {
      if (!res.error.cancelled) console.warn('create_student_and_enroll failed:', res.error, s);
      return;
    }
    // Re-keys cache, gb-students, baseline, scores, notes… and sends what
    // waited on the local id. Already done when the outbox reported success.
    if (rec) _onCreateLanded(rec.entryId, res.data);
  });
}

/* A save registered this local row, but the diff found it already in the
   baseline, so no create goes out: the row is a leftover from before the
   id map. Forget the record, or writes on the row would wait forever. */
/**
 * @param {string} kind
 * @param {string} localId
 */
export function _dropUnqueuedPending(kind, localId) {
  if (_isUuid(localId)) return;
  var rec = _pendingCreateFor(kind, localId);
  if (rec && !rec.queued) _onCreateAbandoned(rec.entryId, false);
}

/* A removed row still has a local id. If its create is still queued and was
   never tried, cancel it (and the writes waiting on it) and return null:
   nothing to delete. If the create is on its way, or was tried (it may have
   landed with its answer lost), return the id to delete by: the server id
   when known, else the local id; the removal then waits for the create and
   the outbox re-keys it when the create lands. */
/**
 * @param {string} cid
 * @param {string} kind
 * @param {string} localId
 */
export function _cancelPendingCreateOrResolve(cid, kind, localId) {
  if (_isUuid(localId)) return localId;
  var known = _resolveKnownId(kind, localId);
  if (known !== localId) return known;
  var rec = _pendingCreateFor(kind, localId);
  if (!rec) return null;
  var q = window.v2Queue;
  if (!rec.queued || !q || typeof q.remove !== 'function') {
    _onCreateAbandoned(rec.entryId, false);
    return null;
  }
  // remove() tells _onOutboxEvent, which drops the record and the dependents.
  if (q.remove(rec.entryId, { untried: true })) return null;
  return localId;
}

/* v2 update_enrollment(p_id, p_patch jsonb) — jsonb patch.
   Accepted keys: designations (text[]), is_flagged, roster_position, withdrawn_at.
   The server leaves alone every key left out. With `base` (the server
   baseline row) only the keys that differ from it are sent, plus
   roster_position when `moved`. Without `base`, all of them. */
/**
 * @param {unknown} sb
 * @param {string} enrollmentId
 * @param {FvStudent} s
 * @param {number} idx
 * @param {FvStudent | null} base
 * @param {boolean} moved
 */
export function _canonicalUpdateEnrollment(sb, enrollmentId, s, idx, base, moved) {
  /** @type {Record<string, unknown>} */
  var patch = _enrollmentPatchOf(s, idx);
  if (base) {
    // Both sides take idx, so roster_position never differs here.
    patch = _changedPatch(patch, _enrollmentPatchOf(base, idx));
    if (moved) patch.roster_position = idx;
    if (!Object.keys(patch).length) return Promise.resolve();
  }
  return _writeRpc('update_enrollment', { p_id: enrollmentId, p_patch: patch }).then(
    function (/** @type {WriteResult} */ res) {
      if (res.error) console.warn('update_enrollment failed:', res.error, enrollmentId);
    },
  );
}

/**
 * @param {FvStudent} s
 * @param {number} idx
 * @returns {Record<string, unknown>}
 */
export function _enrollmentPatchOf(s, idx) {
  /** @type {Record<string, unknown>} */
  var patch = {
    designations: s.designations || [],
    roster_position: idx,
  };
  if (typeof s.isFlagged === 'boolean') patch.is_flagged = s.isFlagged;
  return patch;
}

/* Who update_student names: the person's id. For a student whose enrol still
   waits in the outbox there is none yet, and the row's local id stands in:
   the write is held behind the enrol (blocked on that id, kind 'person') and
   takes the person's id from the enrol's answer (shared/data.js
   _onCreateLanded). Before this the edit was not sent at all: a name fixed
   before the enrol landed stayed on this device only. Null when neither. */
/** @param {{ id: string, personId?: string | null }} s @returns {string | null} */
export function _personIdOf(s) {
  if (s.personId && _isUuid(s.personId)) return s.personId;
  return _pendingCreateFor('person', s.id) ? s.id : null;
}

/* v2 update_student(p_id, p_patch jsonb).
   Accepted keys: first_name, last_name, preferred_name, pronouns,
   student_number, email, date_of_birth. The server leaves alone every key
   left out. With `base` (the server baseline row) only the keys that differ
   from it are sent; without it, all of them. */
/**
 * @param {unknown} sb
 * @param {string | null} studentId
 * @param {FvStudent} s
 * @param {FvStudent | null} base
 */
export function _canonicalUpdateStudent(sb, studentId, s, base) {
  /** @type {Record<string, unknown>} */
  var patch = _studentPatchOf(s);
  if (base) {
    patch = _changedPatch(patch, _studentPatchOf(base));
    if (!Object.keys(patch).length) return Promise.resolve();
  }
  return _writeRpc('update_student', { p_id: studentId, p_patch: patch }).then(
    function (/** @type {WriteResult} */ res) {
      if (res.error) console.warn('update_student failed:', res.error, studentId);
    },
  );
}

/**
 * @param {FvStudent} s
 * @returns {Record<string, unknown>}
 */
export function _studentPatchOf(s) {
  return {
    first_name: s.firstName || '',
    last_name: s.lastName || null,
    preferred_name: s.preferred || null,
    pronouns: s.pronouns || null,
    student_number: s.studentNumber || null,
    email: s.email || null,
    date_of_birth: s.dateOfBirth || null,
  };
}

/* v2 withdraw_student(p_enrollment_id) — sets withdrawn_at; nothing is deleted. */
/**
 * @param {unknown} sb
 * @param {string} enrollmentId
 */
export function _canonicalWithdrawEnrollment(sb, enrollmentId) {
  return _writeRpc('withdraw_student', { p_enrollment_id: enrollmentId }).then(
    function (/** @type {WriteResult} */ res) {
      if (res.error) console.warn('withdraw_student failed:', res.error, enrollmentId);
    },
  );
}

/* ── Public v2 student/enrollment helpers (Phase 4.1) ─────────────────── */

/* Bulk reorder the active roster. Accepts an ordered array of enrollment_ids. */
/** @type {(enrollmentIds: string[]) => Promise<RpcResult<'reorder_roster'> | undefined>} */
export const reorderRoster = function (enrollmentIds) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var ids = (enrollmentIds || []).filter(_isUuid);
  if (ids.length === 0) return Promise.resolve();
  return _writeRpc('reorder_roster', { p_ids: ids }).then(function (/** @type {RpcResult<'reorder_roster'>} */ res) {
    if (res.error) console.warn('reorder_roster failed:', res.error);
    return res;
  });
};

/* Apply one pronoun string to N students. */
/** @type {(studentIds: string[], pronouns: string | null) => Promise<RpcResult<'bulk_apply_pronouns'> | undefined>} */
export const bulkApplyPronouns = function (studentIds, pronouns) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  var ids = (studentIds || []).filter(_isUuid);
  if (ids.length === 0) return Promise.resolve();
  return _writeRpc('bulk_apply_pronouns', { p_student_ids: ids, p_pronouns: pronouns || null }).then(
    function (/** @type {RpcResult<'bulk_apply_pronouns'>} */ res) {
      if (res.error) console.warn('bulk_apply_pronouns failed:', res.error);
      return res;
    },
  );
};

/* CSV import — rows are objects mirroring the RPC's expected keys:
   { first_name, last_name, preferred_name?, pronouns?, student_number?,
     email?, date_of_birth?, designations?: string[] } */
/** @type {(cid: string, rows: unknown[]) => Promise<RpcResult<'import_roster_csv'> | undefined>} */
export const importRosterCsv = function (cid, rows) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isUuid(cid)) return Promise.resolve();
  return _writeRpc(
    'import_roster_csv',
    _stampIdempotencyKey('import_roster_csv', { p_course_id: cid, p_rows: rows || [] }),
  ).then(function (/** @type {RpcResult<'import_roster_csv'>} */ res) {
    if (res.error) console.warn('import_roster_csv failed:', res.error);
    return res;
  });
};

/* Single-enrollment flag toggle — v2 enrollment.is_flagged column. */
/** @type {(enrollmentId: string, flagged: unknown) => Promise<RpcResult<'update_enrollment'> | undefined>} */
export const setEnrollmentFlag = function (enrollmentId, flagged) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isSendableId(enrollmentId)) return Promise.resolve();
  return _writeRpc('update_enrollment', {
    p_id: enrollmentId,
    p_patch: { is_flagged: !!flagged },
  }).then(function (/** @type {RpcResult<'update_enrollment'>} */ res) {
    if (res.error) console.warn('update_enrollment (flag) failed:', res.error);
    return res;
  });
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  saveStudents,
  _persistStudentsToCanonical,
  _dropUnqueuedPending,
  _cancelPendingCreateOrResolve,
  reorderRoster,
  bulkApplyPronouns,
  importRosterCsv,
  setEnrollmentFlag,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getStudents: { get: () => getStudents, set: value => (getStudents = value), configurable: true },
  _studentSaveQueue: { get: () => _studentSaveQueue, set: value => (_studentSaveQueue = value), configurable: true },
  _studentDispatchQueue: {
    get: () => _studentDispatchQueue,
    set: value => (_studentDispatchQueue = value),
    configurable: true,
  },
  _canonicalEnrollStudent: {
    get: () => _canonicalEnrollStudent,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalEnrollStudent = value),
    configurable: true,
  },
  _canonicalUpdateEnrollment: {
    get: () => _canonicalUpdateEnrollment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalUpdateEnrollment = value),
    configurable: true,
  },
  _canonicalUpdateStudent: {
    get: () => _canonicalUpdateStudent,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalUpdateStudent = value),
    configurable: true,
  },
  _canonicalWithdrawEnrollment: {
    get: () => _canonicalWithdrawEnrollment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalWithdrawEnrollment = value),
    configurable: true,
  },
});
