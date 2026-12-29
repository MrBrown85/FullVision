// @ts-check
/* grade-rubric.ts — what a grading card's rows show: an assessment's own rubric, and the level and ± on a
   criterion or a competency. */

import { Grading, _assessmentById } from './grade-shared.ts';

/* A competency row's level and ±: its own entry, or on rubric work the
       level of the criteria that feed it. Levels 1-4 only: 'No Evidence'
       (stored as 0) is reached by tapping the chosen level off, and reads as
       no level chosen, as a fresh card does (every layer treats `score > 0`
       alike). */
export function _tagState(
  cid: string,
  sid: string,
  assessment: FvAssessment,
  tid: string,
  stScores?: FvScoreEntry[] | null,
) {
  var rowState = _rubricRowState(cid, sid, assessment, tid);
  if (rowState)
    return { level: rowState.level ? roundLevel(rowState.level) : 0, mod: rowState.mod, mixed: !!rowState.mixed };
  var existing = (stScores || getScores(cid)[sid] || []).filter(function (s: FvScoreEntry) {
    return s.assessmentId === assessment.id && s.tagId === tid;
  });
  if (!existing.length) return { level: 0, mod: 0, mixed: false };
  var last = existing[existing.length - 1];
  return {
    level: last.score ? roundLevel(last.score) : 0,
    mod: normalizeScoreMod(last.score, last.mod),
    mixed: false,
  };
}
// A competency's name and its section's colour, as its row shows them.
export function _tagInfo(cid: string, assessment: FvAssessment, tid: string) {
  var tag = getTagById(cid, tid);
  var sec = getSectionForTag(cid, tid);
  var key = tag ? null : scoreKeyInfo(cid, assessment, tid);
  var label = tag
    ? tag.label || tag.name || tag.shortName || tag.code || ''
    : key
      ? key.label
      : 'No longer in the learning map';
  return { label: label, color: sec ? sec.color : '#888' };
}
/* ── Rubric view (Rubric Bank plan §5, PR 10) ──────────────────
       An assessment with a rubric of its own is scored by criterion, as the
       desktop's Rubric view does: one row per criterion whose level is saved
       under each of its competencies (rubricCriterionScoreKeys). Tags | Rubric
       switches back to one row per competency. An Advanced Rubric's criterion
       also has a Checks button that opens its checkboxes under the row;
       ticking writes the level they suggest unless the teacher picked one by
       hand (RubricChecks.levelAfterTick). */
export function _ownRubric(cid: string, assessment: FvAssessment | null) {
  if (!assessment || !assessment.rubricId) return null;
  if (isPointsScored(assessment) || isCompletionScored(assessment)) return null;
  return getRubricById(cid, assessment.rubricId) || null;
}
export function _rubricViewOn(cid: string, assessment: FvAssessment | null) {
  return !!_ownRubric(cid, assessment) && Grading._rubricView[(assessment as FvAssessment).id] !== false;
}
export function _isAdvanced(rubric: FvRubric | null | undefined) {
  return !!rubric && typeof rubricStyle === 'function' && rubricStyle(rubric) === 'advanced';
}
/* A Six-Point rubric (shared/rubric-scale.js): six scores and no ±, each
       stored as the level and ± it counts as, so these read and write the
       stored pair. Its checklist works as an Advanced Rubric's. */
// The rubric when it has level columns of its own, else null.
export function _isSix(rubric: FvRubric | null | undefined) {
  return !!window.RubricScale && RubricScale.has(rubric) ? rubric : null;
}
export function _sixOf(cid: string, aid: string) {
  return _isSix(_ownRubric(cid, _assessmentById(cid, aid)));
}
// A criterion's six-point score from its _critState, 0 for none.
export function _sixNow(rubric: FvRubric, state: PhoneLevelState) {
  return state.level ? RubricScale.fromStored(rubric, state.level, state.mod) : 0;
}
export function _findCriterion(cid: string, aid: string, critId: string) {
  var a = _assessmentById(cid, aid);
  var rubric = _ownRubric(cid, a);
  var crit = rubric
    ? (rubric.criteria || []).find(function (c: PhoneCriterion) {
        return c.id === critId;
      })
    : null;
  return crit ? { assessment: a, rubric: rubric!, crit: crit } : null;
}
/* A criterion's level and ±. It is saved under one key
       (rubricCriterionScoreKeys), so it is never mixed. */
export function _critState(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
  var entries = getScores(cid)[sid] || [];
  var tid = rubricCriterionScoreKeys(crit)[0];
  var e =
    tid &&
    entries.find(function (s: FvScoreEntry) {
      return s.assessmentId === aid && s.tagId === tid;
    });
  if (!e || !(e.score > 0)) return { level: 0, mod: 0, mixed: false };
  return { level: e.score, mod: normalizeScoreMod(e.score, e.mod, !!_sixOf(cid, aid)), mixed: false };
}
/* A competency row on rubric work is scored through the criteria that
       feed it, as on the desktop: it shows their level (one level, or the
       lowest marked mixed, with no ±), and a level set on it goes to each of
       them. Null for any other row, which is scored on its own. */
export function _rubricRowState(cid: string, sid: string, assessment: FvAssessment, tid: string) {
  if (!_ownRubric(cid, assessment)) return null;
  var crits = rubricCriteriaForTag(cid, assessment, tid);
  if (!crits.length) return null;
  var lv = competencyLevelFromCriteria(cid, sid, assessment, tid, crits);
  if (!lv) return { level: 0, mod: 0, mixed: false };
  return { level: lv.score, mod: lv.mixed ? 0 : lv.mod, mixed: !!lv.mixed };
}
export function _currentEntry(cid: string, sid: string, aid: string, tid: string) {
  var matches = (getScores(cid)[sid] || []).filter(function (s: FvScoreEntry) {
    return s.assessmentId === aid && s.tagId === tid;
  });
  return matches.length ? matches[matches.length - 1] : null;
}
