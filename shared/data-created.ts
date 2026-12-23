// @ts-check
/* data-created.ts — What happens when a create lands, or is given up; the save queue's events.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _dropWaitingOn } from './data-map-helpers.ts';
import { _isUuid } from './data-utilities.ts';
import { _onReturnWriteRefused } from './data-draft-returned.ts';
import { _onResourceWriteEvent } from './data-resources.ts';
import { _pendingLocalCids } from './data-state.ts';
import { _RES_ENDPOINTS } from './data-resources-state.ts';
import { _saveCopy } from './data-local-copies.ts';
import { _updateSyncIndicator } from './data-sync-status.ts';
import { _broadcastRekey } from './data-other-tabs.ts';
import {
  _blockedLocalIds,
  _idmap,
  _pendingCreatesByEntry,
  _registerPendingCreate,
  _resolveKnownId,
  _rewriteQueuedIds,
  _unregisterPendingCreate,
  _writeIdmap,
} from './data-pending-ids.ts';
import { _rekeyField } from './data-rekey-rows.ts';
import { _rekey } from './data-rekey.ts';
import {
  _baselineUndo,
  _rejectedScoreWrites,
  _rejectedStatusWrites,
  _revertBaselineRow,
} from './data-refused-writes.ts';
import type { PendingCreate } from './data-pending-ids.ts';
import type { RekeyExtra } from './data-other-tabs.ts';

/* ── Landing a create ───────────────────────────────────────────────────── */

export function _serverIdFrom(
  rec: PendingCreate,
  data: Record<string, any>, // any: the server's answer to a create: a row, a list of ids or an id
) {
  if (data == null) return null;
  if (rec.endpoint === 'create_student_and_enroll') return (data && data.enrollment_id) || null;
  if (rec.index != null && Array.isArray(data)) return data[rec.index] || null;
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object' && typeof data.id === 'string') return data.id;
  return null;
}

/* The outbox entry `entryId` succeeded with `data`, having sent `sent`: re-key every local id
   it created. Safe to call twice; the second call finds no record. */
export function _onCreateLanded(
  entryId: string | null | undefined,
  data: any, // any: the server's answer to any create: an id, a list of ids, or a row
  sent?: { p_criteria?: import('./rubric-rows-as-sent.ts').SentCriterion[] } | null,
) {
  sent = sent || (_sentDirect[entryId as string] as typeof sent);
  delete _sentDirect[entryId as string];
  var recs = _pendingCreatesByEntry(entryId);
  if (!recs.length) return;
  var rubricIds: Record<string, string> = {};
  recs.forEach(function (rec) {
    if (rec.kind === 'criterion' || rec.kind === 'check') return; // resolved once its rubric is known
    if (rec.kind === 'person') {
      // The enrol answers with the person beside the enrolment: the identity edits that waited take that id.
      _unregisterPendingCreate(rec);
      if (data && _isUuid(data.student_id)) _rewriteQueuedIds('person', rec.localId, data.student_id);
      return;
    }
    var serverId = _serverIdFrom(rec, data);
    if (!serverId || serverId === rec.localId) {
      _unregisterPendingCreate(rec);
      return;
    }
    if (rec.kind === 'course') {
      _onCourseCreated(rec, serverId);
      return;
    }
    _unregisterPendingCreate(rec);
    var extra: RekeyExtra | null = null;
    if (rec.kind === 'student') extra = { personId: data && data.student_id, rosterPosition: rec.rosterPosition };
    _rekey(rec.cid, rec.kind, rec.localId, serverId, extra);
    if (rec.kind === 'rubric') rubricIds[rec.localId] = serverId;
  });
  recs.forEach(function (rec) {
    if (rec.kind !== 'criterion' && rec.kind !== 'check') return;
    var serverRubricId = rubricIds[rec.parent as string] || _resolveKnownId('rubric', rec.parent as string);
    // A row added to a rubric whose own create landed in an earlier page: upsert_rubric answers with the rubric's id.
    if (!_isUuid(serverRubricId) && rec.endpoint === 'upsert_rubric' && _isUuid(data)) serverRubricId = data;
    if (!_isUuid(serverRubricId)) {
      _unregisterPendingCreate(rec);
      return;
    }
    rec._serverRubricId = serverRubricId;
  });
  var criteria = recs.filter(function (rec) {
    return (rec.kind === 'criterion' || rec.kind === 'check') && rec._serverRubricId;
  });
  return criteria.length ? _resolveRubricCriteria(entryId as string, criteria, sent) : undefined;
}
/* What an upsert_rubric sent straight to the server (no outbox) sent, for the read-back of its new rows. */
export var _sentDirect: Record<string, unknown> = {};

