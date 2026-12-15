// @ts-check
/* Assessments: getAssessments and saveAssessments, the save to the server (create, update, delete, collab), window.duplicateAssessment,
   window.saveAssessmentTags, window.saveCollab and _cleanOrphanedScores. Moved from shared/data.js on 2026-11-12 (S19 split, move only). */
/* No @returns: a list typed FvAssessment[] makes every caller's .find() possibly undefined, which
   adds strict errors to teacher/*.js and shared/work-wall.js. Callers in shared/data*.js cast the result to FvAssessment[]. */
import { ClassCopies } from './class-copies.js';
import { _dropGradeReturnsNotIn } from './data-server-rows.js';
import { _serverKeepsRows } from './data-draft-returned.js';

/** @param {string} cid */
export function getAssessments(cid) {
  if (_cache.assessments[cid] !== undefined) return _cache.assessments[cid];
  try {
    return JSON.parse(/** @type {string} */ (ClassCopies.get('assessments', cid))) || [];
  } catch (e) {
    console.warn('Assessments parse fallback:', e);
    return [];
  }
}

/* Drafts (Colin, Nov 16 2026): a piece saved as a Draft is seen only on
   the Assignments page until the teacher assigns it. It takes no grades, so
   nothing counts it, and every other screen lists getAssignedAssessments:
   the gradebook, the phone, reports, Preview as Student. Students never get
   it (the student page's functions leave out is_draft rows). */
/** @param {FvAssessment | null | undefined} a */
export function isDraftAssessment(a) {
  return !!(a && a.isDraft);
}

/* The class's work without its Drafts. The class's own list when it has no
   Draft (so nothing kept against that list is lost), and the same filtered
   list while its Drafts stay the same. Read only: never save what this
   returns, since saveAssessments deletes what a list leaves out. */
export var _assignedLists = new WeakMap();
/** @param {string} cid */
export function getAssignedAssessments(cid) {
  var all = getAssessments(cid) || [];
  var sig = '';
  for (var i = 0; i < all.length; i++) if (all[i] && all[i].isDraft) sig += all[i].id + ',';
  if (!sig) return all;
  var held = _assignedLists.get(all);
  if (held && held.sig === sig && held.len === all.length) return held.out;
  var out = /** @type {FvAssessment[]} */ (all).filter(function (a) {
    return !(a && a.isDraft);
  });
  _assignedLists.set(all, { sig: sig, len: all.length, out: out });
  return out;
}

/* Lookups on the class's list of work, asked for each cell of a draw. Each
   is kept with the list it was made from, the one this page holds
   (_cache.assessments), and checked against it on every ask: the list and
   its pieces are changed in place (the assessment form, a re-key), so being
   the same list is not enough. A list read fresh from this device's storage
   on each ask gets the old way, as before. */

// A piece by id: list → { len, rekeyed, at: Map of id → index of its first place }.
export var _assessmentIndexes = new WeakMap();
// Counts up when a piece's id is changed in place (_rekeyField), which the length does not show.
export var _assessmentsRekeyed = 0;
/**
 * @param {string} cid
 * @param {string} aid
 */
export function _assessmentInClass(cid, aid) {
  var held = _cache.assessments[cid];
  var list = held === undefined ? getAssessments(cid) || [] : held || [];
  var byId = function (/** @type {any} */ a) {
    return a && a.id === aid;
  };
  if (held === undefined || !Array.isArray(list) || typeof aid !== 'string') return list.find(byId);
  var index = _assessmentIndexes.get(list);
  if (!index || index.len !== list.length || index.rekeyed !== _assessmentsRekeyed) {
    index = { len: list.length, rekeyed: _assessmentsRekeyed, at: new Map() };
    for (var i = 0; i < list.length; i++) {
      var id = list[i] && list[i].id;
      if (typeof id === 'string' && !index.at.has(id)) index.at.set(id, i);
    }
    _assessmentIndexes.set(list, index);
  }
  var at = index.at.get(aid);
  if (at !== undefined && list[at] && list[at].id === aid) return list[at];
  // Not where it was, or not there: the old way, and the index is made again next time it is stale.
  var found = list.find(byId);
  if (found || at !== undefined) _assessmentIndexes.delete(list);
  return found;
}

