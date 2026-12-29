// @ts-check
/* grade-move.ts — Return and Next, Next Student and All Caught Up. */

import { type Assessment, readAssessments } from '../data-api/assessments.ts';
import { toClassId } from '../data-api/ids.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { readReturnState, returnGrades as giveBack } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { draftsAmong } from '../data-api/waiting.ts';
import { _saveTyped } from './grade-card-typed.ts';
import { MGradeLook } from './grade-look.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _isGraded } from './grade-rubric.ts';
import { jumpToStudent } from './grade-screen.ts';
import { _assessmentById, _holdsGrades, Grading, cellOf, pieceAt } from './grade-shared.ts';
import { _cardReturnIds, _swiperUnits } from './grade-units.ts';
import { showStudentPiece } from './grade-work.ts';

const MC = window.MComponents;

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
  var a = pieceAt(cid, Grading._swiperAid);
  if (!a) return;
  var units = _swiperUnits(cid, a);
  var unit = units[Grading._currentIdx];
  if (!unit) return;
  _saveTyped(cid, unit.st.id);
  var ids = _cardReturnIds(unit);
  var classId = toClassId(cid);
  var aid = a.id;
  if (!draftsAmong(classId, aid, ids).length) return _syncReturnBar();
  MGradeLook.hold(cid, aid, unit, function (late: boolean) {
    giveBack(classId, aid, ids);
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
  var a = pieceAt(cid, Grading._swiperAid);
  var units = a ? _swiperUnits(cid, a) : [];
  if (!a || !units[Grading._currentIdx]) return;
  _saveTyped(cid, units[Grading._currentIdx].st.id);
  _moveOn(cid, a, units);
}
// On to the next card, or the student's next piece; after the last, All Caught Up.
function _moveOn(cid: string, a: Assessment, units: PhoneGradeUnit[]) {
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

// Whether the student has the grade back. One sent back for another try keeps the grade it had.
function _isBack(cell: Cell) {
  var stands = readReturnState(cell.classId, cell.studentId, cell.assessmentId)?.stands;
  if (stands === 'revising' || stands === 'revised') return _isGraded(cell) || !!readMark(cell).comment;
  return stands === 'returned' || stands === 'marks';
}
function _showCaughtUp(cid: string, a: Assessment) {
  var screen = document.getElementById('m-screen-grade-swiper');
  if (!screen || Grading._caughtUp) return _syncReturnBar();
  var holds = _holdsGrades(cid);
  var isDone = holds ? _isBack : _isGraded;
  var done = readStudents(toClassId(cid), 'lastName').filter(({ id }) => isDone(cellOf(cid, id, a.id))).length;
  // How much work waits is read from the rows as today's layer has them (grade-photos.ts).
  var row = (b: Assessment) => _assessmentById(cid, b.id) as FvAssessment;
  var next = [...readAssessments(toClassId(cid))]
    .sort((x, y) => y.assigned.localeCompare(x.assigned))
    .find(b => b.id !== a.id && MGradePhotos.toGradeCount(cid, row(b)) > 0);
  Grading._caughtUp = true;
  var tmp = document.createElement('div');
  // html-safe: MGradeLook.caughtUp escapes the titles; counts are numbers
  tmp.innerHTML = MGradeLook.caughtUp({
    done: done,
    verb: holds ? 'returned' : 'graded',
    notIn: MGradePhotos.notIn(cid, row(a)).length,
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