/* _resolveRubricCriteria (a rubric's new criteria and checkboxes read back) is in shared/rubric-rows-as-sent.js.
   create_course landed: the class moves to its server id and everything the
   wizard saved under the local id is replayed (P6.2). After a reload COURSES
   no longer holds the local row, so the record keeps a copy. */
export function _onCourseCreated(rec: PendingCreate, canonicalId: string) {
  var localId = rec.localId;
  var course = Object.assign({}, COURSES[localId] || rec.row || { name: 'Untitled Class' }, { id: canonicalId });
  if (!course.__pendingLocalId) course.__pendingLocalId = localId;
  delete COURSES[localId];
  COURSES[canonicalId] = course;
  _cache.courses = COURSES;
  _saveCopy('courses', null, JSON.stringify(COURSES));
  _unregisterPendingCreate(rec);
  _migrateCourseDataLocalToCanonical(localId, canonicalId);
  _pendingLocalCids.delete(localId);
  _broadcastRekey(localId, 'course', localId, canonicalId);
  // What was changed on it while it waited: its create was sent as it was first made.
  const made = Object.assign({}, rec.row, { id: canonicalId });
  const later = Object.entries(course).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((made as AnyMap)[k]));
  if (rec.row && later.length) updateCourse(canonicalId, Object.fromEntries(later));
}

/* A create that will never land: forget it, and drop the writes waiting on
   it. `failed` dead-letters them so the loss is visible. */
export function _onCreateAbandoned(entryId: string | null | undefined, failed: boolean, error?: string | null) {
  var q = window.v2Queue;
  _pendingCreatesByEntry(entryId).forEach(function (rec) {
    _unregisterPendingCreate(rec);
    if (rec.kind === 'course') {
      _pendingLocalCids.delete(rec.localId);
      return;
    }
    _dropWaitingOn(q, rec, failed, error as string);
  });
}

export function _onOutboxEvent(evt: QueueEvent) {
  // The phone has no other listener on the queue; keep its dot current.
  _updateSyncIndicator();
  var meta = evt && evt.meta;
  if (!meta) return;
  if (evt.kind === 'coalesce') {
    // The replaced write was diffed against the older baseline row; keep it.
    if (_baselineUndo[meta.from as string]) _baselineUndo[meta.to as string] = _baselineUndo[meta.from as string];
    delete _baselineUndo[meta.from as string];
    return;
  }
  if (!meta.id) return;
  if (evt.kind === 'flush:success') {
    delete _baselineUndo[meta.id as string];
    _onCreateLanded(meta.id as string, meta.data, meta.payload as QueuePayload);
    if ((meta.endpoint as string) === 'import_json_restore')
      _onRestoreLanded(meta.payload as QueuePayload, meta.data as Parameters<typeof _onRestoreLanded>[1]);
    if (_WORK_ENDPOINTS[meta.endpoint as string])
      _onWorkWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as QueuePayload);
    if (_FB_ENDPOINTS[meta.endpoint as string])
      _onFeedbackWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as FbData);
    if (_RES_ENDPOINTS[meta.endpoint as string])
      _onResourceWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data);
  } else if (evt.kind === 'flush:dead-letter') {
    if (_WORK_ENDPOINTS[meta.endpoint as string])
      _onWorkWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as QueuePayload);
    if (_FB_ENDPOINTS[meta.endpoint as string])
      _onFeedbackWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data as FbData);
    if (_RES_ENDPOINTS[meta.endpoint as string])
      _onResourceWriteEvent(evt.kind, meta.endpoint as string, meta.payload as QueuePayload, meta.data);
    var undo = _baselineUndo[meta.id as string];
    _revertBaselineRow(undo, meta.endpoint as string, meta.payload as QueuePayload);
    delete _baselineUndo[meta.id as string];
    if (undo && undo.field === 'scores')
      _rejectedScoreWrites[meta.id as string] = { cid: undo.cid, row: meta.payload as QueuePayload };
    if (undo && undo.field === 'statuses')
      _rejectedStatusWrites[meta.id as string] = { cid: undo.cid, row: meta.payload as QueuePayload };
    _onCreateAbandoned(meta.id as string, true, meta.error);
    _onReturnWriteRefused(meta.endpoint as string, meta.payload as QueuePayload); // Draft and Returned
  } else if (evt.kind === 'dead-letter:dismiss') {
    delete _rejectedScoreWrites[meta.id as string];
    delete _rejectedStatusWrites[meta.id as string];
  } else if (evt.kind === 'remove') {
    delete _baselineUndo[meta.id as string];
    _onCreateAbandoned(meta.id as string, false);
  }
}