/* What _migrateRubricScoreKeys keys a scores object to: the class's rubrics'
   revision and which work is scored on which rubric. The same string is given
   while the list and the fields it is made from are as they were, so an
   unchanged class builds nothing; every field it reads is checked each time. */
export var _rubricSigs = new WeakMap(); // list → { rev, sig, seen: [piece, id, rubricId, rubric_id, scoreMode, score_mode, …] }
/**
 * @param {string} cid
 * @param {number} rev
 */
export function _rubricWorkSig(cid, rev) {
  var held = _cache.assessments[cid];
  var list = held === undefined ? getAssessments(cid) : held;
  var kept = held !== undefined && Array.isArray(list) ? _rubricSigs.get(list) : null;
  if (kept && kept.rev === rev && kept.seen.length === list.length * 6) {
    var same = true;
    for (var i = 0, k = 0; same && i < list.length; i++, k += 6) {
      var a = list[i];
      same =
        a === kept.seen[k] &&
        (!a ||
          (a.id === kept.seen[k + 1] &&
            a.rubricId === kept.seen[k + 2] &&
            a.rubric_id === kept.seen[k + 3] &&
            a.scoreMode === kept.seen[k + 4] &&
            a.score_mode === kept.seen[k + 5]));
    }
    if (same) return kept.sig;
  }
  var sig = String(rev);
  (list || []).forEach(function (/** @type {any} */ a) {
    var rubricId = a && (a.rubricId || a.rubric_id);
    if (rubricId && !isPointsScored(a)) sig += '|' + a.id + '=' + rubricId;
  });
  if (held !== undefined && Array.isArray(list)) {
    /** @type {any[]} */
    var seen = [];
    for (var j = 0; j < list.length; j++) {
      var b = list[j];
      seen.push(b, b && b.id, b && b.rubricId, b && b.rubric_id, b && b.scoreMode, b && b.score_mode);
    }
    _rubricSigs.set(list, { rev: rev, sig: sig, seen: seen });
  }
  return sig;
}
/* A piece of work loaded from the server carries the server's snake_case
   copies of some fields beside the app's own (score_mode beside scoreMode,
   and so on); the editors change only the camelCase one. Readers take the
   camelCase field and fall back to the snake_case one when it is empty, so
   a field cleared in an edit (work switched from points to proficiency,
   a due date taken off) read as it was at the load. Each snake_case copy a
   row holds is made to agree with its camelCase field; a copy the row does
   not hold is not added, and a row that already agrees is not touched. */
/** @param {FvAssessment[] | null | undefined} list */
export function _assessmentFieldsAgree(list) {
  (list || []).forEach(function (a) {
    if (!a || typeof a !== 'object') return;
    /**
     * @param {string} snake
     * @param {unknown} value
     * @param {(x: unknown, y: unknown) => boolean} [same]
     */
    function agree(snake, value, same) {
      if (!(snake in a)) return;
      if (same ? same(a[snake], value) : (a[snake] == null ? null : a[snake]) === value) return;
      a[snake] = value;
    }
    /** @param {unknown} v */
    var empty = function (v) {
      return v == null || v === '' ? null : v;
    };
    if ('scoreMode' in a) agree('score_mode', a.scoreMode || 'proficiency');
    if ('maxPoints' in a) {
      agree(
        'max_points',
        a.maxPoints == null || /** @type {unknown} */ (a.maxPoints) === '' ? null : Number(a.maxPoints),
        function (x, y) {
          return (x == null || x === '' ? null : Number(x)) === y;
        },
      );
    }
    if (Array.isArray(a.tagIds)) {
      agree('tag_ids', a.tagIds, function (x, y) {
        return JSON.stringify(x || []) === JSON.stringify(y);
      });
    }
    if ('categoryId' in a)
      agree('category_id', empty(a.categoryId), function (x, y) {
        return empty(x) === y;
      });
    if ('dueDate' in a)
      agree('due_date', empty(a.dueDate), function (x, y) {
        return empty(x) === y;
      });
    if ('date' in a)
      agree('assigned_at', empty(a.date), function (x, y) {
        return empty(x) === y;
      });
    if ('rubricId' in a) {
      agree('rubric_id', empty(a.rubricId), function (x, y) {
        return empty(x) === y;
      });
      agree('has_rubric', !!a.rubricId);
    }
    if ('collaboration' in a) {
      agree('collab_mode', _canonicalCollabModeFromAssessment(a));
      agree('collab_config', _collabConfigFromAssessment(a), function (x, y) {
        return JSON.stringify(x || null) === JSON.stringify(y || null);
      });
    }
  });
  return list;
}

