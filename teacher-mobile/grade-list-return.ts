// @ts-check
/* grade-list-return.ts — the To Return lists: the Grade tab's and the student card's, and the returns they make. */

import { type Assessment, readAssessments } from '../data-api/assessments.ts';
import { readClassDetails } from '../data-api/classDetails.ts';
import {
  type AssessmentId,
  type ClassId,
  type StudentId,
  toAssessmentId,
  toClassId,
  toStudentId,
} from '../data-api/ids.ts';
import { readToReturn, returnGrades as giveGrades, returnWords, type ToReturn } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { holdsGrades } from '../data-api/waiting.ts';
import { _categoryName, _dayText, _rosterIds } from './grade-list-filters.ts';
import { phoneReturnKeeps } from './grade-take-back.ts';

const MC = window.MComponents;

/** An assessment with drafts, and what a Return of the class's would return. */
export type ToReturnRow = { a: Assessment; waiting: readonly StudentId[] };

const _newestFirst = (classId: ClassId): Assessment[] =>
  [...readAssessments(classId)].sort((a, b) => b.assigned.localeCompare(a.assigned));

/* Return the drafts `sids` hold on `aid`, and their partners'. The drafts
       are counted again here, so a question answered late returns what is
       waiting now. True when any was returned. */
function _returnDrafts(classId: ClassId, id: AssessmentId, sids: readonly StudentId[]) {
  var waiting = holdsGrades(classId) ? readToReturn(classId, id, sids) : null;
  if (!waiting || !giveGrades(classId, id, sids)) return false;
  phoneReturnKeeps(id, waiting.students);
  return true;
}
/* A Return that returns more than the one grade on screen, or names
       nobody, asks first (Colin, 2026-11-10), in the desktop's words: "Return
       3 Grades Now?", who is waiting and who a quiz leaves out, Return 3
       Graded and Cancel. `then` runs once the drafts are returned. */
function _askReturn(
  classId: ClassId,
  id: AssessmentId,
  waiting: ToReturn,
  sids: readonly StudentId[],
  from: HTMLElement | null | undefined,
  then: () => void,
) {
  var words = returnWords(waiting.students.length);
  MC.confirmSheet(
    words.question,
    [waiting.who, waiting.leftOut].filter(Boolean).join(' '),
    words.label,
    function () {
      if (_returnDrafts(classId, id, sids)) MC.haptic();
      then();
    },
    from!,
  );
}
/* ── The Grade tab's To Return list ──────────────────────────── */

