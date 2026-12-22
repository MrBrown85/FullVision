// @ts-check
/* data-pending-ids.ts — Ids made on the device that wait for their server id: the id map, the creates still waiting, which ids may be sent.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _mapIdParams } from './data-map-helpers.ts';
import { _idempotencyKey, _isUuid } from './data-utilities.ts';
import { _pendingLocalCids } from './data-state.ts';
import { _LEARNING_MAP_KINDS } from './data-id-kinds.ts';

/* Local → server id swaps made this session, per course. Scores and statuses
   entered before a new assessment or student got its server id still carry
   the local id, and a write with a local id is never sent. Every score and
   status save moves them onto the server id first, so they are sent then;
   that also catches a click on a page rendered before the swap. */
export var _idRekeys: Record<string, Record<string, string>> = {}; // cid → { localId: serverId }

export function _applyIdRekeysToScores(cid: string, scores: Record<string, FvScoreEntry[]> | null | undefined) {
  var map = _idRekeys[cid];
  if (!map || !scores) return false;
  var changed = false;
  Object.keys(scores).forEach(function (sid) {
    var entries = scores[sid];
    if (!Array.isArray(entries)) return;
    entries.forEach(function (e) {
      if (e && map[e.assessmentId]) {
        e.assessmentId = map[e.assessmentId];
        changed = true;
      }
    });
    if (map[sid]) {
      scores[map[sid]] = (scores[map[sid]] || []).concat(entries);
      delete scores[sid];
      changed = true;
    }
  });
  return changed;
}

export function _applyIdRekeysToStatuses(cid: string, statuses: Record<string, string> | null | undefined) {
  var map = _idRekeys[cid];
  if (!map || !statuses) return false;
  var changed = false;
  Object.keys(statuses).forEach(function (key) {
    var i = key.indexOf(':');
    if (i < 0) return;
    var sid = key.slice(0, i);
    var aid = key.slice(i + 1);
    var next = (map[sid] || sid) + ':' + (map[aid] || aid);
    if (next === key) return;
    if (statuses[next] === undefined) statuses[next] = statuses[key];
    delete statuses[key];
    changed = true;
  });
  return changed;
}

/* ── Pending creates and re-keys (write-path audit, 2026-10-16, §1, 6, 7, 11)

   A row the teacher adds gets a local id until its create_* / upsert_* lands
   and the server names it. Until then every write that mentions the row
   (a score on a new assessment, a note on a new student, a tag under a new
   section) is queued in the outbox with the local id in its payload and
   blocked_on that id, so it waits behind the create and survives a reload.

   fv-idmap-v1 remembers which outbox entry creates which local id:
     { [cid]: { "<kind>:<localId>": { entryId, endpoint, kind, localId, cid,
                                      queued, at, index?, parent?, row? } } }
   Keys carry the kind because the flat learning map gives a section and its
   tag the same local id. It is read through on every access, so two tabs and
   a reloaded page see the same map.

   When the entry succeeds (the outbox's flush:success, which fires after a
   reload too), _onCreateLanded reads the server id from the result and
   _rekey rewrites the cache, the gb-* copy, the server baseline and the
   queued payloads, then the held writes go out. The creates' own .then
   callbacks call the same function, for the direct-send path without the
   outbox; the second caller finds nothing left to do. */
export var _IDMAP_KEY = 'fv-idmap-v1';
export var _idmapRaw: string | null = null;
// What the idmap (fv-idmap-v1) keeps of a create that waits in the outbox, by class then 'kind:localId'.
export interface PendingCreate {
  entryId: string;
  cid: string;
  kind: string;
  localId: string;
  endpoint: string | null;
  queued: boolean;
  at: number;
  /** A row inside save_categories or upsert_rubric: its place in the list. */
  index?: number;
  /** A criterion inside upsert_rubric: the rubric it belongs to. */
  parent?: string;
  /** A student: the place in the roster. */
  rosterPosition?: number;
  /** A course: a copy, so the class can be put back after a reload. */
  row?: FvCourse;
  /** A check inside upsert_rubric: its criterion's place, its level. */
  critIndex?: number;
  level?: number;
  /** What the rubric's save sent, for the read-back of its new rows (shared/rubric-rows-as-sent.ts). */
  sent?: import('./rubric-rows-as-sent.ts').SentCriterion[] | null;
  _serverRubricId?: string;
}
export type PendingCreateMap = Record<string, Record<string, PendingCreate>>;
export var _idmapCache: PendingCreateMap | null = null;