/**
 * @param {string} cid
 * @param {FvAssessment[]} arr
 */
export function saveAssessments(cid, arr) {
  _assessmentFieldsAgree(arr);
  _tidyGroupRows(cid, arr); // row ids and students no longer on the piece come off (shared/data-group-rows.js)
  var prev = _loadPersistedCourseFieldSnapshot(
    'assessments',
    cid,
    (_cache.assessments && _cache.assessments[cid]) || [],
  );
  _saveCourseField('assessments', cid, arr);
  if (_writesEnabled() && _isUuid(cid)) _registerLocalRows(cid, 'assessment', arr, 'create_assessment');
  if (arr.length < prev.length) _cleanOrphanedScores(cid, arr);
  // A class that has no server id yet is replayed by
  // _migrateCourseDataLocalToCanonical when it gets one.
  if (!_writesEnabled() || !_isUuid(cid)) return;
  if (!cid || !arr) return;
  _persistAssessmentsToCanonical(cid, prev, arr);
  // Draft and Returned: a change to a piece of work can change its rows on
  // the server with no grade saved (its scoring moved to or from DIBELS,
  // which has no Draft or Returned; the work deleted). Read them once the
  // change has landed. Nothing for a class whose student page is off.
  if (_serverKeepsRows(cid)) _refreshGradeReturnsSoon(cid);
}

/* Per-course save lock for assessments; see _studentSaveQueue for why the
   diff waits for the earlier dispatch, not the earlier answer. */
/** @type {Record<string, Promise<unknown>>} */
export var _assessmentSaveQueue = {}; // cid → Promise of every save so far landing
/** @type {Record<string, Promise<unknown>>} */
export var _assessmentDispatchQueue = {}; // cid → Promise of the last diff being dispatched

/**
 * @param {string} cid
 * @param {FvAssessment[]} prev
 * @param {FvAssessment[]} arr
 */
export function _persistAssessmentsToCanonical(cid, prev, arr) {
  var sb = getSupabase();
  if (!sb) return;
  var tail = _assessmentDispatchQueue[cid] || Promise.resolve();
  /** @type {Promise<unknown> | null} */
  var landed = null;
  var dispatched = tail.then(function () {
    var before = /** @type {FvAssessment[]} */ (_serverStateOr('assessments', cid, prev));
    var after = /** @type {FvAssessment[]} */ (_cache.assessments[cid] || arr);
    /** @type {Record<string, FvAssessment>} */
    var prevById = {};
    before.forEach(function (a) {
      if (a && a.id) prevById[a.id] = a;
    });
    /** @type {Record<string, FvAssessment>} */
    var arrById = {};
    after.forEach(function (a) {
      if (a && a.id) arrById[a.id] = a;
    });

    /** @type {Promise<unknown>[]} */
    var ops = [];

    // Adds
    after.forEach(function (a) {
      if (a && a.id && !prevById[a.id]) {
        ops.push(_canonicalCreateAssessment(sb, cid, a));
      } else if (a && a.id) _dropUnqueuedPending('assessment', a.id);
    });
    // Deletes. A row whose create is still queued is simply not created; one
    // already sent is deleted by its server id once that is known.
    before.forEach(function (a) {
      if (!a || !a.id || arrById[a.id]) return;
      var target = _cancelPendingCreateOrResolve(cid, 'assessment', a.id);
      if (target) ops.push(_canonicalDeleteAssessment(sb, cid, target));
    });
    // Updates. An edit to a row whose create is still queued waits behind it.
    // Against a server baseline only the changed fields go, so a stale copy
    // can't revert another device's edits; without one, the whole row.
    var hasBase = _hasServerState('assessments', cid);
    after.forEach(function (a) {
      var p = a && a.id ? prevById[a.id] : null;
      if (!p || !_isSendableId(a.id)) return;
      if (_assessmentChanged(p, a)) {
        ops.push(_canonicalUpdateAssessment(sb, cid, a.id, a, hasBase ? p : null));
      }
    });

    _rememberServerState('assessments', cid, after);
    landed = Promise.all(ops).catch(function (err) {
      console.warn('Assessment sync to canonical RPCs failed for one or more rows:', err);
    });
  });
  _assessmentDispatchQueue[cid] = dispatched;
  var earlier = _assessmentSaveQueue[cid] || Promise.resolve();
  _assessmentSaveQueue[cid] = _trackPendingSync(
    Promise.all([
      earlier,
      dispatched.then(function () {
        return landed;
      }),
    ]).then(function () {}),
  );
  return _assessmentSaveQueue[cid];
}

