// @ts-check
/* grade-paper.ts — Grade From Paper on a not-in card: its criteria opened, and Set To. */

import { Grader } from '../shared/grader.ts';
import { Grading } from './grade-shared.ts';
import { _levelName } from './grade-card-criteria.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { _refreshCard, _updateGraded } from './grade-card-paint.ts';
import { _syncReturnBar } from './grade-return-bar.ts';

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
       GraderWork.setToFromPaper in shared/grader.js, the desktop's rule.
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
  var a = getAssignedAssessments(cid).find(function (x: FvAssessment) {
    return x.id === aid;
  });
  var st = getStudents(cid).find(function (s: FvStudent) {
    return s.id === sid;
  });
  if (!a || !st || !MGradePhotos.takes(cid, a) || !MGradePhotos.paperLevels(cid, a)) return;
  if (isScoreLocked(cid, sid, aid) || !_onScreen(cid, aid, sid)) return;
  var title = 'Set ' + (displayNameFirst(st) || displayName(st)) + ' To';
  MC.presentSheet(
    '<div class="m-tg-menu m-setto-menu" role="dialog" aria-label="' +
      MC.esc(title) +
      '"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
      MC.esc(title) +
      '</div><div class="m-tg-menu-sub">' +
      MC.esc(a.title) +
      '</div></div>' +
      levelOrderFor(cid)
        .map(function (lv) {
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
            MC.esc(_levelName(lv)) +
            '</span></button>'
          );
        })
        .join('') +
      '<button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
      '</div>',
    { half: true },
  );
}
export function setToFromPaper(cid: string, aid: string, sid: string, level: number) {
  MC.dismissSheet();
  // The grader moved on (another piece, another screen) while the sheet was up.
  if (!_onScreen(cid, aid, sid)) return null;
  var before = structuredClone(getScores(cid));
  var done = GraderWork.setToFromPaper(cid, aid, sid, level);
  var after = structuredClone(getScores(cid));
  _refreshCard(cid, sid, aid);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
  // Once the paper mark is kept, the card says Handed in on paper.
  done.paper.then(function () {
    if (_onScreen(cid, aid, sid)) _redrawSwiper(cid, aid);
  });
  if (done.set) {
    var st = getStudents(cid).find(function (s: FvStudent) {
      return s.id === sid;
    });
    MC.showToast((st ? displayNameFirst(st) || displayName(st) : 'Student') + ' set to ' + _levelName(level), {
      onUndo: function () {
        Grader.undo(cid, before, after);
        if (_onScreen(cid, aid, sid)) {
          _refreshCard(cid, sid, aid);
          _updateGraded(cid, aid, sid);
          _syncReturnBar();
        }
      },
    });
  }
  return done;
}
