// @ts-check
/* Observations: quick observations, sentence starters, custom tags and the tag resolver.
   Moved from shared/data.js on 2026-11-12 (S19 split, move only). */

/* ── Loading: the server's rows in the per-student shape (moved from shared/data.js, Nov 17) ── */

/* An observation's `dims` are plain string keys: a disposition code
   ('engagement'), a Core Competency ('cc:<id>') or a custom tag
   ('tag:<label>'). They travel to and from the server as observation.dims
   (text[]), so keep only non-empty strings, once each, in order. */
/**
 * @param {unknown} dims
 */
export function _observationDims(dims) {
  /** @type {string[]} */
  var out = [];
  (Array.isArray(dims) ? dims : []).forEach(function (d) {
    if (typeof d === 'string' && d && out.indexOf(d) === -1) out.push(d);
  });
  return out;
}

/* An observation's optional level on its linked competency: 1-4 (Emerging,
   Developing, Proficient, Extending) or null. It is evidence only; no grade
   reads it (docs/DECISIONS.md, "Observations (2026-10-18)"). */
/**
 * @param {unknown} v
 */
export function _observationLevel(v) {
  var n = typeof v === 'string' && v !== '' ? Number(v) : v;
  return typeof n === 'number' && n >= 1 && n <= 4 && Math.floor(n) === n ? n : null;
}

/* The competency (one learning-map tag id) an observation links to, as the
   p_tag_ids array: empty when there is none or the id is neither the
   server's nor a local one whose create is queued (rule 6). */
/**
 * @param {string | null | undefined} competencyId
 */
export function _observationTagIds(competencyId) {
  return competencyId && _isSendableId(competencyId) ? [competencyId] : [];
}

/* The server stores only an observation's assessment_id. The title the
   badge shows comes from the course's assessments, so it is filled in here;
   an assessment that is gone or not loaded leaves the title empty. */
/**
 * @param {string} cid
 */
export function _observationAssessmentTitles(cid) {
  /** @type {Record<string, string>} */
  var titles = {};
  if (!cid) return titles;
  /** @type {FvAssessment[]} */
  var list = [];
  try {
    list = getAssessments(cid) || [];
  } catch (e) {
    list = [];
  }
  list.forEach(function (a) {
    if (a && a.id) titles[a.id] = a.title || '';
  });
  return titles;
}

/* payload: { observations, follow_ups } as get_class_bundle and
   get_observations answer (2026111703). Each follow-up goes under its
   observation, in every student's copy of it, oldest first; it is never an
   observation of its own. */
/**
 * @param {Record<string, any>} payload
 * @param {string} cid
 */
export function _observationsPayloadToBlob(payload, cid) {
  payload = _rpcObject(payload) || payload || {};
  /** @type {Record<string, FvObservation[]>} */
  var blob = {};
  /** @type {Object<string, string>|null} */
  var titles = null;
  var followUps = _followUpsByParent(payload.follow_ups);
  // A withdrawn student's observations stay on the server, out of the class.
  /** @type {Record<string, any>} */
  var withdrawn = cid ? _withdrawnIds(cid) : {};
  (payload.observations || []).forEach(function (/** @type {Record<string, any>} */ ob) {
    var enrollmentIds = ob.enrollment_ids || ob.enrollmentIds || [];
    enrollmentIds.forEach(function (/** @type {string} */ sid) {
      if (!sid || withdrawn[sid]) return;
      if (!blob[sid]) blob[sid] = [];
      /** @type {FvObservation} */
      var entry = {
        id: ob.id,
        text: ob.body || ob.text || '',
        dims: _observationDims(ob.dims),
        sentiment: ob.sentiment || null,
        context: ob.context_type || ob.context || null,
        created: ob.created_at || ob.created || new Date().toISOString(),
        date: _localDayOf(ob.observed_at || ob.created_at || ob.created),
      };
      var tagIds = ob.tag_ids || ob.tagIds || [];
      if (tagIds.length && tagIds[0]) entry.competencyId = tagIds[0];
      var level = _observationLevel(ob.level);
      if (level) entry.level = level;
      if (ob.assessment_id) {
        var t = titles || (titles = _observationAssessmentTitles(cid));
        entry.assignmentContext = { assessmentId: ob.assessment_id, assessmentTitle: t[ob.assessment_id] || '' };
      }
      if (followUps[ob.id]) entry.followUps = followUps[ob.id].map(_cloneFollowUp);
      blob[sid].push(entry);
    });
  });
  return blob;
}

/* get_observations returns at most 200 a page, newest first, and says
   whether more follow. Asking for a bigger page still gets 200. */
export var _OBSERVATION_PAGE = 200;
/**
 * @param {string} cid
 * @param {number} firstPage
 */
export async function _fetchObservationPages(cid, firstPage) {
  /** @type {any[]} */
  var rows = [];
  /** @type {any[]} */
  var followUps = [];
  var v2 = /** @type {any} */ (window).v2;
  for (var page = firstPage; page < firstPage + 500; page++) {
    var res = await v2.getObservations(cid, { filters: {}, page: page, pageSize: _OBSERVATION_PAGE });
    if (res && res.error) throw res.error;
    var data = _rpcObject(res && res.data !== undefined ? res.data : res) || {};
    rows = rows.concat(data.observations || []);
    followUps = followUps.concat(data.follow_ups || []);
    if (!data.has_more) break;
  }
  return { observations: rows, follow_ups: followUps };
}

/**
 * @param {string} cid
 */
export async function _hydrateObservations(cid) {
  try {
    _persistLoadedField(cid, 'observations', _observationsPayloadToBlob(await _fetchObservationPages(cid, 1), cid));
  } catch (e) {
    console.warn('get_observations failed for ' + cid + '; keeping existing observations:', e);
  }
}

/* The class bundle carries the newest 500 observations and the total. The
   older ones are fetched after the class is on screen and added to what is
   there, so an observation written in the meantime is kept. */
/** @type {Record<string, Promise<void> | undefined>} */
export var _olderObservationsLoading = {};
/**
 * @param {string} cid
 * @param {number} loadedCount
 */
export function _loadOlderObservations(cid, loadedCount) {
  if (_olderObservationsLoading[cid]) return;
  var firstPage = Math.floor(loadedCount / _OBSERVATION_PAGE) + 1;
  _olderObservationsLoading[cid] = _fetchObservationPages(cid, firstPage)
    .then(function (pages) {
      var current = _cloneValue(getQuickObs(cid) || {}) || {};
      /** @type {Record<string, boolean>} */
      var have = {};
      Object.keys(current).forEach(function (sid) {
        (current[sid] || []).forEach(function (/** @type {FvObservation} */ ob) {
          if (ob && ob.id) have[sid + '|' + ob.id] = true;
        });
      });
      var older = _observationsPayloadToBlob(pages, cid);
      var added = false;
      Object.keys(older).forEach(function (sid) {
        older[sid].forEach(function (ob) {
          if (have[sid + '|' + ob.id]) return;
          (current[sid] = current[sid] || []).push(ob);
          added = true;
        });
      });
      if (!added) return;
      _persistLoadedField(cid, 'observations', current);
      if (cid === getActiveCourse()) _invalidateAndRerender();
    })
    .catch(function (e) {
      console.warn('Older observations failed to load for ' + cid + ':', e);
    })
    .finally(function () {
      delete _olderObservationsLoading[cid];
    });
}

