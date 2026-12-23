// @ts-check
/* Student records kept beside the marks: flags, goals and goal dates, Core Competency self-assessments,
   reflections and notes; and the class's modules. Moved from shared/data.js on 2026-11-12 (S19 split, move only). */

/* ── Modules (formerly Units) ───────────────────────────────── */
import { ClassCopies } from './class-copies.ts';
import { _createQueued, _createRecFor } from './data-map-helpers.ts';
import { _isUuid } from './data-utilities.ts';
import { _runListSave } from './data-list-saves.ts';
export type ModuleRow = import('../types/strict/L5-29').ModuleRow;
export type CoreSelfEntry = import('../types/strict/L5-29').CoreSelfEntry;

export function getModules(cid: string) {
  if (_cache.modules[cid] !== undefined) return _cache.modules[cid];
  // Pre-init fallback
  try {
    let data = JSON.parse(ClassCopies.get('modules', cid) as string);
    if (!data) {
      data = JSON.parse(ClassCopies.get('units', cid) as string);
      if (data) {
        _saveCopy('modules', cid, JSON.stringify(data));
        ClassCopies.remove('units', cid);
      }
    }
    return data || [];
  } catch (e) {
    console.warn('Modules parse fallback:', e);
    return [];
  }
}
export function saveModules(cid: string, arr: ModuleRow[] | null | undefined) {
  var prev = _loadPersistedCourseFieldSnapshot('modules', cid, (_cache.modules && _cache.modules[cid]) || []);
  _saveCourseField('modules', cid, arr);
  if (!_writesEnabled() || !_isUuid(cid)) return;
  if (!cid || !arr) return;
  _registerLocalRows(cid, 'module', arr, 'upsert_module');
  _persistModulesToCanonical(cid, prev, arr);
}

/* Per-course save lock — same pattern as students / assessments. */
export var _moduleSaveQueue: Record<string, Promise<unknown>> = {};

export function _moduleChanged(before: ModuleRow, after: ModuleRow, beforeIdx: number, afterOrder: number) {
  var beforeOrder = before.sortOrder != null ? Number(before.sortOrder) : beforeIdx;
  return (
    (before.name || '') !== (after.name || '') ||
    (before.color || null) !== (after.color || null) ||
    beforeOrder !== afterOrder
  );
}

/* Deletes: every unit in `prev` that is missing from the saved list. A unit
   whose create still waits in the outbox is not created (the create is
   cancelled, with the writes that waited on it); one whose create is on its
   way is deleted by its local id, once the create lands. `prev` may still
   name by its local id a unit that has since landed and is in the list under
   its server id: that one stays. */
export function _deleteRemovedModules(
  cid: string,
  prev: ({ id?: string } | null)[],
  arrById: Record<string, unknown>,
): Promise<void>[] {
  const ops: Promise<void>[] = [];
  prev.forEach(function (m) {
    const gone: string | null = m && m.id && !arrById[m.id] ? _cancelPendingCreateOrResolve(cid, 'module', m.id) : null;
    if (!gone || arrById[gone] || !window.v2.deleteModule) return;
    ops.push(
      window.v2.deleteModule(gone).then(function (res: RpcResult<RpcName>) {
        if (res && res.error && !res.error.cancelled) console.warn('delete_module failed:', res.error, gone);
      }),
    );
  });
  return ops;
}

export function _persistModulesToCanonical(cid: string, prev: ModuleRow[], arr: ModuleRow[]) {
  var sb = getSupabase();
  if (!sb || !window.v2 || !window.v2.upsertModule) return;
  // Every write is in the outbox before this returns (shared/data-list-saves.js).
  var next = _runListSave(_moduleSaveQueue, cid, function () {
    var hasBaseline = _hasServerState('modules', cid);
    prev = _serverStateOr('modules', cid, prev);
    arr = _cache.modules[cid] || arr;
    var prevById: Record<string, ModuleRow> = {};
    prev.forEach(function (m) {
      if (m && m.id) prevById[m.id] = m;
    });
    var arrById: Record<string, ModuleRow> = {};
    arr.forEach(function (m) {
      if (m && m.id) arrById[m.id] = m;
    });
    var ops: Promise<unknown>[] = [];
    // Adds + updates (idempotent — upsert_module handles both)
    arr.forEach(function (m, idx) {
      if (!m || !m.id) return;
      var p = prevById[m.id];
      var displayOrder = m.sortOrder != null ? Number(m.sortOrder) : idx;
      // Against a confirmed baseline, an unchanged module needs no write.
      const held = _isUuid(m.id) || _createQueued('module', m.id);
      if (hasBaseline && p && held && !_moduleChanged(p, m, prev.indexOf(p), displayOrder)) return;
      var rec = _createRecFor(cid, 'module', m.id, 'upsert_module'); // none while its create waits (_createQueued)
      ops.push(
        window.v2
          .upsertModule(
            {
              id: m.id,
              courseId: cid,
              name: m.name || '',
              color: m.color || null,
              displayOrder: displayOrder,
            },
            { entryId: rec ? rec.entryId : undefined },
          )
          .then(function (res) {
            if (res && res.error) {
              if (!res.error.cancelled) console.warn('upsert_module failed:', res.error, m);
              return;
            }
            // An insert re-keys the module and the assessments that point
            // at it (already done when the outbox reported success).
            if (rec) _onCreateLanded(rec.entryId, res && res.data);
          }),
      );
    });
    ops = ops.concat(_deleteRemovedModules(cid, prev, arrById));
    _rememberServerState('modules', cid, arr);
    return Promise.all(ops).catch(function (err) {
      console.warn('Module sync to canonical RPCs failed for one or more rows:', err);
    });
  });
  _moduleSaveQueue[cid] = _trackPendingSync(next);
  return _moduleSaveQueue[cid];
}

