// @ts-check
/* data-rekey-rows.ts — Rewriting one id in each kind of saved copy.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { bumpGradeData } from './grade-version.ts';
import { _DATA_KEYS, _GRADE_FIELDS, _markLocalWrite } from './data-state.ts';
import { _hasServerState, _keptValue } from './data-server-baseline.ts';
import { _noteRubricsSet } from './data-lookups.ts';
import { _readCopy, _saveCopy } from './data-local-copies.ts';
import { _broadcastChange } from './data-other-tabs.ts';
import type { ServerStateByName, ServerBaselineField } from './data-server-baseline.ts';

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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _rekeyField,
  _rekeyRowId,
  _rekeyObjectKey,
});
