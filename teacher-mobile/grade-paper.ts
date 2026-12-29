// @ts-check
/* grade-paper.ts — Grade From Paper on a not-in card: its criteria opened, and Set To. */

import { onChange } from '../data-api/changes.ts';
import { readPaperLevels, setFromPaper } from '../data-api/handIn.ts';
import type { Cell, LevelNumber } from '../data-api/marks.ts';
import { lastChange, undoChange } from '../data-api/undo.ts';
import { readCellWaiting } from '../data-api/waiting.ts';
import { _refreshCard, _updateGraded } from './grade-card-paint.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { _assessmentById, Grading, cellOf, firstNameOf, pieceAt, studentAt } from './grade-shared.ts';

const MC = window.MComponents;

// A "Not scored ›" row tapped: the card's criteria open, that one in view.
export function openPaperCriterion(cid: string, sid: string, aid: string, idx: number) {
  Grading._paperOpen[sid + ':' + aid] = true;
  _refreshCard(cid, sid, aid);
  var card = document.querySelector('.m-swiper-card[data-sid="' + sid + '"]');
  var group = card && card.querySelectorAll('.m-crit-group')[idx];
  if (group && group.scrollIntoView) group.scrollIntoView({ block: 'nearest' });
}
/* ── Grade From Paper: Set Logan To (S7-F3 follow-up) ──────────
       The not-in card's Set Logan To opens a sheet of the four levels, in
       the class's order. A level sets every criterion (or competency) the
       student has no level for and records the work as handed in on paper:
       the desktop's rule.
       The toast's Undo puts the levels back, as on the desktop. */
function _onScreen(cid: string, aid: string, sid: string) {
  return (
    Grading._swiperCid === cid &&
    Grading._swiperAid === aid &&
    !!document.getElementById('m-screen-grade-swiper') &&
    !!document.querySelector('#m-swiper .m-swiper-card[data-sid="' + sid + '"]')
  );
}
// html-safe: the name and title go through MC.esc; ids are ours; levels are numbers
export function openSetTo(cid: string, aid: string, sid: string) {
  var a = pieceAt(cid, aid);
  var st = studentAt(cid, sid);
  var row = _assessmentById(cid, aid);
  if (!a || !st || !row || !MGradePhotos.takes(cid, row) || !MGradePhotos.paperLevels(cid, row)) return;
  // None on work that is Missing or Excused.
  var cell = cellOf(cid, sid, aid);
  var levels = readPaperLevels(cell.classId, cell.studentId, cell.assessmentId);
  if (!levels.length || !_onScreen(cid, aid, sid)) return;
  var title = 'Set ' + firstNameOf(st) + ' To';
  MC.presentSheet(
    '<div class="m-tg-menu m-setto-menu" role="dialog" aria-label="' +
      MC.esc(title) +
      '"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
      MC.esc(title) +
      '</div><div class="m-tg-menu-sub">' +
      MC.esc(a.title) +
      '</div></div>' +
      levels
        .map(function ({ level: lv, name }) {
          return (
            '<button type="button" class="m-tg-menu-item m-setto-item" data-action="m-work-setto" data-level="' +
            lv +
            '" data-sid="' +
            sid +
            '" data-aid="' +
            aid +
            '"><span class="m-setto-dot" data-score="' +
            lv +
            '" aria-hidden="true">' +
            lv +
            '</span><span class="m-tg-menu-title">' +
            MC.esc(name) +
            '</span></button>'
          );
        })
        .join('') +
      '<button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
      '</div>',
    { half: true },
  );
}
/* Calls `then` once the work is down as handed in: at once, or when the paper mark is kept. */
function _onceIn(cell: Cell, then: () => void) {
  var isIn = () => !!readCellWaiting(cell.classId, cell.studentId, cell.assessmentId).cameIn;
  if (isIn()) return then();
  var stop = onChange(function () {
    if (!isIn()) return;
    stop();
    then();
  });
}
export function setToFromPaper(cid: string, aid: string, sid: string, level: number) {
  MC.dismissSheet();
  // The grader moved on (another piece, another screen) while the sheet was up.
  if (!_onScreen(cid, aid, sid)) return null;
  var cell = cellOf(cid, sid, aid);
  var before = lastChange(cell.classId);
  var name = readPaperLevels(cell.classId, cell.studentId, cell.assessmentId).find(one => one.level === level)?.name;
  var draw = function () {
    if (!_onScreen(cid, aid, sid)) return;
    _refreshCard(cid, sid, aid);
    _updateGraded(cid, aid, sid);
    _syncReturnBar();
  };
  var done = setFromPaper(cell, level as LevelNumber);
  var change = lastChange(cell.classId);
  draw();
  // Once the paper mark is kept, the card says Handed in on paper.
  _onceIn(cell, function () {
    if (_onScreen(cid, aid, sid)) _redrawSwiper(cid, aid);
  });
  if (change && change !== before) {
    MC.showToast((firstNameOf(studentAt(cid, sid)) || 'Student') + ' set to ' + name, {
      onUndo: function () {
        undoChange(change!);
        draw();
      },
    });
  }
  return done;
}