export function _idmap(): PendingCreateMap {
  var raw: string | null = null;
  try {
    raw = localStorage.getItem(_IDMAP_KEY);
  } catch (e) {
    raw = null;
  }
  if (raw !== _idmapRaw || !_idmapCache) {
    _idmapRaw = raw;
    try {
      _idmapCache = (raw && JSON.parse(raw)) || {};
    } catch (e) {
      _idmapCache = {};
    }
    if (!_idmapCache || typeof _idmapCache !== 'object' || Array.isArray(_idmapCache)) _idmapCache = {};
  }
  return _idmapCache;
}

export function _writeIdmap(map: PendingCreateMap) {
  var raw = JSON.stringify(map);
  _idmapCache = map;
  _idmapRaw = raw;
  if (raw === '{}') {
    try {
      localStorage.removeItem(_IDMAP_KEY);
    } catch (e) {
      /* ignore */
    }
    _idmapRaw = null;
    return;
  }
  _safeLSSet(_IDMAP_KEY, raw);
}

export function _newEntryId() {
  var key = _idempotencyKey();
  if (key) return key;
  // RFC 4122 v4 from Math.random: the server wants a uuid, and an entry id
  // doubles as the idempotency key.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function _pendingKey(kind: string, localId: string) {
  return kind + ':' + localId;
}

/* Remember that `localId` (of `kind`, in course `cid`) is created by the
   outbox entry the record names. Returns the existing record when there
   already is one. extra: { index } for a row inside save_categories,
   { parent, index } for a criterion inside upsert_rubric, { row } for a
   course (so the class can be put back after a reload). */
export function _registerPendingCreate(
  cid: string,
  kind: string,
  localId: string | undefined | null,
  endpoint: string | null,
  extra?: (Partial<Omit<PendingCreate, 'entryId'>> & { entryId?: string | null }) | null,
) {
  if (!cid || !kind || !localId || _isUuid(localId)) return null;
  var map = _idmap();
  var course = map[cid] || (map[cid] = {});
  var key = _pendingKey(kind, localId);
  if (course[key]) return course[key];
  var rec: PendingCreate = {
    entryId: (extra && extra.entryId) || _newEntryId(),
    cid: cid,
    kind: kind,
    localId: localId,
    endpoint: endpoint || null,
    queued: false,
    at: Date.now(),
  };
  if (extra) {
    Object.keys(extra).forEach(function (k) {
      if (k !== 'entryId' && (extra as Loose<PendingCreate>)[k] !== undefined)
        (rec as Loose<PendingCreate>)[k] = (extra as Loose<PendingCreate>)[k];
    });
  }
  course[key] = rec;
  _writeIdmap(map);
  return rec;
}

export function _unregisterPendingCreate(rec: Pick<PendingCreate, 'cid' | 'kind' | 'localId'> | null | undefined) {
  if (!rec) return;
  var map = _idmap();
  var course = map[rec.cid];
  if (!course || !course[_pendingKey(rec.kind, rec.localId)]) return;
  delete course[_pendingKey(rec.kind, rec.localId)];
  if (Object.keys(course).length === 0) delete map[rec.cid];
  _writeIdmap(map);
}

export function _markPendingQueued(entryId: string) {
  if (!entryId) return;
  var map = _idmap();
  var changed = false;
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      var rec = map[cid][key];
      if (rec.entryId === entryId && !rec.queued) {
        rec.queued = true;
        changed = true;
      }
    });
  });
  if (changed) _writeIdmap(map);
}

export function _pendingCreateFor(kind: string, localId: string) {
  if (!localId || _isUuid(localId)) return null;
  var map = _idmap();
  var key = _pendingKey(kind, localId);
  var cids = Object.keys(map);
  for (var i = 0; i < cids.length; i++) {
    if (map[cids[i]][key]) return map[cids[i]][key];
  }
  return null;
}

export function _pendingCreatesByEntry(entryId: string | null | undefined) {
  var out: PendingCreate[] = [];
  if (!entryId) return out;
  var map = _idmap();
  Object.keys(map).forEach(function (cid) {
    Object.keys(map[cid]).forEach(function (key) {
      if (map[cid][key].entryId === entryId) out.push(map[cid][key]);
    });
  });
  return out;
}

/* Pending local ids of every kind but course: a write under a local course
   id is replayed by _migrateCourseDataLocalToCanonical, not re-keyed. */