/* A class restore landed (shared/backup-restore.js). The server keeps one
   record per student (DECISIONS "Class backups" 3): a matched student keeps
   the record they had, not the fresh id this device gave them, and
   student_ids maps each sent id to the one used. Point the cached students,
   and queued writes still naming a fresh id, at it. Runs from the outbox's
   own event, so in every tab and after a reload, before the next entry goes. */
export function _onRestoreLanded(
  payload: { p_payload?: { courses?: { id?: string }[] } } | null | undefined,
  data: { student_ids?: Record<string, string> } | null | undefined,
) {
  var studentIds = (data && data.student_ids) || {};
  var courses = payload && payload.p_payload && payload.p_payload.courses;
  var cid = Array.isArray(courses) && courses[0] ? courses[0].id : null;
  var map: Record<string, string> = {};
  Object.keys(studentIds).forEach(function (sent) {
    var used = studentIds[sent];
    if (_isUuid(used) && used !== sent) map[sent] = used;
  });
  if (!cid || !Object.keys(map).length) return;
  _rekeyField('students', cid, function (rows) {
    var changed = false;
    (Array.isArray(rows) ? rows : []).forEach(function (s) {
      if (s && map[s.personId as string]) {
        s.personId = map[s.personId as string];
        changed = true;
      }
    });
    return changed;
  });
  var q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite(function (entry: QueueEntry) {
    var changed = false;
    var next = Object.assign({}, entry.payload);
    Object.keys(next).forEach(function (name) {
      var value = next[name];
      if (typeof value === 'string' && map[value]) {
        next[name] = map[value];
        changed = true;
      } else if (
        Array.isArray(value) &&
        value.some(function (v) {
          return map[v];
        })
      ) {
        next[name] = value.map(function (v) {
          return map[v] || v;
        });
        changed = true;
      }
    });
    return changed ? { payload: next, blockedOn: entry.blocked_on } : null;
  });
}

/* Once per page: forget records whose entry is gone (sent, dead-lettered or
   cleared by an earlier session before it could re-key) and records a
   chain never got to push, then let the queue re-check what is blocked. */
export function _prunePendingCreates(q: Window['v2Queue']) {
  var map = _idmap();
  var now = Date.now();
  var changed = false;
  var unread = !!q.stats && q.stats().unread; // the outbox's store may hold saves this page cannot read, this among them
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      var rec = map[cid][key];
      var stale = rec.queued ? !unread && !q.has(rec.entryId) : now - (rec.at || 0) > 5 * 60 * 1000;
      if (!stale || _readBackOwed(q, rec)) return; // a criterion whose id the page before this one had not read back
      delete map[cid][key];
      changed = true;
    });
    if (Object.keys(map[cid]).length === 0) delete map[cid];
  });
  if (changed) _writeIdmap(map);
  if (typeof q.rewrite === 'function') {
    q.rewrite(function (entry: QueueEntry) {
      if (!Array.isArray(entry.blocked_on) || !entry.blocked_on.length) return null;
      return { payload: entry.payload, blockedOn: _blockedLocalIds(entry.endpoint, entry.payload) };
    });
  }
}

/* Rows in a saved array that still have local ids and no pending create get
   one now, before the save's chain runs, so a write made in the same tick
   already waits on them. */
export function _registerLocalRows(
  cid: string,
  kind: string,
  rows: { id?: string | null }[] | null | undefined,
  endpoint: string,
) {
  if (!_isUuid(cid)) return;
  (rows || []).forEach(function (row, idx: number) {
    if (!row || !row.id || _isUuid(row.id)) return;
    if (_resolveKnownId(kind, row.id) !== row.id) return;
    _registerPendingCreate(cid, kind, row.id, endpoint, kind === 'student' ? { rosterPosition: idx } : null);
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _onCreateLanded,
  _onCreateAbandoned,
  _onOutboxEvent,
  _prunePendingCreates,
  _registerLocalRows,
});