export function getModuleById(cid: string, moduleId: string) {
  return getModules(cid).find((u: ModuleRow) => u.id === moduleId);
}

export function getNotes(cid: string) {
  if (_cache.notes[cid] !== undefined) return _cache.notes[cid];
  try {
    return JSON.parse(ClassCopies.get('notes', cid) as string) || {};
  } catch (e) {
    console.warn('Notes parse fallback:', e);
    return {};
  }
}
/* Per-course note ids: enrollmentId → [note uuid, …], from get_student_profile at load time. A note is saved
   whole by set_student_note, which replaces every row of the student, so the ids are no longer sent. */
export var _noteIds: Record<string, string[]> = {};
export var _noteSaveQueue: Record<string, Promise<unknown>> = {};

export function saveNotes(cid: string, obj: Record<string, string>) {
  var prev = _loadPersistedCourseFieldSnapshot('notes', cid, (_cache.notes && _cache.notes[cid]) || {});
  _saveCourseField('notes', cid, obj);
  if (!_writesEnabled() || !_isUuid(cid)) return;
  if (!obj) return;
  _persistNotesToCanonical(cid, prev, obj);
}

export function _persistNotesToCanonical(cid: string, prev: Record<string, string>, obj: Record<string, string>) {
  var sb = getSupabase();
  if (!sb || !window.v2 || !window.v2.setStudentNote) return;
  var tail = _noteSaveQueue[cid] || Promise.resolve();
  var next = tail.then(function () {
    var before = _serverStateOr('notes', cid, prev) || {};
    var after = _cache.notes[cid] || obj;
    _rememberServerState('notes', cid, after);
    var ops: Promise<unknown>[] = [];
    var eids: Record<string, boolean> = {};
    Object.keys(before).forEach(function (eid) {
      eids[eid] = true;
    });
    Object.keys(after || {}).forEach(function (eid) {
      eids[eid] = true;
    });
    Object.keys(eids).forEach(function (eid) {
      // A note on a student whose enrol is still queued waits behind it.
      if (!_isSendableId(eid)) return;
      var body = (after || {})[eid];
      if (body === before[eid]) return; // unchanged
      // One call replaces the student's whole note, or clears it; the server keeps the newer change.
      var op = window.v2.setStudentNote(eid, body && body.trim() ? body : '');
      ops.push(
        op.catch(function (err) {
          console.warn('Note sync failed for enrollment', eid, ':', err);
        }),
      );
    });

    return Promise.all(ops);
  });
  _noteSaveQueue[cid] = _trackPendingSync(next);
  return _noteSaveQueue[cid];
}

/* ── Flags ──────────────────────────────────────────────────── */
export function getFlags(cid: string) {
  if (_cache.flags[cid] !== undefined) return _cache.flags[cid];
  try {
    return JSON.parse(ClassCopies.get('flags', cid) as string) || {};
  } catch (e) {
    console.warn('Flags parse fallback:', e);
    return {};
  }
}
export function saveFlags(cid: string, obj: Record<string, boolean>) {
  _saveCourseField('flags', cid, obj);
}
export function isStudentFlagged(cid: string, sid: string) {
  return !!getFlags(cid)[sid];
}
export function toggleFlag(cid: string, sid: string): Promise<boolean> {
  const flags = getFlags(cid);
  var nextFlagged = !flags[sid];
  if (nextFlagged) flags[sid] = true;
  else delete flags[sid];
  saveFlags(cid, flags);
  var summaries = getStudentProfileSummaries(cid);
  if (summaries[sid]) {
    summaries[sid].isFlagged = nextFlagged;
    if (summaries[sid].enrollment) summaries[sid].enrollment.isFlagged = nextFlagged;
    _persistLoadedField(cid, 'studentProfileSummaries', summaries);
  }
  _markLocalWrite('studentProfileSummaries', cid);
  if (_writesEnabled() && _isSendableId(sid)) {
    return window.setEnrollmentFlag(sid, nextFlagged).then(function (res) {
      if (res && res.error) console.warn('setEnrollmentFlag failed:', res.error);
      return nextFlagged;
    });
  }
  return Promise.resolve(nextFlagged);
}

