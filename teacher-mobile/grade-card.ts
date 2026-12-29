// @ts-check
/* grade-card.ts — one student's (or group's) grading card. */

import { Grading } from './grade-shared.ts';
import { MGradeLook } from './grade-look.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { _completionBtnsHtml, _pointsHtml, _statusTrackHtml, _tagGroupHtml } from './grade-card-rows.ts';
import { _criterionGroupHtml, _notScoredHtml } from './grade-card-criteria.ts';
import { _ownRubric, _rubricViewOn, _tagInfo } from './grade-rubric.ts';

const MC = window.MComponents;

/* What is out of the ordinary on a card, as chips above the paper: IEP, MOD or ELL; a
       status (Late, Missing, Excused; set from ⋯, a tap on its chip takes it off) and, on a
       pair's or group's card, whose it is; Graded Separately. Nothing when there is nothing to say. */
// html-safe: names go through MC.esc; classes and labels are fixed words
function _chipsHtml(cid: string, assessment: FvAssessment, unit: PhoneGradeUnit, allStatuses: Record<string, string>) {
  var members = unit.view ? unit.view.members : [unit.st.id];
  var students = getStudents(cid);
  var seen = {} as Record<string, boolean>;
  var html = '';
  var add = function (cls: string, text: string) {
    html += '<span class="' + cls + '">' + MC.esc(text) + '</span>';
  };
  members.forEach(function (m: string) {
    var st = students.find(function (x: FvStudent) {
      return x.id === m;
    });
    if (!st) return;
    (st.designations || []).forEach(function (code: string) {
      var des = (BC_DESIGNATIONS as Record<string, { iep?: boolean; modified?: boolean }>)[code];
      var kind = des && des.iep ? 'iep' : des && des.modified ? 'mod' : code === 'ELL' ? 'ell' : '';
      if (!kind || seen[kind]) return;
      seen[kind] = true;
      add('m-badge m-badge-' + kind, kind.toUpperCase());
    });
  });
  members.forEach(function (m: string) {
    var st = students.find(function (x: FvStudent) {
      return x.id === m;
    });
    // A pair's or group's chip says whose it is.
    var who = unit.view && st ? (displayNameFirst(st) || displayName(st)) + ': ' : '';
    if (unit.view && isGradedSeparately(assessment, m)) return add('m-grade-chip', who + 'Graded Separately');
    var status = allStatuses[m + ':' + assessment.id] || null;
    if (status)
      html += MGradeLook.statusChip(m, assessment.id, status, who + (_STATUS_WORDS as Record<string, string>)[status]);
  });
  if (unit.separateFrom) add('m-grade-chip', 'Graded Separately');
  return html ? '<div class="m-grade-chips">' + html + '</div>' : '';
}
var _STATUS_WORDS = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' };
// html-safe: names, labels and criterion text go through MC.esc; colours through cssColor; ids, levels and points are ours or numbers; _criterionGroupHtml, _completionBtnsHtml, _tagGroupHtml, _pointsHtml, _chipsHtml, MC.levelButtonsHTML and pointsPctHtml are checked.
export function _renderStudentCard(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  allScores: PhoneScoreMap,
  allStatuses: Record<string, string>,
  unit: PhoneGradeUnit,
) {
  var stScores = allScores[st.id] || [];
  var status = allStatuses[st.id + ':' + assessment.id] || null;
  // Points and Complete/Incomplete are one value per assessment, so they get
  // one control rather than one per competency.
  var isPoints = assessment.scoreMode === 'points';
  // A card with nothing in has Add Work, its own status track and Grade
  // From Paper (the board "Add Work for a Student").
  var notInCard = MGradePhotos.notInCard(cid, assessment, st, unit);
  var chips = _chipsHtml(cid, assessment, unit, allStatuses);

  var tagGroups = '';
  if (isCompletionScored(assessment)) {
    tagGroups =
      '<div class="m-score-group m-cmp-group" data-sid="' +
      st.id +
      '" data-aid="' +
      assessment.id +
      '">' +
      _completionBtnsHtml(getCompletionMark(cid, st.id, assessment.id)) +
      '</div>';
  }
  // A rubric of the assessment's own is scored by criterion (Competencies | Rubric, under ⋯).
  var rubric = _rubricViewOn(cid, assessment) ? _ownRubric(cid, assessment) : null;
  if (rubric) {
    tagGroups = (rubric.criteria || [])
      .map(function (crit: PhoneCriterion) {
        return _criterionGroupHtml(cid, st, assessment, rubric!, crit);
      })
      .join('');
  }
  // Nothing in: the criteria under Grade From Paper, each "Not scored ›"
  // (or its level), until one is tapped (the board "Add Work for a Student").
  if (notInCard && rubric && !Grading._paperOpen[st.id + ':' + assessment.id])
    tagGroups = _notScoredHtml(cid, st, assessment, rubric);
  var ptsTagLines = '';
  var ptsTid = null as string | null;
  // Rubric work lists the competencies its criteria feed, as the desktop's
  // Competencies view does (rubricCompetencyRowKeys).
  (isCompletionScored(assessment) || rubric ? [] : rubricCompetencyRowKeys(cid, assessment)).forEach(function (
    tid: string,
  ) {
    if (!(isPoints && assessment.maxPoints)) return (tagGroups += _tagGroupHtml(cid, st, assessment, tid, stScores));
    // Points mode: one score for the assessment, drawn after the loop
    // under every competency it assesses.
    var info = _tagInfo(cid, assessment, tid);
    ptsTagLines +=
      '<div class="m-score-tag-label"><span class="m-score-tag-dot" style="background:' +
      cssColor(info.color) +
      '"></span>' +
      MC.esc(info.label) +
      '</div>';
    if (ptsTid === null) ptsTid = tid;
  });
  if (ptsTid !== null) tagGroups += _pointsHtml(cid, st, assessment, unit, ptsTagLines, ptsTid);
  // A group's card whose piece has rows graded for each student: its parts (grade-group-rows.js).
  tagGroups = MGroupRows.marks(cid, st, assessment, unit, tagGroups);

  // The Overall Comment: the one feedback box on the work, as on the
  // desktop (score.comment; it prints on the rubric handout).
  var commentText = getScoreComment(cid, st.id, assessment.id);
  var commentId = 'm-overall-' + st.id + '-' + assessment.id;
  var commentRow =
    '<div class="m-overall">' +
    '<label class="m-overall-label" for="' +
    commentId +
    '">' +
    MC.esc(MGradeLook.commentLabel(cid, st, unit)) +
    '</label>' +
    '<textarea class="m-overall-comment" id="' +
    commentId +
    '" rows="2" data-sid="' +
    st.id +
    '" data-aid="' +
    assessment.id +
    '">' +
    MC.esc(commentText) +
    '</textarea></div>';

  // The paper, then the marks, each a card; chips ride on the first.
  var work = MGradePhotos.cardHtml(cid, assessment, st, unit, {
    status: notInCard ? _statusTrackHtml(cid, st, assessment, status) : '',
    chips: chips,
  });
  return (
    '<div class="m-swiper-card" data-sid="' +
    st.id +
    '">' +
    '<div class="m-grade-card-surface' +
    (status === 'NS' || status === 'EXC' ? ' m-card-status-disabled' : '') +
    '">' +
    MGradePhotos.pinHtml(cid, assessment, st, unit) +
    work +
    '<div class="m-grade-marks">' +
    (work ? '' : chips) +
    tagGroups +
    commentRow +
    '</div></div></div>'
  );
}
export function _fitCritComment(el: HTMLElement) {
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}
export function _fitCritComments(root: HTMLElement) {
  if (!root || !root.querySelectorAll) return;
  (root.querySelectorAll('.m-crit-comment, .m-crit-own-input') as NodeListOf<HTMLTextAreaElement>).forEach(function (
    el: HTMLTextAreaElement,
  ) {
    if (el.value) _fitCritComment(el);
  });
}
// The Line for One Student (teacher-mobile/crit-own.js) borrows these.
// A group's split card draws its rows here (teacher-mobile/grade-group-rows.js).
MGroupRows.configure({ critRow: _criterionGroupHtml, tagRow: _tagGroupHtml });