/**
 * @param {FvAssessment} a
 * @param {FvAssessment} b
 */
export function _assessmentChanged(a, b) {
  return (
    (a.title || '') !== (b.title || '') ||
    (a.date || '') !== (b.date || '') ||
    (a.dateAssigned || '') !== (b.dateAssigned || '') ||
    (a.dueDate || '') !== (b.dueDate || '') ||
    (a.description || '') !== (b.description || '') ||
    (a.type || '') !== (b.type || '') ||
    (a.categoryId || a.category_id || '') !== (b.categoryId || b.category_id || '') ||
    (a.scoreMode || '') !== (b.scoreMode || '') ||
    (a.collaboration || '') !== (b.collaboration || '') ||
    JSON.stringify(a.pairs || []) !== JSON.stringify(b.pairs || []) ||
    JSON.stringify(a.groups || []) !== JSON.stringify(b.groups || []) ||
    JSON.stringify(a.excludedStudents || []) !== JSON.stringify(b.excludedStudents || []) ||
    (a.groupCount || 0) !== (b.groupCount || 0) ||
    JSON.stringify(a.gradedSeparately || []) !== JSON.stringify(b.gradedSeparately || []) ||
    JSON.stringify(a.groupGradeAside || {}) !== JSON.stringify(b.groupGradeAside || {}) ||
    _groupRowsSig(a) !== _groupRowsSig(b) ||
    (a.maxPoints || 0) !== (b.maxPoints || 0) ||
    (a.weight || 1) !== (b.weight || 1) ||
    (a.evidenceType || '') !== (b.evidenceType || '') ||
    (a.notes || '') !== (b.notes || '') ||
    (a.rubricId || '') !== (b.rubricId || '') ||
    (a.moduleId || '') !== (b.moduleId || '') ||
    (a.copyGroup || '') !== (b.copyGroup || '') ||
    !!a.isDraft !== !!b.isDraft ||
    !!a.studentsSeeFactored !== !!b.studentsSeeFactored ||
    _coreCompetencyIdsOf(a.coreCompetencyIds).join() !== _coreCompetencyIdsOf(b.coreCompetencyIds).join() ||
    Number(a.display_order || 0) !== Number(b.display_order || 0) ||
    JSON.stringify(a.tagIds || []) !== JSON.stringify(b.tagIds || [])
  );
}

/** @param {string | null | undefined} mode */
export function _localCollabModeFromCanonical(mode) {
  if (mode === 'pairs') return 'pair';
  if (mode === 'groups') return 'group';
  if (mode === 'none') return 'individual';
  return mode || 'individual';
}

/** @param {B20CollabSource | null | undefined} a */
export function _canonicalCollabModeFromAssessment(a) {
  var mode = a && (a.collaboration || a.collabMode);
  if (mode === 'pair' || mode === 'pairs') return 'pairs';
  if (mode === 'group' || mode === 'groups') return 'groups';
  return 'none';
}

