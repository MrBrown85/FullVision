// @ts-check
/* grade-card.ts — one student's (or group's) grading card. */

import type { Assessment } from '../data-api/assessments.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { _criterionGroupHtml, _notScoredHtml } from './grade-card-criteria.ts';
import { _completionBtnsHtml, _pointsHtml, _statusCode, _statusTrackHtml, _tagGroupHtml } from './grade-card-rows.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { MGradeLook } from './grade-look.ts';
import { _ownRubric, _rubricViewOn, _tagRows } from './grade-rubric.ts';
import { _assessmentById, Grading, cellOf, firstNameOf, rawStudent, studentAt } from './grade-shared.ts';

const MC = window.MComponents;

/* What is out of the ordinary on a card, as chips above the paper: IEP, MOD or ELL; a
       status (Late, Missing, Excused; set from ⋯, a tap on its chip takes it off) and, on a
       pair's or group's card, whose it is; Graded Separately. Nothing when there is nothing to say. */
// html-safe: names go through MC.esc; classes and labels are fixed words
function _chipsHtml(cid: string, aid: string, unit: PhoneGradeUnit) {
  var view = unit.view;
  var members = view ? view.members : [unit.st.id];
  var seen = {} as Record<string, boolean>;
  var html = '';
  var add = function (cls: string, text: string) {
    html += '<span class="' + cls + '">' + MC.esc(text) + '</span>';
  };
  members.forEach(function (m) {
    (studentAt(cid, m)?.designations || []).forEach(function ({ code, needsIep, isModified }) {
      var kind = needsIep ? 'iep' : isModified ? 'mod' : code === 'ELL' ? 'ell' : '';
      if (!kind || seen[kind]) return;
      seen[kind] = true;
      add('m-badge m-badge-' + kind, kind.toUpperCase());
    });
  });
  members.forEach(function (m) {
    // A pair's or group's chip says whose it is.
    var st = view ? studentAt(cid, m) : null;
    var who = st ? firstNameOf(st) + ': ' : '';
    if (view && !view.linked.includes(m)) return add('m-grade-chip', who + 'Graded Separately');
    var status = _statusCode(cellOf(cid, m, aid));
    if (status) html += MGradeLook.statusChip(m, aid, status, who + _STATUS_WORDS[status]);
  });
  if (unit.separateFrom) add('m-grade-chip', 'Graded Separately');
  return html ? '<div class="m-grade-chips">' + html + '</div>' : '';
}
var _STATUS_WORDS = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' };

/* What the card is marked on. Points and Complete/Incomplete are one value for
   the piece, so they get one control rather than one per competency. A rubric
   of the piece's own is scored by criterion (Competencies | Rubric, under ⋯);
   with nothing in, its criteria under Grade From Paper, each "Not scored ›" (or
   its level), until one is tapped (the board "Add Work for a Student"). */
// html-safe: _criterionGroupHtml, _notScoredHtml, _completionBtnsHtml, _tagGroupHtml and _pointsHtml are checked; ids are ours
function _marksHtml(cell: Cell, piece: Assessment, unit: PhoneGradeUnit, notInCard: boolean) {
  var cid = cell.classId;
  if (piece.scoring === 'complete')
    return (
      '<div class="m-score-group m-cmp-group" data-sid="' +
      cell.studentId +
      '" data-aid="' +
      piece.id +
      '">' +
      _completionBtnsHtml(readMark(cell).complete) +
      '</div>'
    );
  if (piece.scoring === 'points') return _pointsHtml(cell, piece, unit.label, _tagRows(cid, piece));
  var rubric = _rubricViewOn(cid, piece) ? _ownRubric(cid, piece) : null;
  if (!rubric)
    return _tagRows(cid, piece)
      .map(row => _tagGroupHtml(cell, row))
      .join('');
  if (notInCard && !Grading._paperOpen[cell.studentId + ':' + piece.id]) return _notScoredHtml(cell, rubric);
  return rubric.rows.map(row => _criterionGroupHtml(cell, row.id)).join('');
}
// The Overall Comment: the one feedback box on the work, as on the desktop (it prints on the rubric handout).
// html-safe: the label and the comment go through MC.esc; ids are ours
function _overallHtml(cell: Cell, unit: PhoneGradeUnit) {
  var id = 'm-overall-' + cell.studentId + '-' + cell.assessmentId;
  return (
    '<div class="m-overall"><label class="m-overall-label" for="' +
    id +
    '">' +
    MC.esc(MGradeLook.commentLabel(cell.classId, unit.st, unit)) +
    '</label><textarea class="m-overall-comment" id="' +
    id +
    '" rows="2" data-sid="' +
    cell.studentId +
    '" data-aid="' +
    cell.assessmentId +
    '">' +
    MC.esc(readMark(cell).comment) +
    '</textarea></div>'
  );
}
// html-safe: ids are ours; _marksHtml, _chipsHtml, _overallHtml and MGradePhotos' own markup are checked.
export function _renderStudentCard(cid: string, piece: Assessment, unit: PhoneGradeUnit) {
  var cell = cellOf(cid, unit.st.id, piece.id);
  // The student's work is drawn from the rows as today's layer has them (grade-photos.ts).
  var a = _assessmentById(cid, piece.id) as FvAssessment;
  var st = rawStudent(cid, unit.st.id);
  // A card with nothing in has Add Work, its own status track and Grade
  // From Paper (the board "Add Work for a Student").
  var notInCard = MGradePhotos.notInCard(cid, a, st, unit);
  var chips = _chipsHtml(cid, piece.id, unit);
  // A group's card whose piece has rows graded for each student: its parts (grade-group-rows.js).
  var marks = MGroupRows.marks(cid, unit.st, piece, unit, _marksHtml(cell, piece, unit, notInCard));
  // The paper, then the marks, each a card; chips ride on the first.
  var work = MGradePhotos.cardHtml(cid, a, st, unit, { status: notInCard ? _statusTrackHtml(cell) : '', chips: chips });
  return (
    '<div class="m-swiper-card" data-sid="' +
    cell.studentId +
    '"><div class="m-grade-card-surface' +
    (readMark(cell).locked ? ' m-card-status-disabled' : '') +
    '">' +
    MGradePhotos.pinHtml(cid, a, st, unit) +
    work +
    '<div class="m-grade-marks">' +
    (work ? '' : chips) +
    marks +
    _overallHtml(cell, unit) +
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
// A group's split card draws its rows here (teacher-mobile/grade-group-rows.js).
MGroupRows.configure({ critRow: _criterionGroupHtml, tagRow: _tagGroupHtml });