export function _isPendingLocalId(id: unknown) {
  if (!id || typeof id !== 'string' || _isUuid(id)) return false;
  var map = _idmap();
  var cids = Object.keys(map);
  for (var i = 0; i < cids.length; i++) {
    var course = map[cids[i]];
    var keys = Object.keys(course);
    for (var j = 0; j < keys.length; j++) {
      if (course[keys[j]].localId === id && course[keys[j]].kind !== 'course') return true;
    }
  }
  return false;
}

/* An id a write may carry: the server's, or a local one whose create is
   queued (the write waits behind it and is re-keyed when it lands). */
export function _isSendableId(id: unknown) {
  return _isUuid(id) || _isPendingLocalId(id);
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Local ids in this payload whose create is still pending. */
export function _blockedLocalIds(endpoint: string, params: Record<string, unknown> | null | undefined) {
  var ids: string[] = [];
  _mapIdParams(endpoint, params, function (kind: string, value) {
    if (!_isUuid(value) && _pendingCreateFor(kind, value) && ids.indexOf(value) < 0) ids.push(value);
    return value;
  });
  return ids;
}

/* A swap this page already knows for an id of this kind, or the id. Pages
   rendered before the swap still send the old id. */
export function _resolveKnownId(kind: string, id: string) {
  if (!id || _isUuid(id)) return id;
  if (kind === 'person') return id; // named by its student's local id, whose own swap is to the enrolment
  var cids, i;
  if (_LEARNING_MAP_KINDS[kind]) {
    cids = Object.keys(_learningMapIdRemap);
    for (i = 0; i < cids.length; i++) {
      var known = _learningMapIdRemap[cids[i]];
      if (known && known[kind] && known[kind][id]) return known[kind][id];
    }
    return id;
  }
  cids = Object.keys(_idRekeys);
  for (i = 0; i < cids.length; i++) {
    if (_idRekeys[cids[i]] && _idRekeys[cids[i]][id]) return _idRekeys[cids[i]][id];
  }
  return id;
}

export function _applyKnownRekeys(endpoint: string, params: Record<string, unknown>) {
  var mapped = _mapIdParams(endpoint, params, _resolveKnownId);
  if (mapped.changed) {
    Object.keys(mapped.payload).forEach(function (name) {
      params[name] = mapped.payload[name];
    });
  }
  return params;
}

/* Put the server id into every queued payload still naming the local id, and
   release the entries that were waiting only on it. */
export function _rewriteQueuedIds(kind: string, localId: string, serverId: string) {
  var q = window.v2Queue;
  if (!q || typeof q.rewrite !== 'function') return;
  q.rewrite(function (entry: QueueEntry) {
    var mapped = _mapIdParams(entry.endpoint, entry.payload, function (k, value) {
      return k === kind && value === localId ? serverId : value;
    });
    var waiting = Array.isArray(entry.blocked_on) && entry.blocked_on.indexOf(localId) >= 0;
    // A key given at push (a quiz save's 'id:' + its assessment) follows the id too.
    var keyed = entry.key === 'id:' + localId;
    if (!mapped.changed && !waiting && !keyed) return null;
    var next: QueueRewrite = {
      payload: mapped.payload,
      blockedOn: _blockedLocalIds(entry.endpoint, mapped.payload),
    };
    if (keyed) next.key = 'id:' + serverId;
    return next;
  });
}

export function hasPendingLocalCid(cid: string) {
  return !!cid && (_pendingLocalCids.has(cid) || !!_pendingCreateFor('course', cid));
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _applyIdRekeysToScores,
  _applyIdRekeysToStatuses,
  _idmap,
  _writeIdmap,
  _pendingKey,
  _registerPendingCreate,
  _unregisterPendingCreate,
  _pendingCreateFor,
  _pendingCreatesByEntry,
  _isPendingLocalId,
  _isSendableId,
  _blockedLocalIds,
  _resolveKnownId,
  _applyKnownRekeys,
  hasPendingLocalCid,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _idRekeys: { get: () => _idRekeys, set: value => (_idRekeys = value), configurable: true },
  _idmapRaw: { get: () => _idmapRaw, set: value => (_idmapRaw = value) },
  _idmapCache: { get: () => _idmapCache, set: value => (_idmapCache = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _newEntryId: { get: () => _newEntryId, set: value => (_newEntryId = value), configurable: true },
});
