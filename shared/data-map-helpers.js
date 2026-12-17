// @ts-check
/* data-map-helpers.js — learning-map helpers. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* Walk a payload's id parameters: visit(kind, value) returns the value to
   keep. Returns the (possibly new) payload and whether anything changed. */
import { SUBJECT_COLOURS } from './constants.js';
import { _isUuid } from './data-utilities.js';
import { noteDeviceOnlyLoad } from './device-only-count.js';

/**
 * @param {string} endpoint
 * @param {Record<string, unknown> | null | undefined} params
 * @param {(kind: string, id: string) => unknown} visit
 */
export function _mapIdParams(endpoint, params, visit) {
  var changed = false;
  var one = function (/** @type {string} */ kind, /** @type {unknown} */ v) {
    var out = typeof v === 'string' ? visit(kind, v) : v;
    if (out !== v) changed = true;
    return out;
  };
  /** @type {Record<string, unknown>} */
  var next = {};
  Object.keys(params || {}).forEach(function (name) {
    var value = /** @type {Record<string, unknown>} */ (params)[name];
    const kind = _paramKind(endpoint, name);
    if (kind && Array.isArray(value)) value = value.map(v => one(kind, v));
    else if (kind) value = one(kind, value);
    // The students named inside save_collab's and change_groups' jsonb (shared/data-group-rows-set.js),
    // and the rows named inside save_categories' and upsert_rubric's lists (_rowParamIds, below).
    else value = _collabParamIds(endpoint, name, _rowParamIds(endpoint, name, value, one), one);
    next[name] = value;
  });
  return { payload: next, changed: changed };
}

/* ── A record saved again while its create still waits in the outbox ─────────

   A new row's create is one outbox entry, and the entry's id is its
   idempotency key. While that entry waits (queued, out, or in backoff) it is
   never written to again and nothing else is queued under its id: the key may
   already have landed with the first version (an answer lost, a page closed
   mid-send, and nothing on the entry says so), and a key cannot carry a new
   value. Two entries under one id are worse: the outbox sends the first and
   drops both.

   So a later save of the record is its own entry, with its own key. It names
   the record by its local id, waits on that id (blocked_on, shared/data.js
   _blockedLocalIds) and is re-keyed when the create lands (_rewriteQueuedIds):
   the latest version is sent after the create, in order, once. Within one
   page load the saves of a list are chained, so this is reached after a
   reload, or in a tab opened later: the create's record (fv-idmap-v1) and its
   entry are in storage, the chain is not. */

/**
 * Is this record's create in the outbox, or landed with its id not known yet?
 *
 * The second is a rubric's new criterion or checkbox: upsert_rubric answers
 * with the rubric's id only, and theirs are read back from the rubric tables
 * (_resolveRubricCriteria), several round trips later. Until then the create's
 * entry is gone and its record is still here. A save made in that time is not
 * the create: under the create's entry id it would go out with a key the
 * server has answered, and get the first answer again. It names the row by
 * its local id and waits in the outbox for the read-back to give it the id
 * (_blockedLocalIds holds an entry for as long as the record is here).
 * @param {string} kind
 * @param {unknown} localId
 * @returns {boolean}
 */
export function _createQueued(kind, localId) {
  if (typeof localId !== 'string' || !localId || _isUuid(localId)) return false;
  const rec = _pendingCreateFor(kind, localId);
  const q = window.v2Queue;
  if (!rec || !rec.queued || !q || !q.has) return false;
  return q.has(rec.entryId) || kind === 'criterion' || kind === 'check';
}

/**
 * The id a save names its record by: the server's; the local id of a record
 * whose create waits in the outbox (the save goes behind it); null for the
 * create itself.
 * @template T
 * @param {string} kind
 * @param {T} id
 * @returns {T | null}
 */
export function _savedId(kind, id) {
  // A rubric list saved before its new rows' ids were known still names them by their local ids: _writeRpc puts the
  // server's in (_applyKnownRekeys). As new rows they would be made a second time.
  if (/^(rubric|criterion|check)$/.test(kind) && _isUuid(_resolveKnownId(kind, String(id)))) return id;
  return _isUuid(id) || _createQueued(kind, id) ? id : null;
}

/**
 * The pending-create record that names a save's own outbox entry: none for a
 * row the server has, and none for a row whose create already waits there.
 * @param {string} cid
 * @param {string} kind
 * @param {string} id
 * @param {string} endpoint
 * @returns {Record<string, any> | null}
 */
