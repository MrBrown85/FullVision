// @ts-check
/* data-map-helpers.js — learning-map helpers. Moved from shared/data.js
   on 2026-12-04 with scripts/split/cut.mjs, as text, unchanged. A plain script: it
   loads right before data.js on every page that loads that. */

/* Walk a payload's id parameters: visit(kind, value) returns the value to
   keep. Returns the (possibly new) payload and whether anything changed. */
function _mapIdParams(endpoint, params, visit) {
  var changed = false;
  var one = function (kind, v) {
    var out = typeof v === 'string' ? visit(kind, v) : v;
    if (out !== v) changed = true;
    return out;
  };
  var next = {};
  Object.keys(params || {}).forEach(function (name) {
    var value = params[name];
    var kind = _paramKind(endpoint, name);
    if (kind && Array.isArray(value)) value = value.map(v => one(kind, v));
    else if (kind) value = one(kind, value);
    // The students named inside save_collab's and change_groups' jsonb (shared/data-group-rows-set.js).
    else value = _collabParamIds(endpoint, name, value, one);
    next[name] = value;
  });
  return { payload: next, changed: changed };
}

function _registerLearningMapRows(cid, map) {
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

function _canonicalLearningMapToCache(cid, payload) {
  payload = _rpcObject(payload) || payload || {};
  var course = COURSES[cid] || {};
  var groups = (payload.competency_groups || payload.competencyGroups || []).map(function (g, idx) {
    return {
      id: g.id,
      name: g.name || '',
      color: g.color || '#6366f1',
      sortOrder: Number(g.display_order ?? g.displayOrder ?? idx),
      displayOrder: Number(g.display_order ?? g.displayOrder ?? idx),
      countsAsOne: (g.counts_as_one ?? g.countsAsOne) !== false,
    };
  });
  var subjects = [];
  var sections = [];

  (payload.subjects || []).forEach(function (subject, subjectIdx) {
    if (!subject || !subject.id) return;
    var subjectColor = subject.color || SUBJECT_COLOURS[course.subjectCode] || '#6366f1';
    subjects.push({
      id: subject.id,
      name: subject.name || course.name || 'Learning Outcomes',
      color: subjectColor,
      sortOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
      displayOrder: Number(subject.display_order ?? subject.displayOrder ?? subjectIdx),
    });

    (subject.sections || []).forEach(function (section, sectionIdx) {
      if (!section || !section.id) return;
      var sectionName = section.name || 'Standard';
      var shortName = section.short_name || section.shortName || sectionName.replace(/\s*\(.*?\)\s*/g, '').trim();
      if (shortName.length > 20) shortName = shortName.slice(0, 18) + '\u2026';
      var sectionColor = section.color || subjectColor;
      var tags = (section.tags || []).map(function (tag, tagIdx) {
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

async function _hydrateLearningMap(cid) {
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
function _applyBundleCurriculumTags(cid, courseRow) {
  if (!courseRow || !Array.isArray(courseRow.curriculum_tags) || !COURSES[cid]) return;
  COURSES[cid].curriculumTags = courseRow.curriculum_tags.slice();
  _safeLSSet('gb-courses', JSON.stringify(COURSES));
}

// Demo Mode's built-in learning map for its class (LEARNING_MAP, in
// shared/seed-data.js), else an empty map.
function _builtInLearningMap(cid) {
  return (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || { subjects: [], sections: [] };
}

/* A link only this device holds (saved before the server stored it) goes
   up once, so the class shows it on every device. */
function _sendUpCurriculumTags(rows, prev) {
  if (!_writesEnabled()) return;
  (rows || []).forEach(function (r) {
    if (!r || !_isUuid(r.id) || Array.isArray(r.curriculum_tags)) return;
    var mine = prev && prev[r.id] && prev[r.id].curriculumTags;
    if (!Array.isArray(mine) || !mine.length) return;
    _trackPendingSync(
      _writeRpc('update_course', { p_course_id: r.id, p_patch: { curriculum_tags: mine.slice() } }).then(
        function (res) {
          if (res.error) console.warn('update_course (curriculum link upload) failed:', res.error);
        },
      ),
    );
  });
}