/** @param {B20CollabSource} a */
export function _collabConfigFromAssessment(a) {
  /** @type {B20CollabConfig} */
  var config = {};
  if (a && Array.isArray(a.pairs) && a.pairs.length) config.pairs = a.pairs;
  if (a && Array.isArray(a.groups) && a.groups.length) config.groups = a.groups;
  if (a && Array.isArray(a.excludedStudents) && a.excludedStudents.length) config.excludedStudents = a.excludedStudents;
  // The group panel's Number of Groups, kept even before any groups are made.
  if (_canonicalCollabModeFromAssessment(a) === 'groups' && a.groupCount > 0) config.groupCount = a.groupCount;
  if (a && Array.isArray(a.gradedSeparately) && a.gradedSeparately.length) config.gradedSeparately = a.gradedSeparately;
  // The group's grade, kept while every member is Missing or Excused.
  if (a && a.groupGradeAside && Object.keys(a.groupGradeAside).length) config.groupGradeAside = a.groupGradeAside;
  if (a) _groupRowsIntoConfig(a, config); // the rows graded for each student, and members apart on one (data-group-rows.js)
  return Object.keys(config).length ? config : null;
}

/**
 * @param {FvSupabase | null} sb
 * @param {string} assessmentId
 * @param {FvAssessment} a
 */
export function _persistAssessmentCollab(sb, assessmentId, a) {
  if (!sb || !_isSendableId(assessmentId)) return Promise.resolve();
  var mode = _canonicalCollabModeFromAssessment(a);
  var config = mode === 'none' ? null : _groupRowsSendable(_collabConfigFromAssessment(a)); // no local ids
  return _writeRpc('save_collab', { p_id: assessmentId, p_mode: mode, p_config: config }).then(
    function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('save_collab failed:', res.error, assessmentId);
      return res;
    },
  );
}

/* v2 create_assessment — explicit positional params.  tagIds passed as uuid[].
   Returns the new assessment id; client patches its cached row to swap in the
   canonical uuid so subsequent saves hit update_assessment, not re-create. */
/**
 * @param {FvSupabase | null} sb
 * @param {string} cid
 * @param {FvAssessment} a
 */
export function _canonicalCreateAssessment(sb, cid, a) {
  var localId = a.id;
  var tagIds = (a.tagIds || []).filter(_isUuid);
  /** @type {B20CreateAssessmentParams} */
  var params = {
    p_course_id: cid,
    p_title: a.title || '',
    p_category_id: _isUuid(a.categoryId) ? a.categoryId : null,
    p_description: a.description || null,
    p_date_assigned: a.dateAssigned || a.date || null,
    p_due_date: a.dueDate || null,
    p_score_mode: a.scoreMode || 'proficiency',
    p_max_points: a.maxPoints != null ? Number(a.maxPoints) : null,
    p_weight: a.weight != null ? Number(a.weight) : 1.0,
    p_evidence_type: a.evidenceType || null,
    p_rubric_id: _isUuid(a.rubricId) ? a.rubricId : null,
    p_module_id: _isUuid(a.moduleId) ? a.moduleId : null,
    p_tag_ids: tagIds,
  };
  // Only sent when set, so a page from before copies existed (and the
  // function before migration 20261018) keeps working unchanged.
  if (_isUuid(a.copyGroup)) params.p_copy_group = a.copyGroup;
  // Likewise only when ticked (migration 20261027).
  var coreIds = _coreCompetencyIdsOf(a.coreCompetencyIds);
  if (coreIds.length) params.p_core_competency_ids = coreIds;
  // Likewise only for a Draft (migration 2026111701).
  if (a.isDraft) params.p_is_draft = true;
  // Likewise only when switched on (migration 2026111808).
  if (a.studentsSeeFactored) params.p_students_see_factored = true;
  var rec = _registerPendingCreate(cid, 'assessment', localId, 'create_assessment');
  var created = _writeRpc('create_assessment', params, { entryId: rec ? rec.entryId : undefined }).then(
    function (/** @type {B20WriteResult} */ res) {
      if (res.error) {
        if (!res.error.cancelled) console.warn('create_assessment failed:', res.error, a);
        return;
      }
      // Re-keys cache, gb-assessments, baseline, scores, statuses… and sends
      // what waited on the local id. Already done when the outbox reported
      // success.
      if (rec) _onCreateLanded(rec.entryId, res.data);
    },
  );
  // Collaboration settings go right behind the create, re-keyed when it
  // lands, so they are not lost with this page. create_assessment defaults
  // to no collaboration, so only a real mode is sent.
  if (_canonicalCollabModeFromAssessment(a) !== 'none' && rec) {
    return Promise.all([created, _persistAssessmentCollab(sb, localId, a)]);
  }
  return created;
}