/* ── Quick Observations — in-the-moment capture ─────────── */
/**
 * @param {string} cid
 * @returns {Record<string, FvObservation[]>}
 */
export function getQuickObs(cid) {
  if (_cache.observations[cid] !== undefined) return _cache.observations[cid];
  try {
    return JSON.parse(/** @type {string} */ (localStorage.getItem('gb-quick-obs-' + cid))) || {};
  } catch (e) {
    console.warn('Observations parse fallback:', e);
    return {};
  }
}
/**
 * @param {string} cid
 * @param {Record<string, FvObservation[]>} obj
 */
export function saveQuickObs(cid, obj) {
  _saveCourseField('observations', cid, obj);
}

/* The student's list itself, newest first. It is sorted in place, so it is
   sorted once: a list already in order is handed back as it is. */
/**
 * @param {string} cid
 * @param {string} sid
 * @returns {any[]} The student's list itself. any[] because teacher-mobile/sweep.js reads its .find as always found.
 */
export function getStudentQuickObs(cid, sid) {
  const list = getQuickObs(cid)[sid] || [];
  for (let i = 1; i < list.length; i++) {
    if ((list[i].created || '').localeCompare(list[i - 1].created || '') > 0) {
      return list.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
    }
  }
  return list;
}

/**
 * @param {string} cid
 */
/**
 * @param {string} cid
 * @returns {(FvObservation & { studentId: string })[]}
 */
export function getAllQuickObs(cid) {
  const all = getQuickObs(cid);
  /** @type {(FvObservation & { studentId: string })[]} */
  const flat = [];
  for (const sid of Object.keys(all)) {
    (all[sid] || []).forEach(ob => flat.push({ ...ob, studentId: sid }));
  }
  return flat.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
}

/* link: optional { competencyId, level } — one learning-map tag id and a
   1-4 level on it. */
/* templateId: the sentence starter it was written from, if any. */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} text
 * @param {string[] | null | undefined} dims
 * @param {string | null | undefined} sentiment
 * @param {string | null | undefined} context
 * @param {{ assessmentId: string, assessmentTitle?: string } | null | undefined} [assignmentContext]
 * @param {{ competencyId?: string, level?: unknown } | null | undefined} [link]
 * @param {string | null | undefined} [templateId]
 */
export function addQuickOb(cid, sid, text, dims, sentiment, context, assignmentContext, link, templateId) {
  const all = getQuickObs(cid);
  if (!all[sid]) all[sid] = [];
  /** @type {FvObservation} */
  const entry = {
    id: 'qo_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    text: text.trim(),
    dims: dims || [],
    created: new Date().toISOString(),
    date: getTodayStr(),
  };
  if (sentiment) entry.sentiment = sentiment;
  if (context) entry.context = context;
  if (assignmentContext) entry.assignmentContext = assignmentContext;
  if (link && link.competencyId) {
    entry.competencyId = link.competencyId;
    var level = _observationLevel(link.level);
    if (level) entry.level = level;
  }
  if (templateId) entry.templateId = templateId;
  all[sid].push(entry);
  _cache.observations[cid] = all;
  var lsOk = _safeLSSet('gb-quick-obs-' + cid, JSON.stringify(all));
  _markLocalWrite('observations', cid);
  if (_writesEnabled()) {
    _persistObservationCreate(cid, sid, entry);
  }
  if (templateId) noteObservationTemplateUse(templateId);
  _broadcastChange(cid, 'observations');
  return lsOk;
}

/* The current id of an observation a page may still hold by its local id
   (the create may have landed and re-keyed it since). */
/**
 * @param {string | null} cid
 * @param {string} id
 */
export function resolveObservationId(cid, id) {
  return _resolveKnownId('observation', id);
}

/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} obId
 */
export function deleteQuickOb(cid, sid, obId) {
  const all = getQuickObs(cid);
  if (!all[sid]) return;
  all[sid] = all[sid].filter(o => o.id !== obId);
  _cache.observations[cid] = all;
  _safeLSSet('gb-quick-obs-' + cid, JSON.stringify(all));
  _markLocalWrite('observations', cid);
  if (_writesEnabled()) {
    _persistObservationDelete(cid, obId);
  }
  _broadcastChange(cid, 'observations');
}

/* Delete every observation linked to an assessment via assignmentContext.
   Used by the assignment-delete UI flows in both page-assignments.js (full
   inline editor) and page-gradebook.js (context menu). Returns the number
   of removed observations.

   Why this exists: observations reference assessments through a JSON
   `assignmentContext` field (not a real FK), so DB-level FK cascade from
   `assessment` does not reach them. Without this helper, a deleted
   assessment leaves orphaned observation rows on the server with a stale
   assessmentId that reappear on reload (P6.5 audit, 2026-05-01). */
/**
 * @param {string} cid
 * @param {string} aid
 */
export function deleteAssessmentObservations(cid, aid) {
  if (!cid || !aid) return 0;
  const all = getQuickObs(cid);
  /** @type {string[]} */
  const removedIds = [];
  let touched = false;
  Object.keys(all).forEach(function (sid) {
    const before = (all[sid] || []).length;
    all[sid] = (all[sid] || []).filter(function (o) {
      const matches = o && o.assignmentContext && o.assignmentContext.assessmentId === aid;
      if (matches && o.id) removedIds.push(o.id);
      return !matches;
    });
    if (all[sid].length !== before) touched = true;
  });
  if (!touched) return 0;
  // Persist the trimmed blob to LS + cache.
  saveQuickObs(cid, all);
  // Dispatch delete_observation for each removed observation that has a
  // canonical UUID. Locally-created observations not yet synced have local
  // string ids; _persistObservationDelete skips those.
  if (_writesEnabled()) {
    removedIds.forEach(function (obId) {
      _persistObservationDelete(cid, obId);
    });
  }
  return removedIds.length;
}

/**
 * @param {string} cid
 * @param {any} sid
 * @param {any} obId
 * @param {{ text?: string, dims?: string[], sentiment?: string | null, context?: string | null, competencyId?: string | null, level?: unknown }} updates
 */
export function updateQuickOb(cid, sid, obId, updates) {
  const all = getQuickObs(cid);
  if (!all[sid]) return false;
  const ob = all[sid].find(o => o.id === obId);
  if (!ob) return false;
  if (updates.text !== undefined) ob.text = updates.text.trim();
  if (updates.dims !== undefined) ob.dims = updates.dims;
  if (updates.sentiment !== undefined) ob.sentiment = updates.sentiment || null;
  // An observation from a reflection keeps that context for good: it is
  // what keeps the student's words out of every report (ruling 110,
  // isReflectionObservation in shared/constants.js). No screen can lift it.
  if (updates.context !== undefined && !isReflectionObservation(ob)) ob.context = updates.context || null;
  var competencyChanged = false;
  if (updates.competencyId !== undefined) {
    var nextComp = updates.competencyId || null;
    competencyChanged = nextComp !== (ob.competencyId || null);
    if (nextComp) ob.competencyId = nextComp;
    else delete ob.competencyId;
  }
  if (updates.level !== undefined) {
    var nextLevel = _observationLevel(updates.level);
    if (nextLevel) ob.level = nextLevel;
    else delete ob.level;
  }
  // A level belongs to a competency.
  if (!ob.competencyId) delete ob.level;
  ob.modified = new Date().toISOString();
  _cache.observations[cid] = all;
  var lsOk = _safeLSSet('gb-quick-obs-' + cid, JSON.stringify(all));
  _markLocalWrite('observations', cid);
  if (_writesEnabled()) {
    _persistObservationUpdate(cid, ob, { competencyChanged: competencyChanged });
  }
  _broadcastChange(cid, 'observations');
  return lsOk;
}

