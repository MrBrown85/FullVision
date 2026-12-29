// @ts-check
/* grade-move.ts — Return and Next, Next Student and All Caught Up. */

import { Grader } from '../shared/grader.ts';
import { Grading, _assessmentById, _holdsGrades } from './grade-shared.ts';
import { MGradeLook } from './grade-look.ts';
import { _cardReturnIds, _swiperUnits } from './grade-units.ts';
import { _saveTyped } from './grade-card-typed.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { jumpToStudent } from './grade-screen.ts';
import { showStudentPiece } from './grade-work.ts';

const MC = window.MComponents;

/* ── The grading screen's bottom bar ────────────────────────────
       Under the cards, above the tab bar, for the card on screen: For
       Revision beside Return and Next (Return and Finish on the last card)
       while its grade waits; "Returned Nov 3" once it is given; the button
       greyed out with nothing in. In a class that returns as soon as it
       saves (or has no student page) there is nothing to return, so the
       button is Next Student. It is the desktop grader's row
       (_graderReturnHtml, teacher/page-assignments.js) and follows its
       rules: a change to a returned grade adds what the student still sees;
       a status alone is not a grade, so a piece with a status and nothing
       in shows no Return; a DIBELS benchmark is not returned; a group's
       card returns every member still graded with the group. It is drawn
       again only when it changes. */

// Set while the next card slides in after Return and Next.

var RETURN_SLIDE_MS = 500;
/* Return and Next: the grade on screen is returned (a group's, to every
       member still graded with it, held seven seconds for Undo,
       grade-look.js) and the next card comes up. One tap: the card names who
       it is and shows the grade. On the last card, Return and Finish, and
       All Caught Up. */
export function returnAndNext() {
  var cid = Grading._swiperCid as string;
  if (!cid || !_holdsGrades(cid)) return;
  // A second tap while the next card slides in returns nothing: a grade
  // is returned only once its card is on screen.
  if (Grading._returnSliding) return;
  var a = _assessmentById(cid, Grading._swiperAid);
  if (!a) return;
  var units = _swiperUnits(cid, a);
  var unit = units[Grading._currentIdx];
  if (!unit) return;
  _saveTyped(cid, unit.st.id);
  var ids = _cardReturnIds(unit);
  if (!GraderWork.draftsIn(cid, a.id, ids).length) return _syncReturnBar();
  MGradeLook.hold(cid, a.id, unit, function (late: boolean) {
    Grader.returnGrades(cid, a.id, ids);
    if (late) _syncReturnBar();
  });
  MC.haptic();
  _moveOn(cid, a, units);
}
/* Next Student: in a class that returns as it saves there is nothing to
       return, so the button only moves on. */
export function nextStudent() {
  var cid = Grading._swiperCid as string;
  if (Grading._returnSliding) return;
  var a = _assessmentById(cid, Grading._swiperAid);
  var units = a ? _swiperUnits(cid, a) : [];
  if (!units[Grading._currentIdx]) return;
  _saveTyped(cid, units[Grading._currentIdx].st.id);
  _moveOn(cid, a, units);
}
// On to the next card, or the student's next piece; after the last, All Caught Up.
function _moveOn(cid: string, a: FvAssessment, units: PhoneGradeUnit[]) {
  if (Grading._student) {
    var at = Grading._student.aids.indexOf(a.id);
    if (at >= 0 && at < Grading._student.aids.length - 1) return showStudentPiece(cid, Grading._student.aids[at + 1]);
    return _showCaughtUp(cid, a);
  }
  if (Grading._currentIdx >= units.length - 1) return _showCaughtUp(cid, a);
  jumpToStudent(Grading._currentIdx + 1);
  Grading._returnSliding = setTimeout(function () {
    Grading._returnSliding = null;
    _syncReturnBar();
  }, RETURN_SLIDE_MS);
}
/* All Caught Up: the last card is done. What was returned (or graded, in a
       class that returns nothing), what is not handed in, and the next piece
       with work waiting. Undo on the held return takes the grader back. */

function _showCaughtUp(cid: string, a: FvAssessment) {
  var screen = document.getElementById('m-screen-grade-swiper');
  if (!screen || Grading._caughtUp) return _syncReturnBar();
  var students = getStudents(cid);
  var scores = getScores(cid);
  var holds = _holdsGrades(cid);
  var done = students.filter(function (st: FvStudent) {
    return holds
      ? GradeState.stateOf(cid, st.id, a.id) === GradeState.RETURNED
      : (scores[st.id] || []).some(function (s: FvScoreEntry) {
          return s.assessmentId === a.id && isScoreEntered(a, s);
        });
  }).length;
  var next = getAssignedAssessments(cid)
    .slice()
    .sort(function (x: FvAssessment, y: FvAssessment) {
      return (y.date || '').localeCompare(x.date || '');
    })
    .find(function (b: FvAssessment) {
      return b.id !== a.id && MGradePhotos.toGradeCount(cid, b) > 0;
    });
  Grading._caughtUp = true;
  var tmp = document.createElement('div');
  // html-safe: MGradeLook.caughtUp escapes the titles; counts are numbers
  tmp.innerHTML = MGradeLook.caughtUp({
    done: done,
    verb: holds ? 'returned' : 'graded',
    notIn: MGradePhotos.notIn(cid, a).length,
    next: next ? { id: next.id, title: next.title } : null,
  });
  screen.appendChild(tmp.firstElementChild as Node);
  var btn = screen.querySelector('.m-grade-done button') as HTMLElement | null;
  if (btn) btn.focus({ preventScroll: true });
}
// Undo takes the grader back from All Caught Up.
export function hideCaughtUp() {
  var el = document.getElementById('m-grade-done');
  if (el) el.remove();
  Grading._caughtUp = false;
}