/* The keys of `patch` whose value differs from `basePatch`'s. */
/**
 * @param {Record<string, unknown>} patch
 * @param {Record<string, unknown>} basePatch
 */
export function _changedPatch(patch, basePatch) {
  /** @type {Record<string, unknown>} */
  var out = {};
  Object.keys(patch).forEach(function (k) {
    if (JSON.stringify(patch[k]) !== JSON.stringify(basePatch[k])) out[k] = patch[k];
  });
  return out;
}

/* v2 update_assessment(p_id, p_patch jsonb, p_tag_ids uuid[]).
   The server leaves alone every patch key left out, and the tag set when
   p_tag_ids is left out. With `base` (the server baseline row) only what
   differs from it is sent: changed patch keys, the tag list if it changed,
   and save_collab if collaboration changed. Nothing changed, nothing sent.
   Without `base`, everything. */
/**
 * @param {FvSupabase | null} sb
 * @param {string} cid
 * @param {string} assessmentId
 * @param {FvAssessment} a
 * @param {FvAssessment | null} base
 */
export function _canonicalUpdateAssessment(sb, cid, assessmentId, a, base) {
  var tagIds = (a.tagIds || []).filter(_isUuid);
  /** @type {Record<string, unknown>} */
  var patch = _assessmentPatchOf(a);
  var sendTags = true;
  var sendCollab = true;
  if (base) {
    patch = _changedPatch(patch, _assessmentPatchOf(base));
    sendTags = JSON.stringify(tagIds) !== JSON.stringify((base.tagIds || []).filter(_isUuid));
    sendCollab =
      _canonicalCollabModeFromAssessment(a) !== _canonicalCollabModeFromAssessment(base) ||
      JSON.stringify(_collabConfigFromAssessment(a)) !== JSON.stringify(_collabConfigFromAssessment(base));
  }
  var ops = [];
  if (Object.keys(patch).length || sendTags) {
    /** @type {B20UpdateAssessmentParams} */
    var params = { p_id: assessmentId, p_patch: patch };
    if (sendTags) params.p_tag_ids = tagIds;
    var updated = _writeRpc('update_assessment', params).then(function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('update_assessment failed:', res.error, assessmentId);
      return res;
    });
    ops.push(updated);
  }
  // Sent alongside, not after the update lands: it sets other columns, and a
  // reload before the update landed would lose it.
  if (sendCollab) ops.push(_persistAssessmentCollab(sb, assessmentId, a));
  return Promise.all(ops);
}

/** @param {FvAssessment} a */
export function _assessmentPatchOf(a) {
  var patch = _assessmentFieldsPatchOf(a);
  // Never sent as null: a stale copy of a row from before it was linked
  // must not unlink it.
  if (_isUuid(a.copyGroup)) patch.copy_group = a.copyGroup;
  return patch;
}

/**
 * @param {FvAssessment} a
 * @returns {B20AssessmentPatch}
 */
