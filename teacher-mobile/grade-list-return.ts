// @ts-check
/* grade-list-return.ts — the To Return lists: the Grade tab's and the student card's, and the returns they make. */

import { Grader } from '../shared/grader.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { _holdsGrades } from './grade-shared.ts';
import { phoneReturnKeeps } from './grade-take-back.ts';

const MC = window.MComponents;

// Every student in the class: the phone's lists hide nobody.
function _rosterIds(cid: string) {
  return sortStudents(getStudents(cid), 'lastName').map(function (s: FvStudent) {
    return s.id;
  });
}
/* Return the drafts `sids` hold on `aid`, and their partners': the
       grader is handed each one's whole pair or group, as the desktop's
       Return hands it, and returns the drafts among them. The drafts are
       counted again here, so a question answered late returns what is
       waiting now. True when any was returned. */
function _returnDrafts(cid: string, aid: string, sids: string[]) {
  if (!_holdsGrades(cid)) return false;
  var waiting = GraderWork.draftsIn(cid, aid, sids);
  if (!waiting.length) return false;
  phoneReturnKeeps(aid, Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting)).enrollment_ids);
  return true;
}
/* A Return that returns more than the one grade on screen, or names
       nobody, asks first (Colin, 2026-11-10), in the desktop's words: "Return
       3 Grades Now?", who is waiting and who a quiz leaves out, Return 3
       Graded and Cancel. `then` runs once the drafts are returned. */
function _askReturn(
  cid: string,
  aid: string,
  waiting: string[],
  sids: string[],
  from: HTMLElement | null | undefined,
  then: () => void,
) {
  var n = waiting.length;
  MC.confirmSheet(
    GradeState.returnQuestion(n),
    GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, aid, sids),
    GradeState.returnNGraded(n),
    function () {
      if (_returnDrafts(cid, aid, sids)) MC.haptic();
      then();
    },
    from!,
  );
}
/* ── The Grade tab's To Return list ──────────────────────────── */

// The assessments with a draft, newest first, each with who is waiting.
export function _toReturnRows(cid: string) {
  var ids = _rosterIds(cid);
  return getAssignedAssessments(cid)
    .slice()
    .sort(function (a: FvAssessment, b: FvAssessment) {
      return (b.date || '').localeCompare(a.date || '');
    })
    .map(function (a: FvAssessment) {
      return { a: a, waiting: GraderWork.draftsReturned(cid, a.id, ids) };
    })
    .filter(function (row: PhoneToReturnRow) {
      return row.waiting.length > 0;
    });
}
// html-safe: n is a number
export function _toReturnSegHtml(n: number) {
  return 'To Return' + (n ? '<span class="m-seg-count" aria-hidden="true">' + n + '</span>' : '');
}
export function _toReturnSegLabel(n: number) {
  return n ? 'To Return, ' + n + (n === 1 ? ' draft' : ' drafts') : '';
}
// html-safe: titles, names, the category and the class name go through MC.esc; ids are ours; counts are numbers
export function _toReturnHtml(cid: string, rows: PhoneToReturnRow[]) {
  if (!rows.length) {
    var course = COURSES[cid];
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
      .map(function (row: PhoneToReturnRow) {
        var a = row.a;
        var n = row.waiting.length;
        var meta = [];
        if (showsCategoryBadge(cid, a)) meta.push(getAssessmentCategoryName(cid, a));
        meta.push(
          a.date ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : 'No Date',
        );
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
          MC.esc(GradeState.draftNames(cid, row.waiting).join(', ')) +
          '</span></span>' +
          '<span class="m-to-return-meta">' +
          MC.esc(meta.join(' · ')) +
          '</span>' +
          '</button>' +
          '<button type="button" class="m-return-btn" data-action="m-grade-return-all" data-aid="' +
          a.id +
          '" aria-label="' +
          MC.esc(GradeState.returnNGraded(n) + ', ' + a.title) +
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
  if (!_holdsGrades(cid)) return;
  var panel = document.getElementById('m-grade-to-return');
  if (!panel) return;
  var rows = _toReturnRows(cid);
  var n = rows.reduce(function (sum: number, row: PhoneToReturnRow) {
    return sum + row.waiting.length;
  }, 0);
  // html-safe: built by _toReturnHtml
  panel.innerHTML = _toReturnHtml(cid, rows);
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
  if (!_holdsGrades(cid)) return;
  var ids = _rosterIds(cid);
  var waiting = GraderWork.draftsReturned(cid, aid, ids);
  if (!waiting.length) return refreshToReturn(cid);
  _askReturn(cid, aid, waiting, ids, button, function () {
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
  if (!_holdsGrades(cid)) return [];
  return getAssignedAssessments(cid)
    .filter(function (a: FvAssessment) {
      return GraderWork.draftsIn(cid, a.id, [sid]).length > 0;
    })
    .sort(function (a: FvAssessment, b: FvAssessment) {
      return (b.date || '').localeCompare(a.date || '');
    });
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
  if (!_holdsGrades(cid)) return;
  var waiting = GraderWork.draftsReturned(cid, aid, [sid]);
  if (!waiting.length) return then();
  if (waiting.length > 1) return _askReturn(cid, aid, waiting, [sid], button, then);
  if (_returnDrafts(cid, aid, [sid])) MC.haptic();
  then();
}
