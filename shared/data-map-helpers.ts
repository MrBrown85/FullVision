// @ts-check
/* data-map-helpers.js — learning-map helpers. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* Walk a payload's id parameters: visit(kind, value) returns the value to
   keep. Returns the (possibly new) payload and whether anything changed. */
import { SUBJECT_COLOURS } from './constants.ts';
import { _isUuid } from './data-utilities.ts';
import { CURRICULUM_INDEX } from './data-curriculum-index.ts';
import { noteDeviceOnlyLoad } from './device-only-count.ts';

export function _mapIdParams(
  endpoint: string,
  params: Record<string, unknown> | null | undefined,
  visit: (kind: string, id: string) => unknown,
) {
  var changed = false;
  var one = function (kind: string, v: unknown) {
    var out = typeof v === 'string' ? visit(kind, v) : v;
    if (out !== v) changed = true;
    return out;
  };
  var next: Record<string, unknown> = {};
  Object.keys(params || {}).forEach(function (name) {
    var value = (params as Record<string, unknown>)[name];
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
 **/
export function _createQueued(kind: string, localId: unknown): boolean {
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
 **/
export function _savedId<T>(kind: string, id: T): T | null {
  // A rubric list saved before its new rows' ids were known still names them by their local ids: _writeRpc puts the
  // server's in (_applyKnownRekeys). As new rows they would be made a second time.
  if (/^(rubric|criterion|check)$/.test(kind) && _isUuid(_resolveKnownId(kind, String(id)))) return id;
  return _isUuid(id) || _createQueued(kind, id) ? id : null;
}

/**
 * The pending-create record that names a save's own outbox entry: none for a
 * row the server has, and none for a row whose create already waits there.
 **/
export function _createRecFor(
  cid: string,
  kind: string,
  id: string,
  endpoint: string,
): import('./data.ts').PendingCreate | null {
  return _isUuid(id) || _createQueued(kind, id) ? null : _registerPendingCreate(cid, kind, id, endpoint);
}

/**
 * The ids inside a list of rows: a category in save_categories' list; a
 * criterion, and its checkboxes, in upsert_rubric's; a section in a term
 * rating's dimensions. Gives back the same list when no id changed.
 **/
/** A term rating's payload, as far as its ids are re-keyed. */
interface TermParam {
  dimensions: ParamRow[];
}
/** A row in a save's list: a category, a criterion with its checks, or a term rating's section dimension. */
interface ParamRow {
  id?: string;
  section_id?: string;
  checks?: ParamRow[];
}
export function _rowParamIds(
  endpoint: string,
  name: string,
  rows: unknown, // a request parameter: a term rating's payload, or a list of category or criterion rows
  one: (kind: string, id: unknown) => unknown,
): unknown {
  // The parameter is given back as it came or copied with its ids changed.
  // The sections a term rating's dimensions name: held behind a section's own save and re-keyed, like a parameter.
  if (
    endpoint === 'save_term_rating' &&
    name === 'p_payload' &&
    rows &&
    Array.isArray((rows as TermParam).dimensions)
  ) {
    const dims = (rows as TermParam).dimensions.map((d: ParamRow) => {
      const id = one('section', d && d.section_id);
      return !d || id === d.section_id ? d : Object.assign({}, d, { section_id: id });
    });
    const same = dims.every((d: ParamRow, i: number) => d === (rows as TermParam).dimensions[i]);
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
  const withId = (k: string, row: ParamRow): ParamRow => {
    if (!row || typeof row !== 'object') return row;
    let next = row;
    const id = one(k, row.id);
    if (id !== row.id) next = Object.assign({}, next, { id: id });
    if (k === 'criterion' && Array.isArray(row.checks)) {
      const checks = row.checks!.map((check: ParamRow) => withId('check', check));
      if (checks.some((check: ParamRow, i: number) => check !== row.checks![i])) {
        next = Object.assign({}, next, { checks: checks });
      }
    }
    if (next !== row) changed = true;
    return next;
  };
  const next = rows.map(row => withId(kind, row));
  return changed ? next : rows;
}

export function _registerLearningMapRows(cid: string, map: FvLearningMap | null | undefined) {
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
export const _REMOVAL_RPCS: Record<string, string[]> = {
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
export function _dropWaitingOn(
  q: Window['v2Queue'] | undefined,
  rec: { kind: string; localId: string },
  failed: unknown,
  error: string,
) {
  if (!q || typeof q.dropBlockedOn !== 'function') return;
  const removals = failed && typeof q.queuedEach === 'function' ? _REMOVAL_RPCS[rec.kind] || [] : [];
  const waiting: Record<string, QueuedCopy[]> = removals.length ? q.queuedEach(removals) : {};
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
export function _registerRubricRows(cid: string, rubrics: FvRubric[] | null | undefined) {
  if (!_isUuid(cid)) return;
  (rubrics || []).forEach(function (rubric) {
    if (!rubric || !rubric.id) return;
    let entryId: string | null = null;
    const register = (kind: string, id: string, extra: Partial<import('./data.ts').PendingCreate> | null) => {
      if (_savedId(kind, id) || _resolveKnownId(kind, id) !== id) return;
      const rec = _registerPendingCreate(cid, kind, id, 'upsert_rubric', Object.assign({ entryId: entryId }, extra));
      if (!entryId && rec && !rec.queued) entryId = rec.entryId; // not one already handed over: it was sent without this row
    };
    register('rubric', rubric.id, null);
    (rubric.criteria || []).forEach(function (crit, idx) {
      if (!crit || !crit.id) return;
      register('criterion', crit.id, { parent: rubric.id, index: idx });
      const perLevel: Record<number, number> = {};
      (crit.checks || []).forEach(function (check) {
        if (!check || !check.id) return;
        const level = Number(check.level);
        const at = perLevel[level] || 0;
        perLevel[level] = at + 1;
        register('check', check.id, { parent: rubric.id, critIndex: idx, level: level, index: at });
      });
    });
  });
}

export function _canonicalLearningMapToCache(cid: string, payload: Partial<FvLearningMap>) {
  payload = _rpcObject(payload) || payload || {};
  var course = COURSES[cid] || {};
  var groups = (payload.competency_groups || payload.competencyGroups || []).map(function (
    g: FvCompetencyGroup,
    idx: number,
  ) {
    return {
      id: g.id,
      name: g.name || '',
      color: g.color || '#6366f1',
      sortOrder: Number(g.display_order ?? g.displayOrder ?? idx),
      displayOrder: Number(g.display_order ?? g.displayOrder ?? idx),
      countsAsOne: (g.counts_as_one ?? g.countsAsOne) !== false,
    };
  });
  var subjects: FvSubject[] = [];
  var sections: FvSection[] = [];
  // A class has no subject of its own: the colour is its first linked curriculum course's subject.
  const linked = CURRICULUM_INDEX && course.curriculumTags && CURRICULUM_INDEX[course.curriculumTags[0]];
  const courseColour = (SUBJECT_COLOURS as Record<string, string>)[(linked && linked.subject) || ''] || '#6366f1';

  (payload.subjects || []).forEach(function (subject: FvSubject, subjectIdx: number) {
    if (!subject || !subject.id) return;
    const subjectColor = subject.color || courseColour;
    subjects.push({
      id: subject.id,
      name: subject.name || course.name || 'Learning Outcomes',
      color: subjectColor,
      sortOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
      displayOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
    });

    (subject.sections || []).forEach(function (section: FvSection, sectionIdx: number) {
      if (!section || !section.id) return;
      var sectionName = section.name || 'Standard';
      var shortName = section.short_name || section.shortName || sectionName.replace(/\s*\(.*?\)\s*/g, '').trim();
      if (shortName.length > 20) shortName = shortName.slice(0, 18) + '\u2026';
      var sectionColor = section.color || subjectColor;
      var tags = (section.tags || []).map(function (tag: FvTag, tagIdx: number) {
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

export async function _hydrateLearningMap(cid: string) {
  try {
    var res = await window.v2.getLearningMap(cid);
    if (res && res.error) throw res.error;
    var map = _canonicalLearningMapToCache(
      cid,
      (res && res.data !== undefined ? res.data : res) as Partial<FvLearningMap>,
    );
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
export function _applyBundleCurriculumTags(cid: string, courseRow: { curriculum_tags?: unknown } | null | undefined) {
  if (!courseRow || !Array.isArray(courseRow.curriculum_tags) || !COURSES[cid]) return;
  COURSES[cid].curriculumTags = courseRow.curriculum_tags.slice();
  _saveCopy('courses', null, JSON.stringify(COURSES));
}

// Demo Mode's built-in learning map for its class (LEARNING_MAP, in
// shared/seed-data.js), else an empty map.
export function _builtInLearningMap(cid: string) {
  return (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || { subjects: [], sections: [] };
}

/* A link only this device holds (saved before the server stored it) goes
   up once, so the class shows it on every device. */
export function _sendUpCurriculumTags(
  rows: { id: string; curriculum_tags?: unknown }[] | null | undefined,
  prev: Record<string, FvCourse> | null | undefined,
) {
  if (!_writesEnabled()) return;
  (rows || []).forEach(function (r: { id: string; curriculum_tags?: unknown }) {
    if (!r || !_isUuid(r.id) || Array.isArray(r.curriculum_tags)) return;
    var mine = prev && prev[r.id] && prev[r.id].curriculumTags;
    if (!Array.isArray(mine) || !mine.length) return;
    noteDeviceOnlyLoad('K link');
    _trackPendingSync(
      _writeRpc('update_course', { p_course_id: r.id, p_patch: { curriculum_tags: mine.slice() } }).then(
        function (res: { error?: unknown }) {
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
