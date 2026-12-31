// @ts-check
/* grade-list-rows.ts — one row of the Grade tab's list, the To Grade segment and All Caught Up. */

import { type Assessment, readLinesLinked } from '../data-api/assessments.ts';
import { readClassDetails } from '../data-api/classDetails.ts';
import type { ClassId } from '../data-api/ids.ts';
import { takesSentWork } from '../data-api/recentWork.ts';
import { readQuizToGrade, takesWork } from '../data-api/waiting.ts';
import {
  type ListContext,
  ListState,
  _categoryName,
  _classToGrade,
  _dayText,
  _matchesAllFilters,
  _notIn,
  _sentToGrade,
} from './grade-list-filters.ts';
import { TeamPhone } from './team-phone.ts';

const MC = window.MComponents;

/* ── Student work on the list (S7-F1) ────────────────────────
       In a class whose students send work (takesSentWork: the Student
       Page and Send Work), the list opens on To Grade: the pieces with
       work waiting, each saying how many are waiting and how many are not
       in, with a ⋯ menu. With nothing waiting it says All Caught Up. The
       filter sheet applies as it is tapped. In any other class none of
       this is drawn. */
const _MORE_ROW_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
const _CAMERA_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
// html-safe: n is a number
export function _toGradeSegHtml(classId: ClassId, active: boolean, holds: boolean) {
  const n = _classToGrade(classId);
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
// html-safe: the title and category go through MC.esc; ids are ours; counts are numbers; the day is a date
export function _rowHtml(a: Assessment, ctx: ListContext) {
  const { classId, total } = ctx;
  const gradedCount = ctx.graded[a.id].length;
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((gradedCount / total) * 100))) : 0;
  const takes = takesSentWork(classId);
  // A group graded together is one to grade; a quiz's are its answers (grade-quiz.js).
  const quiz = readQuizToGrade(classId, a.id);
  const waiting = quiz || _sentToGrade(classId, a.id);
  const out = _notIn(classId, a.id).length;
  let counts = TeamPhone.pill(classId, a.id);
  if (waiting) counts += '<span class="m-tg-pill">' + (quiz ? '' : _CAMERA_ICON) + waiting + ' to Grade</span>';
  if (out) counts += '<span class="m-tg-notin">' + out + ' Not In</span>';
  if (!counts && takes && takesWork(classId, a.id) && gradedCount >= total && total > 0)
    counts = '<span class="m-tg-done">All Graded</span>';
  let line = '';
  if (!waiting) {
    const tagCount = readLinesLinked(classId)[a.id];
    const category = _categoryName(classId, a);
    line =
      '<div class="m-tg-line">' +
      // A class with no categories shows no "No Category" chip.
      (category
        ? '<span class="m-type-badge ' +
          (a.categoryId ? 'm-type-summative' : 'm-type-formative') +
          '">' +
          MC.esc(category) +
          '</span>'
        : '') +
      '<span>' +
      _dayText(a.assigned) +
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
    (_matchesAllFilters(a, ctx) ? '' : ' hidden') +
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
export function _caughtUpHtml(sorted: Assessment[], ctx: ListContext) {
  const any = sorted.some(a => _matchesAllFilters(a, ctx));
  const course = readClassDetails(ctx.classId);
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