export function _createRecFor(cid, kind, id, endpoint) {
  return _isUuid(id) || _createQueued(kind, id) ? null : _registerPendingCreate(cid, kind, id, endpoint);
}

/**
 * The ids inside a list of rows: a category in save_categories' list; a
 * criterion, and its checkboxes, in upsert_rubric's; a section in a term
 * rating's dimensions. Gives back the same list when no id changed.
 * @param {string} endpoint
 * @param {string} name
 * @param {any} rows
 * @param {(kind: string, id: any) => any} one
 * @returns {any}
 */
export function _rowParamIds(endpoint, name, rows, one) {
  // The sections a term rating's dimensions name: held behind a section's own save and re-keyed, like a parameter.
  if (endpoint === 'save_term_rating' && name === 'p_payload' && rows && Array.isArray(rows.dimensions)) {
    const dims = rows.dimensions.map((/** @type {any} */ d) => {
      const id = one('section', d && d.section_id);
      return !d || id === d.section_id ? d : Object.assign({}, d, { section_id: id });
    });
    const same = dims.every((/** @type {any} */ d, /** @type {number} */ i) => d === rows.dimensions[i]);
    return same ? rows : Object.assign({}, rows, { dimensions: dims });
  }
  const kind =
    endpoint === 'save_categories' && name === 'p_categories'
      ? 'category'
      : endpoint === 'upsert_rubric' && name === 'p_criteria'
        ? 'criterion'
        : null;
  if (!kind || !Array.isArray(rows)) return rows;
  let changed = false;
  /** @param {string} k @param {any} row @returns {any} */
  const withId = (k, row) => {
    if (!row || typeof row !== 'object') return row;
    let next = row;
    const id = one(k, row.id);
    if (id !== row.id) next = Object.assign({}, next, { id: id });
    if (k === 'criterion' && Array.isArray(row.checks)) {
      const checks = row.checks.map((/** @type {any} */ check) => withId('check', check));
      if (checks.some((/** @type {any} */ check, /** @type {number} */ i) => check !== row.checks[i])) {
        next = Object.assign({}, next, { checks: checks });
      }
    }
    if (next !== row) changed = true;
    return next;
  };
  const next = rows.map(row => withId(kind, row));
  return changed ? next : rows;
}

/**
 * @param {string} cid
 * @param {FvLearningMap | null | undefined} map
 */
export function _registerLearningMapRows(cid, map) {
  if (!_isUuid(cid) || !map) return;
  _registerLocalRows(cid, 'group', map.competencyGroups, 'upsert_competency_group');
  _registerLocalRows(cid, 'subject', map.subjects, 'upsert_subject');
  _registerLocalRows(cid, 'section', map.sections, 'upsert_section');
  _registerLocalRows(
    cid,
    'tag',
    _learningMapTags(map).map(function (entry) {
      return entry.tag;
    }),
    'upsert_tag',
  );
}

/* The calls that remove a record of each kind (each names it by p_id; a student by p_enrollment_id). */
/** @type {Record<string, string[]>} */
export const _REMOVAL_RPCS = {
  module: ['delete_module'],
  rubric: ['delete_rubric'],
  tag: ['delete_tag'],
  section: ['delete_section', 'remove_section'],
  group: ['delete_competency_group'],
  subject: ['delete_subject'],
  assessment: ['delete_assessment'],
  student: ['withdraw_student'],
};

/* Drop the writes that waited on a create that will never land. `failed`
   puts them on the failed list, so the loss shows. Not a removal of the
   record itself (one queued after a create that had been tried,
   _cancelPendingCreateOrResolve): there is nothing to remove, and nothing of
   the teacher's is lost, so it is dropped quietly. */
/**
 * @param {Window['v2Queue'] | undefined} q
 * @param {{ kind: string, localId: string }} rec
 * @param {unknown} [failed]
 * @param {string} [error]
 */
export function _dropWaitingOn(q, rec, failed, error) {
  if (!q || typeof q.dropBlockedOn !== 'function') return;
  const removals = failed && typeof q.queuedEach === 'function' ? _REMOVAL_RPCS[rec.kind] || [] : [];
  /** @type {Record<string, { id: string, payload: Record<string, any> }[]>} */
  const waiting = removals.length ? q.queuedEach(removals) : {};
  removals.forEach(function (name) {
    (waiting[name] || []).forEach(function (e) {
      if ((e.payload.p_id || e.payload.p_enrollment_id) === rec.localId) q.remove(e.id);
    });
  });
  q.dropBlockedOn(rec.localId, failed ? { deadLetter: true, error: error || 'its record was not created' } : {});
}

