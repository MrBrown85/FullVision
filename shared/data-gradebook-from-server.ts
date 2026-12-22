// @ts-check
/* data-gradebook-from-server.ts — A class's gradebook from the server, put into the cache.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { COMPLETE_MAX_POINTS, isPointsScored, scoreTagIds } from './constants.ts';
import { _hydrateLearningMap } from './data-map-helpers.ts';
import { _dateOnly, _isUuid } from './data-utilities.ts';
import { _withOwnTotal } from './score-own-total.ts';
import { migrateStudent } from './data-shape-upgrades.ts';
import { _noteOnlyScoreKey, _noteRubricsSet, _rubricCriterionTagIds } from './data-lookups.ts';
import { _keepOrDefaultField, _persistLoadedField, _readCopy } from './data-local-copies.ts';
import {
  _assessmentFromDetail,
  _canonicalRosterRowsToStudents,
  _pushHydratedScore,
  _scoreEntryFromCanonical,
} from './data-from-server.ts';

export async function _hydrateAssessmentDetails(cid: string) {
  if (!window.v2 || typeof window.v2.getAssessmentDetail !== 'function') return;
  var assessments = getAssessments(cid).slice();
  if (assessments.length === 0) {
    _persistLoadedField(cid, 'scores', {});
    _persistLoadedField(cid, 'statuses', {});
    return;
  }

  var byId: Record<string, FvAssessment> = {};
  assessments.forEach(function (assessment: FvAssessment) {
    if (assessment && assessment.id) byId[assessment.id] = assessment;
  });
  var scores = structuredClone(getScores(cid) || {});
  var statuses = structuredClone(getAssignmentStatuses(cid) || {});
  var batchSize = 4;

  for (var i = 0; i < assessments.length; i += batchSize) {
    var batch = assessments.slice(i, i + batchSize);
    var results = await Promise.all(
      batch.map(function (assessment: FvAssessment) {
        if (!assessment || !_isUuid(assessment.id)) return Promise.resolve(null);
        return window.v2.getAssessmentDetail(assessment.id).catch(function (e) {
          return { error: e };
        });
      }),
    );

    results.forEach(function (res, idx: number) {
      if (!res || res.error) {
        if (res && res.error) console.warn('get_assessment_detail failed:', res.error);
        return;
      }
      var detail = _rpcObject(res.data !== undefined ? res.data : res);
      if (!detail || !detail.assessment || !detail.assessment.id) return;
      var merged = _assessmentFromDetail(batch[idx], detail);
      byId[merged.id] = merged;

      (detail.cells || []).forEach(function (cell: FvGradebookCell) {
        var sid = (cell.enrollment_id || cell.enrollmentId) as string; // checked just below
        if (!sid) return;
        var comment = (cell.score && cell.score.comment) || '';
        var status = cell.score && cell.score.status;
        if (status) statuses[sid + ':' + merged.id] = status;

        var tagScores = isPointsScored(merged) ? [] : cell.tag_scores || cell.tagScores || [];
        (tagScores || []).forEach(function (tagScore: FvGradebookTagScore) {
          var tagId = tagScore && (tagScore.tag_id || tagScore.tagId);
          if (!tagId) return;
          _pushHydratedScore(
            scores,
            sid,
            _scoreEntryFromCanonical(cid, merged, tagId, tagScore.value, comment, tagScore.modifier, tagScore.comment),
          );
        });
        var rubricScores = cell.rubric_scores || cell.rubricScores || [];
        (rubricScores || []).forEach(function (rubricScore: FvGradebookRubricScore) {
          var criterionId = rubricScore && (rubricScore.criterion_id || rubricScore.criterionId);
          if (!criterionId) return;
          _rubricCriterionTagIds(cid, merged, criterionId).forEach(function (tagId) {
            _pushHydratedScore(
              scores,
              sid,
              _scoreEntryFromCanonical(
                cid,
                merged,
                tagId,
                rubricScore.value,
                comment,
                rubricScore.modifier,
                rubricScore.comment,
                rubricScore.beyond,
                undefined,
                rubricScore.own,
              ),
            );
          });
        });
        // Rubric work's level lives in its rubric_scores, never under a tag.
        // A comment saved before any level (value null) keeps its entry too.
        if (
          cell.score &&
          (cell.score.value != null || (comment && tagScores.length === 0 && rubricScores.length === 0)) &&
          ((tagScores.length === 0 && rubricScores.length === 0) || isPointsScored(merged))
        ) {
          var fallbackTag = cell.score.value == null ? _noteOnlyScoreKey(cid, merged) : scoreTagIds(merged)[0];
          var fromRow = _scoreEntryFromCanonical(cid, merged, fallbackTag, cell.score.value, comment);
          _pushHydratedScore(scores, sid, _withOwnTotal(merged, cell.score, fromRow));
        }
      });
    });
  }

  _persistLoadedField(
    cid,
    'assessments',
    assessments.map(function (assessment: FvAssessment) {
      return byId[assessment.id] || assessment;
    }),
  );
  _persistLoadedField(cid, 'scores', scores);
  _persistLoadedField(cid, 'statuses', statuses);
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

/* Observation helpers and loading (_observationDims, _observationLevel, _observationsPayloadToBlob,
   _hydrateObservations, _loadOlderObservations) are in shared/data-observations.js, which loads just after this file. */