/* v2 create_observation(p_course_id, p_body, p_sentiment, p_context_type,
   p_assessment_id, p_enrollment_ids uuid[], p_tag_ids uuid[],
   p_custom_tag_ids uuid[], p_idempotency_key, p_dims text[],
   p_level smallint, p_template_id uuid) → uuid */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {FvObservation} entry
 */
export function _persistObservationCreate(cid, sid, entry) {
  if (!_isUuid(cid) || !_isSendableId(sid)) return;
  // The observation's own local id is re-keyed when the create lands, so an
  // edit or delete made before then waits for it instead of being dropped.
  var rec = _registerPendingCreate(cid, 'observation', entry.id, 'create_observation');
  var ctxAsmt =
    entry.assignmentContext && _isUuid(entry.assignmentContext.assessmentId)
      ? entry.assignmentContext.assessmentId
      : null;
  // entry.dims are string keys, not learning-map tag ids, so they go in
  // p_dims (observation.dims). The linked competency is a learning-map tag
  // and goes in p_tag_ids (observation_tag).
  var tagIds = _observationTagIds(entry.competencyId);
  /** @type {Record<string, any>} */
  var params = {
    p_course_id: cid,
    p_body: entry.text || '',
    p_sentiment: entry.sentiment || null,
    p_context_type: entry.context || null,
    p_assessment_id: ctxAsmt,
    p_enrollment_ids: [sid],
    p_tag_ids: tagIds,
    p_custom_tag_ids: [],
    p_dims: _observationDims(entry.dims),
    p_level: tagIds.length ? _observationLevel(entry.level) : null,
  };
  // The starter counts toward Times Used once it has a server id; one still
  // waiting for its own create is left out.
  var tplId = entry.templateId ? _resolveKnownId('observationTemplate', entry.templateId) : null;
  if (_isUuid(tplId)) params.p_template_id = tplId;
  _trackPendingSync(
    _writeRpc('create_observation', params, {
      retryKey: 'create_observation:' + entry.id,
      entryId: rec ? rec.entryId : undefined,
    }).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error) {
        if (res.error.handledSessionExpired || res.error.cancelled) return;
        console.warn('create_observation failed:', res.error);
        return;
      }
      if (rec) _onCreateLanded(rec.entryId, res.data);
    }),
  );
}

/* v2 update_observation(p_id, p_patch jsonb, p_enrollment_ids, p_tag_ids,
   p_custom_tag_ids). Null join-array params leave that set alone; empty
   array wipes it. Here we always pass null so we don't disturb membership
   unless the caller explicitly wants to. The dims and level always go in
   the patch, so removing the last tag clears them on the server too. The
   competency (p_tag_ids) is sent only when it changed, so a learning-map
   link made elsewhere is left alone otherwise. */
/**
 * @param {string} cid
 * @param {FvObservation} ob
 * @param {Record<string, any>} opts
 */
export function _persistObservationUpdate(cid, ob, opts) {
  if (!_isSendableId(ob.id)) return;
  var tagIds = _observationTagIds(ob.competencyId);
  /** @type {Record<string, any>} */
  var patch = {
    body: ob.text || '',
    sentiment: ob.sentiment || null,
    context_type: ob.context || null,
    dims: _observationDims(ob.dims),
    level: tagIds.length ? _observationLevel(ob.level) : null,
  };
  if (ob.assignmentContext && _isUuid(ob.assignmentContext.assessmentId)) {
    patch.assessment_id = ob.assignmentContext.assessmentId;
  }
  _trackPendingSync(
    _writeRpc(
      'update_observation',
      {
        p_id: ob.id,
        p_patch: patch,
        p_enrollment_ids: null,
        p_tag_ids: opts && opts.competencyChanged ? tagIds : null,
        p_custom_tag_ids: null,
      },
      {
        retryKey: 'update_observation:' + ob.id,
      },
    ).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error && !res.error.handledSessionExpired) console.warn('update_observation failed:', res.error);
    }),
  );
}

/* v2 delete_observation(p_id). FK cascade handles observation_student /
   observation_tag / observation_custom_tag / term_rating_observation. */
/**
 * @param {string} cid
 * @param {string} obId
 */
export function _persistObservationDelete(cid, obId) {
  if (!_isSendableId(obId)) return;
  var sb = getSupabase();
  if (!sb) return;
  _trackPendingSync(
    _writeRpc('delete_observation', { p_id: obId }).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error) console.warn('delete_observation failed:', res.error);
    }),
  );
}

/* ── Follow-ups (docs/DECISIONS.md, "Observation follow-ups") ───────────
   Dated entries under one observation: { id, kind, text, created, date,
   modified }, kept oldest first on the observation itself as `followUps`
   (in every student's copy of it). Nothing that reads observations for a
   report, a grade, the Comment Bank or the student page looks at
   `followUps`, so a follow-up reaches none of them. A follow-up has the
   observation's students and its Private; on the server it is an
   observation row with follow_up_of set and no students of its own
   (migrations/2026111703_observation_follow_ups.sql). A Concern with a
   Resolved follow-up is closed. */
/** @type {Record<string, boolean>} */
export var _FOLLOW_UP_KINDS = { called_home: true, spoke_with_student: true, still_happening: true, resolved: true };
/**
 * @param {string | null | undefined} kind
 */
export function _followUpKind(kind) {
  return kind && _FOLLOW_UP_KINDS[kind] ? kind : null;
}
/**
 * @param {FvFollowUp} f
 */
export function _cloneFollowUp(f) {
  return Object.assign({}, f);
}
/**
 * @param {FvFollowUp[]} list
 */
export function _sortFollowUps(list) {
  return list.sort(function (a, b) {
    return (a.created || '').localeCompare(b.created || '');
  });
}
/* follow_ups rows from the server → { parentId: [follow-up] }. */
/**
 * @param {any[]} rows
 */
export function _followUpsByParent(rows) {
  /** @type {Object<string, any[]>} */
  var out = {};
  (Array.isArray(rows) ? rows : []).forEach(function (f) {
    if (!f || !f.id || !f.follow_up_of) return;
    (out[f.follow_up_of] = out[f.follow_up_of] || []).push({
      id: f.id,
      kind: _followUpKind(f.kind),
      text: f.body || '',
      created: f.created_at || new Date().toISOString(),
      date: _localDayOf(f.created_at),
    });
  });
  Object.keys(out).forEach(function (k) {
    _sortFollowUps(out[k]);
  });
  return out;
}

/* Every student's copy of one observation (one per student it names). */
/**
 * @param {string | null} cid
 * @param {string} obId
 */
export function _observationCopies(cid, obId) {
  var all = getQuickObs(/** @type {string} */ (cid));
  /** @type {FvObservation[]} */
  var out = [];
  Object.keys(all).forEach(function (sid) {
    (all[sid] || []).forEach(function (ob) {
      if (ob && ob.id === obId) out.push(ob);
    });
  });
  return out;
}