export function _assessmentFieldsPatchOf(a) {
  return {
    title: a.title || '',
    description: a.description || '',
    category_id: _isUuid(a.categoryId) ? a.categoryId : null,
    date_assigned: a.dateAssigned || a.date || null,
    due_date: a.dueDate || null,
    score_mode: a.scoreMode || 'proficiency',
    max_points: a.maxPoints != null ? String(a.maxPoints) : null,
    weight: a.weight != null ? String(a.weight) : '1',
    evidence_type: a.evidenceType || null,
    rubric_id: _isUuid(a.rubricId) ? a.rubricId : null,
    module_id: _isUuid(a.moduleId) ? a.moduleId : null,
    display_order: Number(a.display_order || 0),
    core_competency_ids: _coreCompetencyIdsOf(a.coreCompetencyIds),
    // Each class's own: linked copies never take it (the server keeps it per piece).
    is_draft: !!a.isDraft,
    // Students see the score times the Factor (display only; migration 2026111808).
    students_see_factored: !!a.studentsSeeFactored,
  };
}

/* An assessment's Core Competency codes in CORE_COMPETENCIES order, each
   once, unknown codes dropped. The server refuses an unknown code. */
/** @param {string[] | null | undefined} ids */
export function _coreCompetencyIdsOf(ids) {
  if (!Array.isArray(ids) || !ids.length) return [];
  return CORE_COMPETENCIES.map(function (cc) {
    return cc.id;
  }).filter(function (id) {
    return ids.indexOf(id) >= 0;
  });
}

/* v2 delete_assessment(p_id).  FK cascade handles scores/rubric_scores/
   tag_scores/assessment_tag/term_rating_assessment; observation.assessment_id
   is ON DELETE SET NULL so observations survive. */
/**
 * @param {FvSupabase | null} sb
 * @param {string} cid
 * @param {string} assessmentId
 */
export function _canonicalDeleteAssessment(sb, cid, assessmentId) {
  return _writeRpc('delete_assessment', { p_id: assessmentId }).then(function (/** @type {B20WriteResult} */ res) {
    if (res.error) console.warn('delete_assessment failed:', res.error, assessmentId);
  });
}

/* ── Public v2 assessment helpers (Phase 4.2) ─────────────────── */

/** @type {(srcAssessmentId: string) => Promise<RpcResult<'duplicate_assessment'> | undefined>} */
export const duplicateAssessment = function (srcAssessmentId) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isUuid(srcAssessmentId)) return Promise.resolve();
  return _writeRpc(
    'duplicate_assessment',
    _stampIdempotencyKey('duplicate_assessment', { p_src_id: srcAssessmentId }),
  ).then(function (/** @type {B20WriteResult} */ res) {
    if (res.error) console.warn('duplicate_assessment failed:', res.error);
    return res;
  });
};

/** @type {(assessmentId: string, tagIds: string[]) => Promise<RpcResult<'save_assessment_tags'> | undefined>} */
export const saveAssessmentTags = function (assessmentId, tagIds) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isUuid(assessmentId)) return Promise.resolve();
  var ids = (tagIds || []).filter(_isUuid);
  return _writeRpc('save_assessment_tags', { p_id: assessmentId, p_tag_ids: ids }).then(
    function (/** @type {B20WriteResult} */ res) {
      if (res.error) console.warn('save_assessment_tags failed:', res.error);
      return res;
    },
  );
};

/* Collaboration panel save (§8.5). mode ∈ {none, pairs, groups}; config is
   a client-computed jsonb blob (excluded ids, random pairs, manual groups,
   etc.) — server stores it verbatim, nulled when mode='none'. */
/** @type {(assessmentId: string, mode: unknown, config: unknown) => Promise<RpcResult<'save_collab'> | undefined>} */
export const saveCollab = function (assessmentId, mode, config) {
  var sb = getSupabase();
  if (!sb) return Promise.resolve();
  if (!_isUuid(assessmentId)) return Promise.resolve();
  var canonicalMode = _canonicalCollabModeFromAssessment({ collaboration: /** @type {string} */ (mode) });
  return _writeRpc('save_collab', {
    p_id: assessmentId,
    p_mode: canonicalMode,
    p_config: canonicalMode === 'none' ? null : config || null,
  }).then(function (/** @type {B20WriteResult} */ res) {
    if (res.error) console.warn('save_collab failed:', res.error);
    return res;
  });
};