/* ── Goals & Reflections Storage ───────────────────────────── */
export function getGoals(cid: string) {
  if (_cache.goals[cid] !== undefined) return _cache.goals[cid];
  try {
    return JSON.parse(ClassCopies.get('goals', cid) as string) || {};
  } catch (e) {
    console.warn('Goals parse fallback:', e);
    return {};
  }
}
export function saveGoals(cid: string, obj: Record<string, unknown>) {
  _saveCourseField('goals', cid, obj);
}

/* When each goal was set (last saved): { sid: { sectionId: ISO date } }.
   Signed in, the server's dates fill it as the class loads; a goal saved here
   dates itself at once, and in Demo Mode that is the only source. */
export function getGoalDates(cid: string) {
  if (_cache.goalDates[cid] !== undefined) return _cache.goalDates[cid];
  return _readCopy('goal-dates', cid, {}) || {};
}
export function setGoalDate(cid: string, sid: string, sectionId: string, date: string | null | undefined) {
  const all = Object.assign({}, getGoalDates(cid));
  const mine = Object.assign({}, all[sid] || {});
  if (date) mine[sectionId] = date;
  else delete mine[sectionId];
  all[sid] = mine;
  _saveCourseField('goalDates', cid, all);
}

/* Students' self-assessments of the Core Competencies, by reporting term:
   { sid: { termKey: { coreId: { level 1–4, text, goal, date } } } }.
   termKey is 'T' + the term's ordinal, or '' for a class without terms. The
   student's own words, entered by the teacher; never a teacher's grade. */
export function getCoreSelf(cid: string) {
  if (_cache.coreSelf[cid] !== undefined) return _cache.coreSelf[cid];
  return _readCopy('core-self', cid, {}) || {};
}
/* Saves one self-assessment (entry null, or with nothing in it, removes it). window.v2.saveCoreSelfAssessment
   decides whether it is sent: for a student the server has, or one whose own save waits. */
export function saveCoreSelfAssessment(
  cid: string,
  sid: string,
  termKey: string | null | undefined,
  coreId: string,
  entry: CoreSelfEntry | null | undefined,
) {
  const level = entry && (entry.level as number) >= 1 && (entry.level as number) <= 4 ? Number(entry.level) : null;
  const text = entry && entry.text ? String(entry.text).trim() : '';
  const goal = entry && entry.goal ? String(entry.goal).trim() : '';
  const all = Object.assign({}, getCoreSelf(cid));
  const mine = Object.assign({}, all[sid] || {});
  const term = Object.assign({}, mine[termKey || ''] || {});
  if (level || text || goal) term[coreId] = { level: level, text: text, goal: goal, date: new Date().toISOString() };
  else delete term[coreId];
  mine[termKey || ''] = term;
  all[sid] = mine;
  _saveCourseField('coreSelf', cid, all);
  if (_writesEnabled() && window.v2 && window.v2.saveCoreSelfAssessment) {
    window.v2.saveCoreSelfAssessment(sid, coreId, termKey || '', level, text, goal);
  }
}

export function getReflections(cid: string) {
  if (_cache.reflections[cid] !== undefined) return _cache.reflections[cid];
  try {
    return JSON.parse(ClassCopies.get('reflections', cid) as string) || {};
  } catch (e) {
    console.warn('Reflections parse fallback:', e);
    return {};
  }
}
export function saveReflections(cid: string, obj: Record<string, unknown>) {
  _saveCourseField('reflections', cid, obj);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  saveModules,
  saveNotes,
  saveFlags,
  getGoals,
  saveGoals,
  getGoalDates,
  setGoalDate,
  saveCoreSelfAssessment,
  getReflections,
  saveReflections,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getModules: { get: () => getModules, set: value => (getModules = value), configurable: true },
  _moduleSaveQueue: { get: () => _moduleSaveQueue, set: value => (_moduleSaveQueue = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getModuleById: { get: () => getModuleById, set: value => (getModuleById = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getNotes: { get: () => getNotes, set: value => (getNotes = value), configurable: true },
  _noteIds: { get: () => _noteIds, set: value => (_noteIds = value), configurable: true },
  _noteSaveQueue: { get: () => _noteSaveQueue, set: value => (_noteSaveQueue = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getFlags: { get: () => getFlags, set: value => (getFlags = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  isStudentFlagged: { get: () => isStudentFlagged, set: value => (isStudentFlagged = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  toggleFlag: { get: () => toggleFlag, set: value => (toggleFlag = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCoreSelf: { get: () => getCoreSelf, set: value => (getCoreSelf = value), configurable: true },
});