export async function _hydrateCanonicalDetails(cid: string) {
  await Promise.all([_hydrateLearningMap(cid), _hydrateObservations(cid)]);
  try {
    var canonicalRubrics = await _loadCanonicalRubrics(cid);
    _persistLoadedField(cid, 'rubrics', canonicalRubrics || []);
  } catch (e) {
    console.warn('Rubric read failed for ' + cid + '; keeping existing rubrics:', e);
  }
  await _hydrateAssessmentDetails(cid);
}

export function _gradebookCellsToScoreCache(
  cid: string,
  assessments: FvAssessment[],
  cells: Record<string, Record<string, FvGradebookCell>>,
) {
  var byAssessment: Record<string, FvAssessment> = {};
  (assessments || []).forEach(function (assessment: FvAssessment) {
    if (assessment && assessment.id) byAssessment[assessment.id] = assessment;
  });
  var scores: Record<string, FvScoreEntry[]> = {};
  var statuses: Record<string, string> = {};
  Object.keys(cells || {}).forEach(function (sid) {
    var studentCells = cells[sid] || {};
    Object.keys(studentCells).forEach(function (aid) {
      var cell = studentCells[aid] || {};
      var assessment = byAssessment[aid] || { id: aid, tagIds: [] };
      var comment = (cell.score && cell.score.comment) || '';
      var reportNote = (cell.score && cell.score.report_note) || '';
      if (cell.score && cell.score.status) statuses[sid + ':' + aid] = cell.score.status;
      (cell.tag_scores || cell.tagScores || []).forEach(function (tagScore: FvGradebookTagScore) {
        var tagId = tagScore && (tagScore.tag_id || tagScore.tagId);
        if (!tagId) return;
        _pushHydratedScore(
          scores,
          sid,
          _scoreEntryFromCanonical(
            cid,
            assessment,
            tagId,
            tagScore.value,
            comment,
            tagScore.modifier,
            tagScore.comment,
            null,
            reportNote,
          ),
        );
      });
      (cell.rubric_scores || cell.rubricScores || []).forEach(function (rubricScore: FvGradebookRubricScore) {
        var criterionId = rubricScore && (rubricScore.criterion_id || rubricScore.criterionId);
        if (!criterionId) return;
        _rubricCriterionTagIds(cid, assessment, criterionId).forEach(function (tagId) {
          _pushHydratedScore(
            scores,
            sid,
            _scoreEntryFromCanonical(
              cid,
              assessment,
              tagId,
              rubricScore.value,
              comment,
              rubricScore.modifier,
              rubricScore.comment,
              rubricScore.beyond,
              reportNote,
              rubricScore.own,
            ),
          );
        });
      });
      var hasAssessmentEntry =
        scores[sid] &&
        scores[sid].some(function (entry: FvScoreEntry) {
          return entry.assessmentId === aid;
        });
      // A comment or Note for the Report saved before any level is a score
      // row with no value: it still needs an entry to carry it (score null
      // on points and Complete/Incomplete work, where a 0 is a score).
      var noteOnly = !!(comment || reportNote);
      if (cell.score && (cell.score.value != null || noteOnly) && !hasAssessmentEntry) {
        var made = _scoreEntryFromCanonical(
          cid,
          assessment,
          cell.score.value == null ? _noteOnlyScoreKey(cid, assessment) : scoreTagIds(assessment)[0],
          cell.score.value,
          comment,
          isPointsScored(assessment) ? 0 : cell.score.modifier,
          null,
          null,
          reportNote,
        );
        // With the score's own total (score.out_of): score-own-total.js.
        _pushHydratedScore(scores, sid, _withOwnTotal(assessment, cell.score, made));
      }
    });
  });
  return { scores: scores, statuses: statuses };
}

/* Convert v2 get_gradebook(cid) payload → per-course cache blobs.
   Payload shape (read-paths.sql §2.1):
     { course, students:[{enrollment_id, student_id, first_name, last_name,
                          roster_position, is_flagged}],
       assessments:[{id, title, category_id, score_mode, max_points,
                     has_rubric, date_assigned, due_date, display_order}],
       cells: { enrollment_id → { assessment_id → {kind, value,
                                                   score:{value,status,comment}} } },
       row_summaries: { enrollment_id → {letter, overall_proficiency, counts} } } */