/**
 * @param {string} cid
 */
export function _saveFollowUps(cid) {
  var all = getQuickObs(cid);
  _cache.observations[cid] = all;
  var lsOk = _safeLSSet('gb-quick-obs-' + cid, JSON.stringify(all));
  _markLocalWrite('observations', cid);
  _broadcastChange(cid, 'observations');
  return lsOk;
}

/* The observation's follow-ups, oldest first (a copy of the list). */
/**
 * @param {string | null} cid
 * @param {string} obId
 */
export function getObservationFollowUps(cid, obId) {
  var copies = _observationCopies(cid, resolveObservationId(cid, obId));
  return _sortFollowUps(((copies[0] && copies[0].followUps) || []).slice());
}

/**
 * @param {FvObservation} ob
 */
export function isObservationResolved(ob) {
  return (
    !!ob &&
    (ob.followUps || []).some(function (f) {
      return f && f.kind === 'resolved';
    })
  );
}

/* A Concern with no Resolved follow-up. */
/**
 * @param {FvObservation} ob
 */
export function isOpenConcern(ob) {
  return !!ob && ob.sentiment === 'concern' && !isObservationResolved(ob);
}

/* The class's open concerns, once each, newest first, as getAllQuickObs
   gives them (with studentId; one for several students names the first). */
/**
 * @param {string} cid
 */
export function getOpenConcerns(cid) {
  /** @type {Record<string, boolean>} */
  var seen = {};
  return getAllQuickObs(cid).filter(function (ob) {
    if (!isOpenConcern(ob) || seen[ob.id]) return false;
    seen[ob.id] = true;
    return true;
  });
}

/* kind: one of the four, or null; text: the teacher's words. One of the two
   is needed. Returns the new follow-up, or null. */
/**
 * @param {string} cid
 * @param {string} obId
 * @param {string | null | undefined} kind
 * @param {string | null | undefined} text
 */
export function addObservationFollowUp(cid, obId, kind, text) {
  obId = resolveObservationId(cid, obId);
  var copies = _observationCopies(cid, obId);
  kind = _followUpKind(kind);
  text = String(text || '').trim();
  if (!copies.length || (!kind && !text)) return null;
  var entry = {
    id: 'fu_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    kind: kind,
    text: text,
    created: new Date().toISOString(),
    date: getTodayStr(),
  };
  copies.forEach(function (ob) {
    ob.followUps = (ob.followUps || []).concat([_cloneFollowUp(entry)]);
  });
  _saveFollowUps(cid);
  if (_writesEnabled()) _persistFollowUpCreate(cid, obId, entry);
  return entry;
}

/**
 * @param {string} cid
 * @param {string} obId
 * @param {string} fuId
 * @param {(f: FvFollowUp) => void} fn
 */
export function _eachFollowUpCopy(cid, obId, fuId, fn) {
  var found = false;
  _observationCopies(cid, resolveObservationId(cid, obId)).forEach(function (ob) {
    (ob.followUps || []).forEach(function (f) {
      if (f && f.id === fuId) {
        fn(f);
        found = true;
      }
    });
  });
  return found;
}

/**
 * @param {string} cid
 * @param {string} obId
 * @param {string} fuId
 * @param {string | null | undefined} kind
 * @param {string | null | undefined} text
 */
export function updateObservationFollowUp(cid, obId, fuId, kind, text) {
  fuId = resolveObservationId(cid, fuId);
  kind = _followUpKind(kind);
  text = String(text || '').trim();
  if (!kind && !text) return false;
  var stamp = new Date().toISOString();
  var found = _eachFollowUpCopy(cid, obId, fuId, function (f) {
    f.kind = kind;
    f.text = text;
    f.modified = stamp;
  });
  if (!found) return false;
  _saveFollowUps(cid);
  if (_writesEnabled() && _isSendableId(fuId)) {
    _trackPendingSync(
      _writeRpc(
        'update_observation_follow_up',
        { p_id: fuId, p_body: text, p_kind: kind },
        { retryKey: 'update_observation_follow_up:' + fuId },
      ).then(function (/** @type {Record<string, any>} */ res) {
        if (res.error && !res.error.handledSessionExpired)
          console.warn('update_observation_follow_up failed:', res.error);
      }),
    );
  }
  return true;
}

/**
 * @param {string} cid
 * @param {string} obId
 * @param {string} fuId
 */
export function deleteObservationFollowUp(cid, obId, fuId) {
  fuId = resolveObservationId(cid, fuId);
  if (!_eachFollowUpCopy(cid, obId, fuId, function () {})) return false;
  _observationCopies(cid, resolveObservationId(cid, obId)).forEach(function (ob) {
    ob.followUps = (ob.followUps || []).filter(function (f) {
      return f && f.id !== fuId;
    });
    if (!ob.followUps.length) delete ob.followUps;
  });
  _saveFollowUps(cid);
  // A follow-up is an observation row on the server: the same delete.
  if (_writesEnabled()) _persistObservationDelete(cid, fuId);
  return true;
}

/* v2 create_observation_follow_up(p_follow_up_of, p_body, p_kind,
   p_idempotency_key, p_created_at) → uuid. The follow-up's local id is re-keyed when it
   lands (rule 6). A parent still waiting for its own create is a local id
   here: the outbox holds this behind it and puts in its server id. */
/**
 * @param {string} cid
 * @param {string} parentId
 * @param {FvFollowUp} entry
 */
export function _persistFollowUpCreate(cid, parentId, entry) {
  if (!_isUuid(cid) || !_isSendableId(parentId)) return;
  var rec = _registerPendingCreate(cid, 'observation', entry.id, 'create_observation_follow_up');
  _trackPendingSync(
    _writeRpc(
      'create_observation_follow_up',
      // p_created_at: when it was saved here, so one sent later keeps its day.
      { p_follow_up_of: parentId, p_body: entry.text || '', p_kind: entry.kind || null, p_created_at: entry.created },
      { retryKey: 'create_observation_follow_up:' + entry.id, entryId: rec ? rec.entryId : undefined },
    ).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error) {
        if (res.error.handledSessionExpired || res.error.cancelled) return;
        console.warn('create_observation_follow_up failed:', res.error);
        return;
      }
      if (rec) _onCreateLanded(rec.entryId, res.data);
    }),
  );
}

/* ── Public v2 observation helpers (Phase 4.4) ─────────────────── */

/* Richer create that accepts multi-student targeting + tag + custom-tag
   membership, mirroring the Pass B §10.1 capture-bar payload. */
/** @type {(params: { courseId: string, body?: string, sentiment?: string | null, contextType?: string | null, assessmentId?: string | null, enrollmentIds?: string[], tagIds?: string[], customTagIds?: string[], localId?: string }) => Promise<RpcResult<'create_observation'> | undefined>} */
export const createObservationRich = function (params) {
  params = params || {};
  if (!_isUuid(params.courseId)) return Promise.resolve();
  return _trackPendingSync(
    _writeRpc(
      'create_observation',
      {
        p_course_id: params.courseId,
        p_body: params.body || '',
        p_sentiment: params.sentiment || null,
        p_context_type: params.contextType || null,
        p_assessment_id: _isUuid(params.assessmentId) ? params.assessmentId : null,
        p_enrollment_ids: (params.enrollmentIds || []).filter(_isUuid),
        p_tag_ids: (params.tagIds || []).filter(_isUuid),
        p_custom_tag_ids: (params.customTagIds || []).filter(_isUuid),
      },
      {
        retryKey:
          'create_observation:' +
          ((params.localId || params.body || '') + ':' + (params.enrollmentIds || []).join(',')),
      },
    ).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error && !res.error.handledSessionExpired) console.warn('create_observation failed:', res.error);
      return res;
    }),
  );
};

