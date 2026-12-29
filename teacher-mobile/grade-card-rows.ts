// @ts-check
/* grade-card-rows.ts — a grading card's other rows: a competency, points, Complete or Incomplete, and
   Missing and Excused. */

import { _fineTuneHtml } from './grade-card-criteria.ts';
import { _tagInfo, _tagState } from './grade-rubric.ts';

const MC = window.MComponents;

/* Missing and Excused, as one track on a card with nothing handed in
       (the board "Add Work for a Student"); Late waits for ⋯, where a status
       is set on work that is in. */
// html-safe: fixed labels; ids are ours
export function _statusTrackHtml(cid: string, st: FvStudent, assessment: FvAssessment, status: string | null) {
  return (
    '<div class="m-status-row" role="group" aria-label="Status">' +
    [
      ['NS', 'Missing'],
      ['EXC', 'Excused'],
    ]
      .map(function (pair) {
        return (
          '<button type="button" class="m-status-pill' +
          (status === pair[0] ? ' m-status-active' : '') +
          '" data-action="m-grade-status" data-val="' +
          pair[0] +
          '" data-sid="' +
          st.id +
          '" data-aid="' +
          assessment.id +
          '"' +
          (canSetAssignmentStatus(cid, st.id, assessment.id, pair[0]) ? '' : ' disabled') +
          ' aria-pressed="' +
          (status === pair[0]) +
          '">' +
          pair[1] +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
/* A competency's row (work scored by competency, not by rubric
       criterion): its name over a track, with − and + beside the name once a
       level is chosen, and `more` (a ⋯ on a group's split card) after them. */
// html-safe: labels go through MC.esc; colours through cssColor; ids and levels are ours or numbers
export function _tagGroupHtml(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  tid: string,
  stScores: FvScoreEntry[] | null,
  more?: string,
) {
  var rowIds = ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-tid="' + tid + '"';
  var info = _tagInfo(cid, assessment, tid);
  var now = _tagState(cid, st.id, assessment, tid, stScores);
  return (
    '<div class="m-score-group" data-level="' +
    (now.mixed ? 0 : now.level) +
    '"><div class="m-crit-head"><span class="m-crit-name"><span class="m-score-tag-dot" style="background:' +
    cssColor(info.color) +
    '"></span>' +
    MC.esc(info.label) +
    '</span><div class="m-crit-tools">' +
    _fineTuneHtml(rowIds, now.mixed ? 0 : now.level, now.mod, info.label!) +
    (more || '') +
    '</div></div>' +
    '<div class="m-score-btns" role="radiogroup" aria-label="Level for ' +
    MC.esc(info.label) +
    '">' +
    MC.levelButtonsHTML({
      order: levelOrderFor(cid),
      level: now.level,
      mod: now.mod,
      mixed: now.mixed,
      action: 'm-grade-score',
      attrs: rowIds,
    }) +
    '</div></div>'
  );
}
// The points control: − 17.5 / 24 +, and the percent under it.
// html-safe: names go through MC.esc; ids and numbers are ours
export function _pointsHtml(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  unit: PhoneGradeUnit,
  tagLines: string,
  tid: string,
) {
  var max = pointsPossibleFor(cid, st.id, assessment);
  var ids = ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-max="' + max + '"';
  var rawScore = getPointsScore(cid, st.id, assessment.id);
  return (
    '<div class="m-score-group m-pts-group" data-sid="' +
    st.id +
    '" data-aid="' +
    assessment.id +
    '" data-tid="' +
    tid +
    '">' +
    tagLines +
    '<div class="m-pts-row"><button type="button" class="m-pts-step" data-action="m-grade-points-dec"' +
    ids +
    ' aria-label="Minus 1">\u2212</button>' +
    '<input class="m-pts-input" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" placeholder="\u2014" aria-label="Points for ' +
    MC.esc(unit && unit.view ? unit.label : displayNameWithLast(st)) +
    ', out of ' +
    max +
    '" id="m-pts-' +
    st.id +
    '-' +
    assessment.id +
    '"' +
    ids +
    ' value="' +
    (rawScore != null ? formatPoints(rawScore) : '') +
    '"><span class="m-pts-of">/ ' +
    max +
    '</span><button type="button" class="m-pts-step" data-action="m-grade-points-inc"' +
    ids +
    ' aria-label="Plus 1">+</button></div>' +
    '<div class="m-pts-result"><span class="m-pts-pct" id="m-pts-pct-' +
    st.id +
    '-' +
    assessment.id +
    '">' +
    pointsPctHtml(rawScore, max, 0) +
    '</span>' +
    _factoredHtml(assessment, rawScore, max, 'm-pts-fac-' + st.id + '-' + assessment.id) +
    '</div></div>'
  );
}
/* ── Complete / Incomplete ──────────────────────────────── */
// html-safe: fixed markup; m is 'complete' or 'incomplete'.
export function _completionBtnsHtml(mark: string | null | undefined) {
  return (
    '<div class="m-cmp-btns">' +
    ['complete', 'incomplete']
      .map(function (m) {
        return (
          '<button class="m-cmp-btn m-cmp-' +
          m +
          (mark === m ? ' m-cmp-active' : '') +
          '" data-action="m-grade-completion" data-mark="' +
          m +
          '">' +
          (m === 'complete' ? '\u2713 Complete' : '\u2717 Incomplete') +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
/* Under the %, the score times its Factor, as the desktop grader shows it: "= 20 / 24"
       for 5 / 6 at 4× (constants.js's factoredPoints). Read-only; points work not at 1× only. */
export function _factoredText(a: PhoneFactorSource, value: number | null, max: number) {
  var fp = factoredPoints(a, value, max);
  return fp ? '= ' + formatPoints(fp.points) + ' / ' + formatPoints(fp.outOf) : '';
}
// html-safe: the id is ours, the factor a number and the text esc'd
function _factoredHtml(a: PhoneFactorSource, value: number | null, max: number, id: string) {
  if (!factoredPoints(a, 0)) return '';
  var attrs = ' id="' + id + '" data-factor="' + MC.esc(String(a.weight)) + '"';
  return '<span class="m-pts-factored"' + attrs + '>' + MC.esc(_factoredText(a, value, max)) + '</span>';
}