export function _v2GradebookToCache(cid: string, payload: FvGradebookPayload) {
  payload = payload || {};
  var categories = (payload.categories || [])
    .map(function (c: FvCategoryRow) {
      return {
        id: c.id,
        name: c.name || '',
        weight: Number(c.weight || 0),
        displayOrder: Number(c.display_order || c.displayOrder || 0),
        calcMode: categoryCalcMode(c),
      };
    })
    .sort(function (a, b) {
      return a.displayOrder - b.displayOrder;
    });
  var students = _canonicalRosterRowsToStudents(payload.students || []).map(function (student: FvStudent) {
    return migrateStudent(Object.assign({}, student, { isFlagged: !!student.isFlagged }));
  });

  var assessments = (payload.assessments || []).map(function (a: FvAssessmentRow) {
    var categoryId = a.category_id || null;
    var maxPts = a.max_points != null ? Number(a.max_points) : null;
    var sMode = a.score_mode || 'proficiency';
    var tIds = a.tag_ids || a.tagIds || [];
    var assessment: FvAssessment = {
      id: a.id,
      title: a.title || '',
      description: a.description || '',
      date: _dateOnly(a.date_assigned),
      type: a.assessment_kind || (categoryId ? 'summative' : 'formative'),
      categoryId: categoryId,
      category_id: categoryId,
      tagIds: tIds,
      tag_ids: tIds,
      scoreMode: sMode,
      score_mode: sMode,
      maxPoints: sMode === 'complete' ? COMPLETE_MAX_POINTS : maxPts,
      max_points: sMode === 'complete' ? COMPLETE_MAX_POINTS : maxPts,
      weight: a.weight != null ? Number(a.weight) : 1,
      evidenceType: a.evidence_type || '',
      rubricId: a.rubric_id || '',
      moduleId: a.module_id || '',
      copyGroup: a.copy_group || null,
      coreCompetencyIds: _coreCompetencyIdsOf(a.core_competency_ids),
      isDraft: !!a.is_draft,
      studentsSeeFactored: !!a.students_see_factored,
      has_rubric: !!a.has_rubric,
      due_date: _dateOnly(a.due_date),
      assigned_at: _dateOnly(a.date_assigned),
      display_order: Number(a.display_order || 0),
      created_at: a.created_at || undefined, // when the piece was made (calc.js _pieceMadeAt); sent once the bundle has it
    };
    var collabMode = a.collab_mode || a.collabMode;
    var collabConfig = a.collab_config || a.collabConfig || {};
    if (collabMode) assessment.collaboration = _localCollabModeFromCanonical(collabMode);
    if (collabConfig.pairs) assessment.pairs = collabConfig.pairs;
    if (collabConfig.groups) assessment.groups = collabConfig.groups;
    if (collabConfig.excludedStudents) assessment.excludedStudents = collabConfig.excludedStudents;
    if (collabConfig.groupCount) assessment.groupCount = collabConfig.groupCount;
    if (collabConfig.gradedSeparately) assessment.gradedSeparately = collabConfig.gradedSeparately;
    _groupKeysFromConfig(assessment, collabConfig);
    return assessment;
  });

  _persistLoadedField(cid, 'categories', categories);
  _categoriesVersionLoaded(cid, payload.course);
  _persistLoadedField(cid, 'students', students);
  _persistLoadedField(cid, 'assessments', assessments);

  // Modules: hydrate from payload when the server returned them. If the server
  // omits the field (older migration not yet deployed), preserve whatever's
  // already in cache/localStorage so we don't blank a populated module list
  // during a client/server version skew.
  if (Array.isArray(payload.modules)) {
    var modules = payload.modules.map(function (m) {
      return {
        id: m.id,
        name: m.name || '',
        color: m.color || null,
        sortOrder: Number(m.display_order != null ? m.display_order : m.sortOrder || 0),
        created: m.created_at || m.created || null,
      };
    });
    _persistLoadedField(cid, 'modules', modules);
  }

  _cache.v2Gradebook[cid] = payload;
  var cellCache = _gradebookCellsToScoreCache(cid, assessments, payload.cells || {});
  _persistLoadedField(cid, 'scores', cellCache.scores);
  _persistLoadedField(cid, 'statuses', cellCache.statuses);

  // These fields come from follow-up reads in _doInitData(), and term ratings,
  // report config and course config aren't read from the server at all yet.
  // Keep what this device already has and default only what it doesn't:
  // blanking them here erased local report-card work on every load, and left
  // fields empty whenever a follow-up read failed.
  _keepOrDefaultField(cid, 'observations', {});
  _keepOrDefaultField(cid, 'courseConfigs', {});
  _keepOrDefaultField(cid, 'reportConfig', null);
  _keepOrDefaultField(
    cid,
    'learningMaps',
    (typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP[cid]) || { subjects: [], sections: [] },
  );
  _keepOrDefaultField(cid, 'termRatings', {});
  _keepOrDefaultField(cid, 'flags', {});
  _keepOrDefaultField(cid, 'goals', {});
  _keepOrDefaultField(cid, 'reflections', {});
  _keepOrDefaultField(cid, 'overrides', {});
  _keepOrDefaultField(cid, 'studentProfileSummaries', {});

  _cache.notes[cid] = _readCopy('notes', cid, {});
  _cache.modules[cid] = _readCopy('modules', cid, _readCopy('units', cid, [])) || [];
  _cache.rubrics[cid] = _readCopy('rubrics', cid, []);
  _noteRubricsSet(cid);
  _cache.customTags[cid] = _readCopy('custom-tags', cid, []);
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _gradebookCellsToScoreCache,
  _v2GradebookToCache,
});