/** @type {(obId: string, patch: import('../types/database').Json | null | undefined, joins?: { enrollmentIds?: string[], tagIds?: string[], customTagIds?: string[] }) => Promise<RpcResult<'update_observation'> | undefined>} */
export const updateObservationRich = function (obId, patch, joins) {
  if (!_isUuid(obId)) return Promise.resolve();
  joins = joins || {};
  return _trackPendingSync(
    _writeRpc(
      'update_observation',
      {
        p_id: obId,
        p_patch: patch || {},
        p_enrollment_ids: joins.enrollmentIds ? joins.enrollmentIds.filter(_isUuid) : null,
        p_tag_ids: joins.tagIds ? joins.tagIds.filter(_isUuid) : null,
        p_custom_tag_ids: joins.customTagIds ? joins.customTagIds.filter(_isUuid) : null,
      },
      {
        retryKey: 'update_observation:' + obId,
      },
    ).then(function (/** @type {Record<string, any>} */ res) {
      if (res.error && !res.error.handledSessionExpired) console.warn('update_observation failed:', res.error);
      return res;
    }),
  );
};

/* ── Sentence starters (observation_template) ─────────────────────────────
   The teacher's one list of starters, used in every class: the capture
   strip's "/" menu and "+ Starter" chip, the phone's quick menu, and My
   Sentence Starters (migrations/20261022_teacher_sentence_starters.sql). A
   row is { id, text, sentiment, context, dims, uses }; the list order is the
   order on My Sentence Starters, and the menus sort by uses (Times Used,
   every class). The list loads with any class bundle and saves like modules:
   it is diffed against the server baseline and each changed row goes out
   through the outbox. A new row has a local id ('ot…') until its upsert
   lands. It is kept under one scope, not a class: the cid arguments below
   are only for callers that still pass one. */
/** @type {Record<string, boolean>} */
export var _TEMPLATE_SENTIMENTS = { strength: true, growth: true, concern: true, note: true };
export var _STARTER_SCOPE = 'teacher';

/**
 * @param {Record<string, any>} row
 */
export function _cleanObservationTemplate(row) {
  row = row || {};
  /** @type {string[]} */
  var dims = [];
  (Array.isArray(row.dims) ? row.dims : []).forEach(function (k) {
    if (k && typeof k === 'string' && dims.indexOf(k) < 0) dims.push(k);
  });
  return {
    id: row.id,
    text: String(row.text || '').trim(),
    sentiment: _TEMPLATE_SENTIMENTS[row.sentiment] ? row.sentiment : null,
    context: row.context || null,
    dims: dims,
    uses: Math.max(0, Number(row.uses) || 0),
  };
}

/* A class's custom tags ('tag:<label>') don't exist in the teacher's other
   classes, so a starter doesn't keep them. */
/**
 * @param {string[] | null | undefined} dims
 */
export function _starterDims(dims) {
  return (dims || []).filter(function (k) {
    return !/^tag:/.test(k);
  });
}

/**
 * @param {any[]} rows
 */
export function _observationTemplatesFromServer(rows) {
  return (rows || [])
    .filter(function (r) {
      return r && r.id;
    })
    .map(function (r) {
      return _cleanObservationTemplate({
        id: r.id,
        text: r.body,
        sentiment: r.default_sentiment,
        context: r.default_context_type,
        dims: r.default_dims,
        uses: r.use_count,
      });
    });
}

/* This device's list. Before starters belonged to the teacher, each class
   kept its own (gb-obs-templates-<cid>); the first read folds those into
   one, one row per wording, without custom tags. A signed-in teacher's list
   then comes from the server with the next class bundle. */
export function _foldClassStarters() {
  /** @type {FvObsTemplate[]} */
  var out = [];
  /** @type {Record<string, boolean>} */
  var seen = {};
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf('gb-obs-templates-') !== 0 || key === 'gb-obs-templates-' + _STARTER_SCOPE) continue;
      (_safeParseLS(key, []) || []).forEach(function (/** @type {Record<string, any>} */ t) {
        var norm = String((t && t.text) || '')
          .trim()
          .toLowerCase();
        if (!norm || seen[norm]) return;
        seen[norm] = true;
        out.push(_cleanObservationTemplate(Object.assign({}, t, { dims: _starterDims(t.dims) })));
      });
    }
  } catch (e) {
    /* storage unavailable: start empty */
  }
  return out;
}

export function getObservationTemplates() {
  var scope = _STARTER_SCOPE;
  if (_cache.observationTemplates[scope] !== undefined) return _cache.observationTemplates[scope] || [];
  var list = _safeParseLS('gb-obs-templates-' + scope, null);
  if (!Array.isArray(list)) {
    list = _foldClassStarters();
    if (list.length) _safeLSSet('gb-obs-templates-' + scope, JSON.stringify(list));
  }
  _cache.observationTemplates[scope] = list;
  return list;
}

/* Returns false when this device's storage refused the list. */
/**
 * @param {string | null | undefined} cid
 * @param {FvObsTemplate[]} arr
 */
export function saveObservationTemplates(cid, arr) {
  var scope = _STARTER_SCOPE;
  arr = (arr || []).map(function (t) {
    return _cleanObservationTemplate(Object.assign({}, t, { dims: _starterDims(t && t.dims) }));
  });
  var prev = _loadPersistedCourseFieldSnapshot(
    'observationTemplates',
    scope,
    (_cache.observationTemplates && _cache.observationTemplates[scope]) || [],
  );
  var lsOk = _saveCourseField('observationTemplates', scope, arr);
  if (!_writesEnabled()) return lsOk;
  arr.forEach(function (t) {
    if (!t.id || _isUuid(t.id) || _resolveKnownId('observationTemplate', t.id) !== t.id) return;
    _registerPendingCreate(scope, 'observationTemplate', t.id, 'upsert_observation_template');
  });
  _persistObservationTemplatesToCanonical(scope, prev, arr);
  return lsOk;
}

/* An observation was written from this starter: count it here until the
   next bundle brings the server's count (observation.template_id). */
/**
 * @param {string} id
 */
export function noteObservationTemplateUse(id) {
  var list = getObservationTemplates();
  var i = _templateIndex(list, null, id);
  if (i < 0) return;
  list = list.slice();
  list[i] = Object.assign({}, list[i], { uses: (list[i].uses || 0) + 1 });
  _saveCourseField('observationTemplates', _STARTER_SCOPE, list);
  if (_hasServerState('observationTemplates', _STARTER_SCOPE)) {
    var base = _serverStateOr('observationTemplates', _STARTER_SCOPE, []).slice();
    var bi = _templateIndex(base, null, id);
    if (bi >= 0) base[bi] = Object.assign({}, base[bi], { uses: list[i].uses });
    _rememberServerState('observationTemplates', _STARTER_SCOPE, base);
  }
}

