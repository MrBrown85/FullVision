// @ts-check
/* grade-list-rows.ts — one row of the Grade tab's list, the To Grade segment and All Caught Up. */

import { ListState, _gradedCountFor, _matchesAllFilters } from './grade-list-filters.ts';
import { MGradeQuiz } from './grade-quiz.ts';
import { TeamPhone } from './team-phone.ts';

const MC = window.MComponents;

function _assessmentBadgeData(cid: string, assessment: FvAssessment) {
  var categoryId = getAssessmentCategoryId(assessment);
  return {
    label: getAssessmentCategoryName(cid, assessment),
    className: categoryId || (assessment && assessment.type === 'summative') ? 'm-type-summative' : 'm-type-formative',
  };
}
/* ── Student work on the list (S7-F1) ────────────────────────
       In a class whose students send work (MGradePhotos.on: the build
       switch and Send Work), the list opens on To Grade: the pieces with
       work waiting, each saying how many are waiting and how many are not
       in, with a ⋯ menu. With nothing waiting it says All Caught Up. The
       filter sheet applies as it is tapped. In any other class none of
       this is drawn. */
var _MORE_ROW_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
var _CAMERA_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
// html-safe: n is a number
export function _toGradeSegHtml(cid: string, active: boolean, holds: boolean) {
  var n = MGradePhotos.classToGrade(cid);
  return (
    '<button class="m-seg-btn' +
    (active ? ' m-seg-active' : '') +
    '" data-action="m-grade-seg" data-val="tograde"' +
    (holds ? ' aria-pressed="' + active + '"' : '') +
    ' aria-label="To Grade, ' +
    n +
    '">To Grade<span class="m-seg-count" aria-hidden="true">' +
    n +
    '</span></button>'
  );
}
/* One piece on the list: its name and ⋯ (in a class that takes work), what
       waits ("3 to Grade" strong, "20 Not In" a chip) and the bar. The line of
       category, date and count stays on a piece with nothing waiting, where
       it tells one piece from another. */
// html-safe: the title and category go through MC.esc; ids are ours; counts are numbers; dateStr is a date
export function _rowHtml(cid: string, a: FvAssessment, shown: boolean) {
  var students = getStudents(cid);
  var dateStr = a.date
    ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
    : 'No Date';
  var gradedCount = _gradedCountFor(a, students, getScores(cid));
  var total = students.length;
  var pct = total > 0 ? Math.min(100, Math.max(0, Math.round((gradedCount / total) * 100))) : 0;
  var takes = MGradePhotos.on(cid);
  // GraderWork's counts (grade-photos.js): a group graded together is one to grade; a quiz's, grade-quiz.js.
  const quiz = MGradeQuiz.waiting(cid, a);
  var waiting = quiz || (takes ? MGradePhotos.toGradeCount(cid, a) : 0);
  var out = takes ? MGradePhotos.notIn(cid, a).length : 0;
  var counts = TeamPhone.pill(cid, a);
  if (waiting) counts += '<span class="m-tg-pill">' + (quiz ? '' : _CAMERA_ICON) + waiting + ' to Grade</span>';
  if (out) counts += '<span class="m-tg-notin">' + out + ' Not In</span>';
  if (!counts && takes && MGradePhotos.takes(cid, a) && gradedCount >= total && total > 0)
    counts = '<span class="m-tg-done">All Graded</span>';
  var line = '';
  if (!waiting) {
    var tagCount = (a.tagIds || []).length;
    var badge = _assessmentBadgeData(cid, a);
    line =
      '<div class="m-tg-line">' +
      // A class with no categories shows no "No Category" chip.
      (showsCategoryBadge(cid, a)
        ? '<span class="m-type-badge ' + badge.className + '">' + MC.esc(badge.label) + '</span>'
        : '') +
      '<span>' +
      dateStr +
      '</span>' +
      (takes ? '' : '<span>' + tagCount + (tagCount !== 1 ? ' competencies' : ' competency') + '</span>') +
      '</div>';
  }
  return (
    '<div class="m-tg-row" data-action="' +
    (quiz ? 'm-grade-row-menu' : 'm-grade-assess') + // a quiz's sheet says where it is graded (grade-quiz.js)
    '" data-aid="' +
    a.id +
    '" data-tg="' +
    waiting +
    '"' +
    (shown ? '' : ' hidden') +
    '><div class="m-tg-body"><div class="m-tg-title">' +
    MC.esc(a.title) +
    '</div>' +
    (counts ? '<div class="m-tg-counts">' + counts + '</div>' : '') +
    line +
    '<div class="m-progress-bar"><div class="m-progress-fill" style="width:' +
    pct +
    '%"></div></div></div>' +
    (takes
      ? '<button type="button" class="m-tg-more" data-action="m-grade-row-menu" data-aid="' +
        a.id +
        '" aria-label="' +
        MC.esc('More for ' + a.title) +
        '">' +
        _MORE_ROW_ICON +
        '</button>'
      : MC.ICONS.chevronRight) +
    '</div>'
  );
}
// html-safe: the class name goes through MC.esc
export function _caughtUpHtml(cid: string, sorted: FvAssessment[], ctx: PhoneListContext) {
  var any = sorted.some(function (a: FvAssessment) {
    return _matchesAllFilters(a, ctx);
  });
  var course = COURSES[cid];
  return (
    '<div class="m-empty m-tg-caught" id="m-grade-caught"' +
    (ListState._segmentMode === 'tograde' && !any ? '' : ' hidden') +
    '><div class="m-tg-caught-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
    '<div class="m-empty-title">All Caught Up</div>' +
    '<div class="m-empty-subtitle">' +
    MC.esc('Nothing is waiting to grade in ' + ((course && course.name) || 'this class') + '.') +
    '</div>' +
    '<button type="button" class="m-tg-caught-btn" data-action="m-grade-seg" data-val="all">See All Assessments</button>' +
    '</div>'
  );
}