// The assessments with a draft, newest first, each with who is waiting.
export function _toReturnRows(classId: ClassId): ToReturnRow[] {
  var ids = _rosterIds(classId);
  return _newestFirst(classId).flatMap(a => {
    var waiting = readToReturn(classId, a.id, ids);
    return waiting ? { a: a, waiting: waiting.students } : [];
  });
}
// The first names of those waiting, A to Z.
function _names(classId: ClassId, waiting: readonly StudentId[]) {
  return readStudents(classId, 'lastName')
    .filter(({ id }) => waiting.includes(id))
    .map(({ shortName }) => shortName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
}
// html-safe: n is a number
export function _toReturnSegHtml(n: number) {
  return 'To Return' + (n ? '<span class="m-seg-count" aria-hidden="true">' + n + '</span>' : '');
}
export function _toReturnSegLabel(n: number) {
  return n ? 'To Return, ' + n + (n === 1 ? ' draft' : ' drafts') : '';
}
// html-safe: titles, names, the category and the class name go through MC.esc; ids are ours; counts are numbers
export function _toReturnHtml(classId: ClassId, rows: readonly ToReturnRow[]) {
  if (!rows.length) {
    var course = readClassDetails(classId);
    return (
      '<div class="m-empty m-to-return-empty"><div class="m-empty-title">Nothing to Return</div>' +
      '<div class="m-empty-subtitle">' +
      MC.esc('No grades are waiting as drafts in ' + ((course && course.name) || 'this class') + '.') +
      '</div>' +
      '<button type="button" class="m-btn-ghost" data-action="m-grade-seg" data-val="all">See All Assessments</button>' +
      '</div>'
    );
  }
  return (
    '<div class="m-list m-to-return-list">' +
    rows
      .map(function (row) {
        var a = row.a;
        var n = row.waiting.length;
        var meta = [_categoryName(classId, a), _dayText(a.assigned)].filter(Boolean);
        return (
          '<div class="m-to-return-row" data-aid="' +
          a.id +
          '">' +
          // Opens the grading screen on the first draft.
          '<button type="button" class="m-to-return-open" data-action="m-grade-assess" data-open="draft" data-aid="' +
          a.id +
          '">' +
          '<span class="m-to-return-title">' +
          MC.esc(a.title) +
          '</span>' +
          '<span class="m-to-return-who"><span class="m-draft-mark">' +
          n +
          (n === 1 ? ' draft' : ' drafts') +
          '</span><span class="m-to-return-names">' +
          MC.esc(_names(classId, row.waiting)) +
          '</span></span>' +
          '<span class="m-to-return-meta">' +
          MC.esc(meta.join(' · ')) +
          '</span>' +
          '</button>' +
          '<button type="button" class="m-return-btn" data-action="m-grade-return-all" data-aid="' +
          a.id +
          '" aria-label="' +
          MC.esc(returnWords(n).label + ', ' + a.title) +
          '"><span>Return ' +
          n +
          '</span></button>' +
          '</div>'
        );
      })
      .join('') +
    '</div>' +
    '<p class="m-to-return-note">Graded but not returned. Students see these after you return them.</p>'
  );
}
/* The To Return list and its count, drawn again from the class as it is
       now: after a return, and when the Grade tab comes back from a grading
       screen (shell.js). Nothing is drawn in a class that holds no grades. */
export function refreshToReturn(cid: string) {
  var classId = cid ? toClassId(cid) : null;
  if (!classId || !holdsGrades(classId)) return;
  var panel = document.getElementById('m-grade-to-return');
  if (!panel) return;
  var rows = _toReturnRows(classId);
  var n = rows.reduce(function (sum: number, row: ToReturnRow) {
    return sum + row.waiting.length;
  }, 0);
  // html-safe: built by _toReturnHtml
  panel.innerHTML = _toReturnHtml(classId, rows);
  var seg = document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="toreturn"]');
  if (!seg) return;
  // html-safe: built by _toReturnSegHtml
  seg.innerHTML = _toReturnSegHtml(n);
  if (n) seg.setAttribute('aria-label', _toReturnSegLabel(n));
  else seg.removeAttribute('aria-label');
}
/* Return N on a To Return row. The button shows a count and no names,
       so it asks first, for one draft too. Afterwards the list is drawn
       again; the row is gone, so the next row, or the To Return tab, takes
       the focus. */
export function askReturnAll(cid: string, aid: string, button: HTMLElement | null | undefined) {
  var classId = toClassId(cid);
  var id = toAssessmentId(aid);
  if (!holdsGrades(classId)) return;
  var ids = _rosterIds(classId);
  var waiting = readToReturn(classId, id, ids);
  if (!waiting) return refreshToReturn(cid);
  _askReturn(classId, id, waiting, ids, button, function () {
    var rows = Array.prototype.slice.call(document.querySelectorAll('#m-grade-to-return .m-to-return-row'));
    var at = rows.findIndex(function (r) {
      return r.getAttribute('data-aid') === aid;
    });
    refreshToReturn(cid);
    var left = document.querySelectorAll('#m-grade-to-return .m-to-return-open');
    var next =
      left[Math.min(Math.max(at, 0), left.length - 1)] ||
      document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="toreturn"]');
    if (next) (next as HTMLElement).focus({ preventScroll: true });
  });
}
/* ── The student card's To Return list ───────────────────────── */

/* The assessments on which `sid` has a draft, newest first: the rows of
       the card's To Return list (teacher-mobile/card-widgets.js). Empty in a
       class that holds no grades. */
export function studentDrafts(cid: string, sid: string) {
  var classId = toClassId(cid);
  if (!holdsGrades(classId)) return [];
  return _newestFirst(classId).filter(({ id }) => readToReturn(classId, id, [toStudentId(sid)]));
}
/* Return on a row of the card's To Return list. The row names the
       student and shows the grade, so returning that one grade is one tap.
       On pair or group work a partner's draft is returned with it, so it
       asks first and names everyone. `then` runs once the return is done. */
export function returnFromCard(
  cid: string,
  aid: string,
  sid: string,
  button: HTMLElement | null | undefined,
  then: () => void,
) {
  var classId = toClassId(cid);
  var id = toAssessmentId(aid);
  var sids = [toStudentId(sid)];
  if (!holdsGrades(classId)) return;
  var waiting = readToReturn(classId, id, sids);
  if (!waiting) return then();
  if (waiting.students.length > 1) return _askReturn(classId, id, waiting, sids, button, then);
  if (_returnDrafts(classId, id, sids)) MC.haptic();
  then();
}