/* The menus' order: most used first, then the list order. */
export function getObservationTemplatesByUse() {
  return /** @type {FvObsTemplate[]} */ (getObservationTemplates())
    .map(function (t, i) {
      return { t: t, i: i };
    })
    .sort(function (a, b) {
      return (b.t.uses || 0) - (a.t.uses || 0) || a.i - b.i;
    })
    .map(function (x) {
      return x.t;
    });
}

/** @type {Record<string, Promise<any>>} */
export var _templateSaveQueue = {};

/**
 * @param {FvObsTemplate} before
 * @param {FvObsTemplate} after
 * @param {number} beforeIdx
 * @param {number} afterIdx
 */
export function _observationTemplateChanged(before, after, beforeIdx, afterIdx) {
  return (
    (before.text || '') !== (after.text || '') ||
    (before.sentiment || null) !== (after.sentiment || null) ||
    (before.context || null) !== (after.context || null) ||
    JSON.stringify(before.dims || []) !== JSON.stringify(after.dims || []) ||
    beforeIdx !== afterIdx
  );
}

/**
 * @param {string} cid
 * @param {FvObsTemplate[]} prev
 * @param {FvObsTemplate[]} arr
 */
export function _persistObservationTemplatesToCanonical(cid, prev, arr) {
  if (!getSupabase()) return;
  var tail = _templateSaveQueue[cid] || Promise.resolve();
  var next = tail.then(function () {
    var hasBaseline = _hasServerState('observationTemplates', cid);
    prev = _serverStateOr('observationTemplates', cid, prev) || [];
    arr = _cache.observationTemplates[cid] || arr;
    /** @type {Record<string, number>} */
    var prevIdx = {};
    prev.forEach(function (t, i) {
      if (t && t.id) prevIdx[_resolveKnownId('observationTemplate', t.id)] = i;
    });
    /** @type {Record<string, boolean>} */
    var kept = {};
    /** @type {Promise<any>[]} */
    var ops = [];
    arr.forEach(function (t, idx) {
      if (!t || !t.id) return;
      var id = _resolveKnownId('observationTemplate', t.id);
      kept[id] = true;
      var pi = prevIdx[id];
      var p = pi != null ? prev[pi] : null;
      var rec = _isUuid(id)
        ? null
        : _registerPendingCreate(cid, 'observationTemplate', id, 'upsert_observation_template');
      var landedOrQueued = !rec || rec.queued;
      // Against a confirmed baseline, an unchanged starter needs no write.
      if (hasBaseline && p && landedOrQueued && !_observationTemplateChanged(p, t, pi, idx)) return;
      var payload = {
        id: id,
        body: t.text,
        defaultSentiment: t.sentiment,
        defaultContextType: t.context,
        defaultDims: t.dims || [],
        displayOrder: idx,
      };
      if (rec && !rec.queued) {
        // The create. Edits made before it lands go out as updates naming the
        // local id; they wait behind it and are re-keyed when it lands.
        payload.id = null;
        ops.push(
          window.upsertObservationTemplate(cid, payload, { entryId: rec.entryId }).then(function (res) {
            if (res && !res.error) _onCreateLanded(rec.entryId, res.data);
          }),
        );
      } else {
        ops.push(window.upsertObservationTemplate(cid, payload));
      }
    });
    prev.forEach(function (t) {
      if (!t || !t.id) return;
      var id = _resolveKnownId('observationTemplate', t.id);
      if (kept[id]) return;
      if (_isUuid(id)) {
        ops.push(window.deleteObservationTemplate(id));
        return;
      }
      var rec = _pendingCreateFor('observationTemplate', id);
      if (rec && rec.queued) ops.push(window.deleteObservationTemplate(id));
    });
    // A starter removed before its create was sent: nothing to undo on the
    // server, so forget its local id.
    /** @typedef {Record<string, Record<string, { kind?: string; queued?: boolean; localId?: string }>>} PendingCreates */
    var pending = /** @type {PendingCreates} */ (/** @type {unknown} */ (_idmap()))[cid] || {};
    Object.keys(pending).forEach(function (key) {
      var rec = pending[key];
      if (rec && rec.kind === 'observationTemplate' && !rec.queued && !kept[/** @type {string} */ (rec.localId)])
        _unregisterPendingCreate(rec);
    });
    _rememberServerState('observationTemplates', cid, arr);
    return Promise.all(ops).catch(function (/** @type {unknown} */ err) {
      console.warn('Sentence starter sync failed for one or more rows:', err);
    });
  });
  _templateSaveQueue[cid] = _trackPendingSync(next);
  return _templateSaveQueue[cid];
}

export function _newObservationTemplateId() {
  return 'ot' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* Add starters at the end of the class's list. rows: [{ text, sentiment,
   context, dims }]. Returns the new rows, or null when storage refused. */
/**
 * @param {string | null | undefined} cid
 * @param {Record<string, any>[]} rows
 */
export function addObservationTemplates(cid, rows) {
  var added = (rows || [])
    .map(function (r) {
      return _cleanObservationTemplate(Object.assign({}, r, { id: _newObservationTemplateId() }));
    })
    .filter(function (t) {
      return t.text;
    });
  if (!added.length) return [];
  var ok = saveObservationTemplates(
    cid,
    /** @type {(cid?: string | null) => ReturnType<typeof getObservationTemplates>} */ (getObservationTemplates)(
      cid,
    ).concat(added),
  );
  return ok === false ? null : added;
}

/**
 * @param {string | null | undefined} cid
 * @param {Record<string, any>} row
 */
export function addObservationTemplate(cid, row) {
  var added = addObservationTemplates(cid, [row]);
  return added && added.length ? added[0] : null;
}

/**
 * @param {FvObsTemplate[]} list
 * @param {string | null | undefined} cid
 * @param {string} id
 */
export function _templateIndex(list, cid, id) {
  var want = _resolveKnownId('observationTemplate', id);
  for (var i = 0; i < list.length; i++) {
    if (
      list[i].id === id ||
      list[i].id === want ||
      _resolveKnownId('observationTemplate', /** @type {string} */ (list[i].id)) === want
    )
      return i;
  }
  return -1;
}

/**
 * @param {string | null | undefined} cid
 * @param {string} id
 * @param {Record<string, any>} patch
 */
export function updateObservationTemplate(cid, id, patch) {
  var list = /** @type {(cid?: string | null) => ReturnType<typeof getObservationTemplates>} */ (
    getObservationTemplates
  )(cid).slice();
  var i = _templateIndex(list, cid, id);
  if (i < 0) return false;
  list[i] = _cleanObservationTemplate(Object.assign({}, list[i], patch || {}, { id: list[i].id }));
  return saveObservationTemplates(cid, list);
}

/**
 * @param {string | null | undefined} cid
 * @param {string} id
 */
export function removeObservationTemplate(cid, id) {
  var list = /** @type {(cid?: string | null) => ReturnType<typeof getObservationTemplates>} */ (
    getObservationTemplates
  )(cid).slice();
  var i = _templateIndex(list, cid, id);
  if (i < 0) return false;
  list.splice(i, 1);
  return saveObservationTemplates(cid, list);
}