/* Drop the scores and statuses of assessments that are gone. The server
   removes them with the assessment (delete_assessment cascades), so nothing
   is sent: one clear per student would only race the delete and fail on the
   foreign key. The local copy and the baseline both lose the rows, so the
   next save sees no difference. */
/**
 * @param {string} cid
 * @param {FvAssessment[]} validArr
 */
export function _cleanOrphanedScores(cid, validArr) {
  var validIds = new Set(
    validArr.map(function (a) {
      return a.id;
    }),
  );
  /** @param {Record<string, FvScoreEntry[]>} blob */
  function dropScores(blob) {
    var changed = false;
    Object.keys(blob || {}).forEach(function (sid) {
      if (!Array.isArray(blob[sid])) return;
      var before = blob[sid].length;
      blob[sid] = blob[sid].filter(function (e) {
        return validIds.has(/** @type {string} */ (e.assessmentId));
      });
      if (blob[sid].length !== before) changed = true;
    });
    return changed;
  }
  /** @param {Record<string, unknown>} blob */
  function dropStatuses(blob) {
    var changed = false;
    Object.keys(blob || {}).forEach(function (key) {
      var aid = key.split(':').slice(1).join(':');
      if (aid && !validIds.has(aid)) {
        delete blob[key];
        changed = true;
      }
    });
    return changed;
  }
  var scores = getScores(cid);
  if (dropScores(scores)) _saveCourseField('scores', cid, scores);
  var statuses = getAssignmentStatuses(cid);
  if (dropStatuses(statuses)) _saveCourseField('statuses', cid, statuses);
  // Ticked checkboxes and printed rubrics are keyed 'sid:aid' like statuses.
  var checks = getRubricChecks(cid);
  if (dropStatuses(checks)) _saveCourseField('rubricChecks', cid, checks);
  var prints = getRubricPrints(cid);
  if (dropStatuses(prints)) _saveCourseField('rubricPrints', cid, prints);
  var dibels = getDibelsScores(cid);
  if (dropStatuses(dibels)) _saveCourseField('dibels', cid, dibels);
  _dropGradeReturnsNotIn(cid, validIds);
  if (_hasServerState('scores', cid)) dropScores(_serverState.scores[cid]);
  if (_hasServerState('statuses', cid)) dropStatuses(_serverState.statuses[cid]);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  isDraftAssessment,
  _assignedLists,
  _assessmentIndexes,
  _assessmentInClass,
  _rubricSigs,
  _rubricWorkSig,
  _assessmentFieldsAgree,
  saveAssessments,
  _persistAssessmentsToCanonical,
  _assessmentChanged,
  _localCollabModeFromCanonical,
  _canonicalCollabModeFromAssessment,
  _collabConfigFromAssessment,
  _persistAssessmentCollab,
  _changedPatch,
  _assessmentPatchOf,
  _assessmentFieldsPatchOf,
  _coreCompetencyIdsOf,
  _cleanOrphanedScores,
  duplicateAssessment,
  saveAssessmentTags,
  saveCollab,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getAssessments: { get: () => getAssessments, set: value => (getAssessments = value), configurable: true },
  getAssignedAssessments: {
    get: () => getAssignedAssessments,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getAssignedAssessments = value),
    configurable: true,
  },
  _assessmentsRekeyed: { get: () => _assessmentsRekeyed, set: value => (_assessmentsRekeyed = value) },
  _assessmentSaveQueue: {
    get: () => _assessmentSaveQueue,
    set: value => (_assessmentSaveQueue = value),
    configurable: true,
  },
  _assessmentDispatchQueue: {
    get: () => _assessmentDispatchQueue,
    set: value => (_assessmentDispatchQueue = value),
    configurable: true,
  },
  _canonicalCreateAssessment: {
    get: () => _canonicalCreateAssessment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalCreateAssessment = value),
    configurable: true,
  },
  _canonicalUpdateAssessment: {
    get: () => _canonicalUpdateAssessment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalUpdateAssessment = value),
    configurable: true,
  },
  _canonicalDeleteAssessment: {
    get: () => _canonicalDeleteAssessment,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_canonicalDeleteAssessment = value),
    configurable: true,
  },
});
