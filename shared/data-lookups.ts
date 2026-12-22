// @ts-check
/* data-lookups.ts — Finding an assessment, its rubric and a criterion by id, and what a score's key means.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { isUnlinkedTag, scoreTagIds } from './constants.ts';

/* A piece of work as this page holds it (getAssessments), the copy every
   screen draws from, so a grade is saved for the piece as the teacher sees
   it: its competencies, scoring, rubric and groups as they are now. The
   row the class load sent (_cache.v2Gradebook) is read only for a piece
   this page does not hold. Reading the load's row first sent a competency
   added since the load, and every competency of work switched from points,
   as the piece's overall score, and filled no group-mates: that row has
   collab_mode and collab_config, not collaboration and groups. */
export function _assessmentById(cid: string, aid: string) {
  var mine = _assessmentInClass(cid, aid); // shared/data-assessments.js: by an index kept with the list
  if (mine) return mine;
  var gb = _cache.v2Gradebook && _cache.v2Gradebook[cid];
  return (
    (gb &&
      (gb.assessments || []).find(function (assessment: FvAssessment) {
        return assessment && assessment.id === aid;
      })) ||
    null
  );
}

export function _rubricForAssessment(cid: string, assessment: FvAssessment) {
  if (!assessment) return null;
  var rubricId = assessment.rubricId || assessment.rubric_id;
  if (!rubricId) return null;
  return getRubricById(cid, rubricId) || null;
}

export function _rubricCriterionById(cid: string, assessment: FvAssessment, criterionId: string) {
  var rubric = _rubricForAssessment(cid, assessment);
  if (!rubric || !criterionId) return null;
  return (
    (rubric.criteria || []).find(function (criterion: FvCriterion) {
      return criterion && criterion.id === criterionId;
    }) || null
  );
}

/* The key an unscored entry carrying only the overall comment (or Note for
   the Report) sits under. Rubric work keys entries by criterion, and an
   entry under a competency there is moved onto its criteria
   (_migrateRubricScoreKeys), so it takes the first criterion. */
export function _noteOnlyScoreKey(cid: string, assessment: FvAssessment) {
  var rubric = _rubricForAssessment(cid, assessment);
  var first = rubric && (rubric.criteria || [])[0];
  if (first && first.id) return first.id;
  return scoreTagIds(assessment)[0] || '';
}

// A server rubric_score row is kept under its criterion's own id.
export function _rubricCriterionTagIds(cid: string, assessment: FvAssessment, criterionId: string) {
  return [criterionId];
}

/* What a score key names, for column headers and grading rows: a
   competency, a rubric criterion with no competency, or the one overall
   score. `tag` is set only for a competency. */
export function scoreKeyInfo(cid: string, assessment: FvAssessment, key: string) {
  var tag = getTagById(cid, key);
  if (tag) return { id: key, label: tag.label, text: tag.text, tag: tag };
  if (isUnlinkedTag(key)) return { id: key, label: 'Overall', text: 'Not linked to a competency' };
  var criterion = _rubricCriterionById(cid, assessment, key);
  if (criterion) {
    var name = criterion.name || 'Criterion';
    var codes = (criterion.tagIds || [])
      .map(function (tid: string) {
        var t = getTagById(cid, tid);
        return t ? t.code || t.label || '' : '';
      })
      .filter(Boolean);
    return {
      id: key,
      label: name,
      text: codes.length ? name + ' \u00b7 ' + codes.join(', ') : name + ': counts toward the overall grade only',
    };
  }
  return null;
}

/* Class settings (saveConfig, getCourseConfig, saveCourseConfig, _sendableCoursePatch, _discardWrite) are in shared/data-config-settings.js, which loads
   just after this file. getConfig stays here: saveCourses(COURSES) runs while this file loads and can reach it (getActiveCourse). */

/* Student Migration, and where scores are kept and saved (getScores, saveScores), are in shared/data-shape-upgrades.js, which loads just before this file. */

/* The class list (getStudents, saveStudents, _persistStudentsToCanonical, window.reorderRoster, window.importRosterCsv)
   is in shared/data-roster.js, which loads just after this file. */
/* Assessments (getAssessments, saveAssessments, _persistAssessmentsToCanonical, window.duplicateAssessment, window.saveCollab, _cleanOrphanedScores)
   are in shared/data-assessments.js, which loads just after this file. */
/* Notes (getNotes, saveNotes) are in shared/data-student-records.js, which loads just after this file. */

/*
  Score storage: gb-scores-{courseId}
  { studentId: [ { id, assessmentId, tagId, score(1-4), date, type, note, created } ] }
  Each score entry = one score for one student, one assessment, one tag.
  An assessment with 4 tags produces 4 score entries per student.
*/
/* Rubric criterion scores were once kept under the criterion's competencies,
   one slot shared by every criterion on that competency; each now sits
   under its own criterion id (docs/DECISIONS.md, "Rubric criteria score on
   their own"). Scores from an older save are moved once: each criterion
   takes the entry under its first competency, and rubric work's
   competency-keyed entries are dropped. It runs again when the class's
   rubrics change, so a rubric loaded later still moves its scores, and
   when a piece of work gains, changes or loses its rubric, so marks given
   by competency move as soon as the work is given a rubric, as a reload
   moves them. */
export var _rubricKeyedScores = new WeakMap();
// Counts up each time a class's rubrics are set (cache, save, load, re-key),
// so a scores object moved under one set of rubrics is looked at again under
// the next, and never otherwise.
export var _rubricsRev: Record<string, number> = {};
export function _noteRubricsSet(cid: string) {
  _rubricsRev[cid] = (_rubricsRev[cid] || 0) + 1;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _assessmentById,
  _rubricForAssessment,
  _rubricCriterionById,
  _noteOnlyScoreKey,
  scoreKeyInfo,
  _rubricKeyedScores,
  _rubricsRev,
  _noteRubricsSet,
});