/* Rows of a saved rubric list that still have local ids get their
   pending-create record now, before the save's chain runs. A criterion is
   created inside its rubric's upsert, new rubric or not, and so are an
   Advanced Rubric's checkboxes. The record keeps the row's place in the list
   the upsert sends (index; a checkbox: critIndex, level and index within its
   level), where shared/rubric-rows-as-sent.js finds it in what the upsert
   sent, to match it with the row read back. The new rows of one rubric share the entry of the
   upsert that creates them: the rubric's own create while that has not been
   queued, else one of their own. A row whose create already waits in the
   outbox keeps the record it has: the next upsert names it by its local id
   and goes behind that create (_createQueued, above). */
/**
 * @param {string} cid
 * @param {FvRubric[] | null | undefined} rubrics
 */
export function _registerRubricRows(cid, rubrics) {
  if (!_isUuid(cid)) return;
  (rubrics || []).forEach(function (rubric) {
    if (!rubric || !rubric.id) return;
    /** @type {string | null} */
    let entryId = null;
    /** @param {string} kind @param {string} id @param {Record<string, any> | null} extra */
    const register = (kind, id, extra) => {
      if (_savedId(kind, id) || _resolveKnownId(kind, id) !== id) return;
      const rec = _registerPendingCreate(cid, kind, id, 'upsert_rubric', Object.assign({ entryId: entryId }, extra));
      if (!entryId && rec && !rec.queued) entryId = rec.entryId; // not one already handed over: it was sent without this row
    };
    register('rubric', rubric.id, null);
    (rubric.criteria || []).forEach(function (crit, idx) {
      if (!crit || !crit.id) return;
      register('criterion', crit.id, { parent: rubric.id, index: idx });
      /** @type {Record<number, number>} */
      const perLevel = {};
      (crit.checks || []).forEach(function (/** @type {any} */ check) {
        if (!check || !check.id) return;
        const level = Number(check.level);
        const at = perLevel[level] || 0;
        perLevel[level] = at + 1;
        register('check', check.id, { parent: rubric.id, critIndex: idx, level: level, index: at });
      });
    });
  });
}

/**
 * @param {string} cid
 * @param {Partial<FvLearningMap>} payload
 */
export function _canonicalLearningMapToCache(cid, payload) {
  payload = _rpcObject(payload) || payload || {};
  var course = COURSES[cid] || {};
  var groups = (payload.competency_groups || payload.competencyGroups || []).map(
    function (/** @type {FvCompetencyGroup} */ g, /** @type {number} */ idx) {
      return {
        id: g.id,
        name: g.name || '',
        color: g.color || '#6366f1',
        sortOrder: Number(g.display_order ?? g.displayOrder ?? idx),
        displayOrder: Number(g.display_order ?? g.displayOrder ?? idx),
        countsAsOne: (g.counts_as_one ?? g.countsAsOne) !== false,
      };
    },
  );
  /** @type {FvSubject[]} */
  var subjects = [];
  /** @type {FvSection[]} */
  var sections = [];

  (payload.subjects || []).forEach(function (/** @type {FvSubject} */ subject, /** @type {number} */ subjectIdx) {
    if (!subject || !subject.id) return;
    var subjectColor =
      subject.color || /** @type {Record<string, string>} */ (SUBJECT_COLOURS)[course.subjectCode] || '#6366f1';
    subjects.push({
      id: subject.id,
      name: subject.name || course.name || 'Learning Outcomes',
      color: subjectColor,
      sortOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
      displayOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
    });

    (subject.sections || []).forEach(function (/** @type {FvSection} */ section, /** @type {number} */ sectionIdx) {
      if (!section || !section.id) return;
      var sectionName = section.name || 'Standard';
      var shortName = section.short_name || section.shortName || sectionName.replace(/\s*\(.*?\)\s*/g, '').trim();
      if (shortName.length > 20) shortName = shortName.slice(0, 18) + '\u2026';
      var sectionColor = section.color || subjectColor;
      var tags = (section.tags || []).map(function (/** @type {FvTag} */ tag, /** @type {number} */ tagIdx) {
        var label = tag.label || tag.code || sectionName;
        return {
          id: tag.id,
          code: tag.code || '',
          label: label,
          text: tag.i_can_text || tag.iCanText || tag.text || '',
          i_can_statements: tag.i_can_statements || tag.iCanStatements || [],
          source_text: tag.source_text || null,
          bank_id: tag.bank_id || null,
          color: tag.color || sectionColor,
          subject: subject.id,
          name: sectionName,
          shortName: shortName,
          displayOrder: Number(tag.display_order ?? tag.displayOrder ?? tagIdx),
          sortOrder: Number(tag.display_order ?? tag.displayOrder ?? tagIdx),
          classAvg: tag.class_avg ?? tag.classAvg ?? null,
          coverageCount: Number(tag.coverage_count ?? tag.coverageCount ?? 0),
        };
      });
      sections.push({
        id: section.id,
        subject: subject.id,
        name: sectionName,
        shortName: shortName,
        color: sectionColor,
        groupId: section.competency_group_id || section.competencyGroupId || null,
        competencyGroupId: section.competency_group_id || section.competencyGroupId || null,
        tags: tags,
        sortOrder: Number(section.display_order ?? section.displayOrder ?? sectionIdx),
        displayOrder: Number(section.display_order ?? section.displayOrder ?? sectionIdx),
        outcome: tags[0] || null,
      });
    });
  });

  subjects.sort(function (a, b) {
    return Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
  });
  sections.sort(function (a, b) {
    return Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
  });

  return {
    subjects: subjects,
    competencyGroups: groups,
    sections: sections,
    outcomes: sections
      .map(function (section) {
        return section.outcome;
      })
      .filter(Boolean),
    _customized: true,
    _version: 1,
    _flatVersion: 2,
  };
}