/* dir -1 moves the starter up one place, +1 down. */
/**
 * @param {string | null | undefined} cid
 * @param {string} id
 * @param {number} dir
 */
export function moveObservationTemplate(cid, id, dir) {
  var list = /** @type {(cid?: string | null) => ReturnType<typeof getObservationTemplates>} */ (
    getObservationTemplates
  )(cid).slice();
  var i = _templateIndex(list, cid, id);
  var j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return false;
  var t = list[i];
  list[i] = list[j];
  list[j] = t;
  return saveObservationTemplates(cid, list);
}

/* The current id of a starter a page may still hold by its local id. */
/**
 * @param {string | null | undefined} cid
 * @param {string} id
 */
export function resolveObservationTemplateId(cid, id) {
  return _resolveKnownId('observationTemplate', id);
}

/* The RPCs. p_default_dims null leaves a starter's tags alone on update. */
/* p_course_id is unused by the server since starters became the teacher's. */
/** @type {(cid: string, payload: { id?: string | null, body?: string, defaultSentiment?: string | null, defaultContextType?: string | null, displayOrder?: number | string | null, defaultDims?: string[] | null }, options?: any) => Promise<RpcResult<'upsert_observation_template'> | undefined>} */
export const upsertObservationTemplate = function (cid, payload, options) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  payload = payload || {};
  return _writeRpc(
    'upsert_observation_template',
    _stampIdempotencyKey('upsert_observation_template', {
      p_id: _isSendableId(payload.id) ? payload.id : null,
      p_course_id: _isUuid(cid) ? cid : null,
      p_body: payload.body || '',
      p_default_sentiment: payload.defaultSentiment || null,
      p_default_context_type: payload.defaultContextType || null,
      p_display_order: payload.displayOrder != null ? Number(payload.displayOrder) : null,
      p_default_dims: Array.isArray(payload.defaultDims) ? payload.defaultDims.slice() : null,
    }),
    options,
  ).then(function (/** @type {Record<string, any>} */ res) {
    if (res && res.error && !res.error.handledSessionExpired)
      console.warn('upsert_observation_template failed:', res.error);
    return res;
  });
};

/** @type {(tplId: string) => Promise<RpcResult<'delete_observation_template'> | undefined>} */
export const deleteObservationTemplate = function (tplId) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isSendableId(tplId)) return Promise.resolve();
  return _writeRpc('delete_observation_template', { p_id: tplId }).then(
    function (/** @type {Record<string, any>} */ res) {
      if (res && res.error && !res.error.handledSessionExpired)
        console.warn('delete_observation_template failed:', res.error);
      return res;
    },
  );
};

/* Custom tag direct RPC wrappers. Used by addCustomTag/removeCustomTag-driven
   flows via _persistCustomTagsToCanonical, and exposed for direct callers. */
/** @type {(cid: string, label: string) => Promise<RpcResult<'create_custom_tag'> | undefined>} */
export const createCustomTag = function (cid, label) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isUuid(cid)) return Promise.resolve();
  return _writeRpc(
    'create_custom_tag',
    _stampIdempotencyKey('create_custom_tag', { p_course_id: cid, p_label: label || '' }),
  ).then(function (/** @type {Record<string, any>} */ res) {
    if (res.error) console.warn('create_custom_tag failed:', res.error);
    var id = res && res.data;
    if (id && label) {
      if (!_customTagIds[cid]) _customTagIds[cid] = {};
      _customTagIds[cid][label] = id;
    }
    return res;
  });
};

/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} dim
 */
export function getQuickObsByDim(cid, sid, dim) {
  return getStudentQuickObs(cid, sid).filter(o => (o.dims || []).includes(dim));
}

/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} assessId
 */
export function getAssignmentObs(cid, sid, assessId) {
  return getStudentQuickObs(cid, sid).filter(o => o.assignmentContext && o.assignmentContext.assessmentId === assessId);
}
/**
 * @param {string} cid
 * @param {string} sid
 */
export function getStudentAssignmentFeedback(cid, sid) {
  return getStudentQuickObs(cid, sid).filter(o => !!o.assignmentContext);
}
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} assessId
 */
export function hasAssignmentFeedback(cid, sid, assessId) {
  return getAssignmentObs(cid, sid, assessId).length > 0;
}

/* ── Custom Tags — user-defined observation tags ─────────── */
/**
 * @param {string} cid
 */
/**
 * @param {string} cid
 * @returns {string[]}
 */
export function getCustomTags(cid) {
  if (_cache.customTags[cid] !== undefined) return _cache.customTags[cid];
  try {
    return JSON.parse(/** @type {string} */ (localStorage.getItem('gb-custom-tags-' + cid))) || [];
  } catch (e) {
    console.warn('CustomTags parse fallback:', e);
    return [];
  }
}
/** @type {Record<string, Promise<any>>} */
export var _customTagSaveQueue = {};
/* Per-course label→uuid cache, populated from create_custom_tag responses.
   Lets removeCustomTag dispatch a delete_custom_tag(p_id) for tags created
   in the current session. Tags that pre-existed (loaded from server) won't
   have an entry here; those fall through to delete_custom_tag_by_label. */
/** @type {Record<string, Record<string, string>>} */
export var _customTagIds = {};

/**
 * @param {string} cid
 * @param {string[]} arr
 */
export function saveCustomTags(cid, arr) {
  var prev = _loadPersistedCourseFieldSnapshot('customTags', cid, (_cache.customTags && _cache.customTags[cid]) || []);
  _saveCourseField('customTags', cid, arr);
  if (!_writesEnabled() || !_isUuid(cid)) return;
  if (!arr) return;
  _persistCustomTagsToCanonical(cid, prev, arr);
}

/**
 * @param {string} cid
 * @param {string[]} prev
 * @param {string[]} arr
 */
export function _persistCustomTagsToCanonical(cid, prev, arr) {
  var sb = getSupabase();
  if (!sb) return;
  var tail = _customTagSaveQueue[cid] || Promise.resolve();
  var next = tail.then(function () {
    prev = _serverStateOr('customTags', cid, prev);
    arr = _cache.customTags[cid] || arr;
    _rememberServerState('customTags', cid, arr);
    /** @type {Record<string, boolean>} */
    var prevSet = {};
    (prev || []).forEach(function (l) {
      prevSet[l] = true;
    });
    /** @type {Record<string, boolean>} */
    var nextSet = {};
    (arr || []).forEach(function (l) {
      nextSet[l] = true;
    });
    /** @type {Promise<any>[]} */
    var ops = [];
    // Adds — labels in next that weren't in prev.
    (arr || []).forEach(function (label) {
      if (!label || prevSet[label]) return;
      ops.push(
        _writeRpc('create_custom_tag', _stampIdempotencyKey('create_custom_tag', { p_course_id: cid, p_label: label }))
          .then(function (/** @type {Record<string, any>} */ res) {
            if (res.error) {
              console.warn('create_custom_tag failed:', res.error);
              return;
            }
            // Cache the canonical uuid so a later remove can dispatch a
            // by-id delete rather than the label-fallback variant.
            var id = res && res.data;
            if (id) {
              if (!_customTagIds[cid]) _customTagIds[cid] = {};
              _customTagIds[cid][label] = id;
            }
          })
          .catch(function (/** @type {unknown} */ err) {
            console.warn('Custom tag sync failed for label', label, ':', err);
          }),
      );
    });
    // Deletes — labels in prev that aren't in next.
    (prev || []).forEach(function (label) {
      if (!label || nextSet[label]) return;
      var knownId = _customTagIds[cid] && _customTagIds[cid][label];
      if (knownId && _isUuid(knownId)) {
        ops.push(
          _writeRpc('delete_custom_tag', { p_id: knownId })
            .then(function (/** @type {Record<string, any>} */ res) {
              if (res.error) console.warn('delete_custom_tag failed:', res.error);
              else if (_customTagIds[cid]) delete _customTagIds[cid][label];
            })
            .catch(function (/** @type {unknown} */ err) {
              console.warn('Custom tag delete sync failed for label', label, ':', err);
            }),
        );
      } else {
        // Cross-session delete: uuid not cached locally. Use the label
        // fallback so the canonical row is still removed.
        ops.push(
          _writeRpc('delete_custom_tag_by_label', { p_course_id: cid, p_label: label })
            .then(function (/** @type {Record<string, any>} */ res) {
              if (res.error) console.warn('delete_custom_tag_by_label failed:', res.error);
            })
            .catch(function (/** @type {unknown} */ err) {
              console.warn('Custom tag label-delete sync failed for label', label, ':', err);
            }),
        );
      }
    });
    return Promise.all(ops);
  });
  _customTagSaveQueue[cid] = _trackPendingSync(next);
  return _customTagSaveQueue[cid];
}
/**
 * @param {string} cid
 * @param {string} label
 */