/** @param {string} cid */
export async function _hydrateLearningMap(cid) {
  try {
    var res = await window.v2.getLearningMap(cid);
    if (res && res.error) throw res.error;
    var map = _canonicalLearningMapToCache(cid, res && res.data !== undefined ? res.data : res);
    var empty = !(map.subjects && map.subjects.length) && !(map.sections && map.sections.length);
    if (empty) map = (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || map;
    _persistLoadedField(cid, 'learningMaps', map);
  } catch (e) {
    console.warn('get_learning_map failed for ' + cid + '; keeping existing learning map:', e);
  }
}

/* The class's BC Curriculum Link from the bundle's course row. Null there
   means never saved on the server: this device's link stays, and the next
   boot sends it up (_sendUpCurriculumTags). */
/**
 * @param {string} cid
 * @param {{ curriculum_tags?: unknown } | null | undefined} courseRow
 */
export function _applyBundleCurriculumTags(cid, courseRow) {
  if (!courseRow || !Array.isArray(courseRow.curriculum_tags) || !COURSES[cid]) return;
  COURSES[cid].curriculumTags = courseRow.curriculum_tags.slice();
  _saveCopy('courses', null, JSON.stringify(COURSES));
}

// Demo Mode's built-in learning map for its class (LEARNING_MAP, in
// shared/seed-data.js), else an empty map.
/** @param {string} cid */
export function _builtInLearningMap(cid) {
  return (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || { subjects: [], sections: [] };
}

/* A link only this device holds (saved before the server stored it) goes
   up once, so the class shows it on every device. */
/**
 * @param {{ id: string, curriculum_tags?: unknown }[] | null | undefined} rows
 * @param {Record<string, FvCourse> | null | undefined} prev
 */
export function _sendUpCurriculumTags(rows, prev) {
  if (!_writesEnabled()) return;
  (rows || []).forEach(function (/** @type {{ id: string, curriculum_tags?: unknown }} */ r) {
    if (!r || !_isUuid(r.id) || Array.isArray(r.curriculum_tags)) return;
    var mine = prev && prev[r.id] && prev[r.id].curriculumTags;
    if (!Array.isArray(mine) || !mine.length) return;
    noteDeviceOnlyLoad('K link');
    _trackPendingSync(
      _writeRpc('update_course', { p_course_id: r.id, p_patch: { curriculum_tags: mine.slice() } }).then(
        function (/** @type {{ error?: unknown }} */ res) {
          if (res.error) console.warn('update_course (curriculum link upload) failed:', res.error);
        },
      ),
    );
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _mapIdParams,
  _createQueued,
  _savedId,
  _createRecFor,
  _registerLearningMapRows,
  _dropWaitingOn,
  _registerRubricRows,
  _canonicalLearningMapToCache,
  _hydrateLearningMap,
  _applyBundleCurriculumTags,
  _builtInLearningMap,
  _sendUpCurriculumTags,
});