export function addCustomTag(cid, label) {
  const tags = getCustomTags(cid);
  const norm = label.trim();
  if (!norm || tags.includes(norm)) return norm;
  tags.push(norm);
  tags.sort((a, b) => a.localeCompare(b));
  saveCustomTags(cid, tags);
  return norm;
}
/**
 * @param {string} cid
 * @param {string} label
 */
export function removeCustomTag(cid, label) {
  saveCustomTags(
    cid,
    getCustomTags(cid).filter(t => t !== label),
  );
}

/* ── Tag resolver — unified display info for any tag type ── */
/**
 * @param {string} tagStr
 */
export function resolveTag(tagStr) {
  if (tagStr.startsWith('cc:')) {
    const cc = getCoreCompetency(tagStr.slice(3));
    if (cc) return { key: tagStr, label: cc.label, group: cc.group, color: cc.color, type: 'cc' };
    return { key: tagStr, label: tagStr.slice(3), group: '', color: 'var(--text-3)', type: 'cc' };
  }
  if (tagStr.startsWith('tag:')) {
    return { key: tagStr, label: tagStr.slice(4), group: 'Custom', color: '#8b5cf6', type: 'custom' };
  }
  if (/** @type {Record<string, string>} */ (OBS_LABELS)[tagStr]) {
    return {
      key: tagStr,
      label: /** @type {Record<string, string>} */ (OBS_LABELS)[tagStr],
      color: 'var(--text-2)',
      type: 'dim',
    };
  }
  return { key: tagStr, label: tagStr, group: '', color: 'var(--text-3)', type: 'unknown' };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _observationDims,
  _observationLevel,
  _observationTagIds,
  _observationAssessmentTitles,
  _observationsPayloadToBlob,
  _OBSERVATION_PAGE,
  _fetchObservationPages,
  _hydrateObservations,
  _olderObservationsLoading,
  _loadOlderObservations,
  saveQuickObs,
  resolveObservationId,
  deleteAssessmentObservations,
  updateQuickOb,
  _persistObservationCreate,
  _FOLLOW_UP_KINDS,
  _followUpKind,
  _cloneFollowUp,
  _sortFollowUps,
  _followUpsByParent,
  _observationCopies,
  _saveFollowUps,
  isObservationResolved,
  isOpenConcern,
  _eachFollowUpCopy,
  updateObservationFollowUp,
  _persistFollowUpCreate,
  _TEMPLATE_SENTIMENTS,
  _STARTER_SCOPE,
  _cleanObservationTemplate,
  _starterDims,
  _observationTemplatesFromServer,
  _foldClassStarters,
  saveObservationTemplates,
  noteObservationTemplateUse,
  _observationTemplateChanged,
  _persistObservationTemplatesToCanonical,
  _newObservationTemplateId,
  addObservationTemplates,
  _templateIndex,
  updateObservationTemplate,
  removeObservationTemplate,
  moveObservationTemplate,
  resolveObservationTemplateId,
  _customTagSaveQueue,
  _customTagIds,
  saveCustomTags,
  _persistCustomTagsToCanonical,
  createObservationRich,
  updateObservationRich,
  upsertObservationTemplate,
  deleteObservationTemplate,
  createCustomTag,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getQuickObs: { get: () => getQuickObs, set: value => (getQuickObs = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getStudentQuickObs: { get: () => getStudentQuickObs, set: value => (getStudentQuickObs = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getAllQuickObs: { get: () => getAllQuickObs, set: value => (getAllQuickObs = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  addQuickOb: { get: () => addQuickOb, set: value => (addQuickOb = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  deleteQuickOb: { get: () => deleteQuickOb, set: value => (deleteQuickOb = value), configurable: true },
  _persistObservationUpdate: {
    get: () => _persistObservationUpdate,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_persistObservationUpdate = value),
    configurable: true,
  },
  _persistObservationDelete: {
    get: () => _persistObservationDelete,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_persistObservationDelete = value),
    configurable: true,
  },
  getObservationFollowUps: {
    get: () => getObservationFollowUps,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getObservationFollowUps = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getOpenConcerns: { get: () => getOpenConcerns, set: value => (getOpenConcerns = value), configurable: true },
  addObservationFollowUp: {
    get: () => addObservationFollowUp,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (addObservationFollowUp = value),
    configurable: true,
  },
  deleteObservationFollowUp: {
    get: () => deleteObservationFollowUp,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (deleteObservationFollowUp = value),
    configurable: true,
  },
  getObservationTemplates: {
    get: () => getObservationTemplates,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getObservationTemplates = value),
    configurable: true,
  },
  getObservationTemplatesByUse: {
    get: () => getObservationTemplatesByUse,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getObservationTemplatesByUse = value),
    configurable: true,
  },
  _templateSaveQueue: { get: () => _templateSaveQueue, set: value => (_templateSaveQueue = value), configurable: true },
  addObservationTemplate: {
    get: () => addObservationTemplate,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (addObservationTemplate = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getQuickObsByDim: { get: () => getQuickObsByDim, set: value => (getQuickObsByDim = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getAssignmentObs: { get: () => getAssignmentObs, set: value => (getAssignmentObs = value), configurable: true },
  getStudentAssignmentFeedback: {
    get: () => getStudentAssignmentFeedback,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getStudentAssignmentFeedback = value),
    configurable: true,
  },
  hasAssignmentFeedback: {
    get: () => hasAssignmentFeedback,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (hasAssignmentFeedback = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getCustomTags: { get: () => getCustomTags, set: value => (getCustomTags = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  addCustomTag: { get: () => addCustomTag, set: value => (addCustomTag = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  removeCustomTag: { get: () => removeCustomTag, set: value => (removeCustomTag = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  resolveTag: { get: () => resolveTag, set: value => (resolveTag = value), configurable: true },
});
