// @ts-check
/* grade-revision.ts — Return for Revision and its Take Back. */

import { toRowId } from '../data-api/ids.ts';
import { askForRevision, takeBackRevision as takeBackRequest } from '../data-api/revisions.ts';
import { _saveTyped } from './grade-card-typed.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { Grading, cellOf, pieceAt, studentAt } from './grade-shared.ts';
import { _swiperUnits } from './grade-units.ts';

const MC = window.MComponents;

// The grading screen still shows `sid`'s card on `aid` in `cid`.
function _stillOn(cid: string, aid: string, sid: string) {
  if (Grading._swiperCid !== cid || Grading._swiperAid !== aid || !document.getElementById('m-screen-grade-swiper'))
    return false;
  const a = pieceAt(cid, aid);
  const unit = a ? _swiperUnits(cid, a)[Grading._currentIdx] : null;
  return !!unit && unit.st.id === sid;
}
export function openRevisionSheet(cid: string, aid: string, sid: string) {
  const a = pieceAt(cid, aid);
  const st = studentAt(cid, sid);
  if (!a || !st || Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
  _saveTyped(cid, sid);
  MC.presentSheet(MRevisionSheet.html(cid, a, st));
  MRevisionSheet.wire();
  const fix = document.getElementById('m-revision-fix');
  if (fix) fix.focus();
}
export function sendRevision(cid: string, aid: string, sid: string, btn: HTMLButtonElement | HTMLInputElement) {
  const sheet = (btn && btn.closest('.m-revision-sheet')) as HTMLElement & { _fvBusy?: boolean };
  if (!sheet || sheet._fvBusy) return;
  const say = function (text: string) {
    (sheet.querySelector('.m-revision-msg') as HTMLElement).textContent = text;
  };
  const fix = sheet.querySelector('.m-revision-fix') as HTMLTextAreaElement; // may be empty: the feedback can be in the work itself
  const crit = sheet.querySelector('.m-revision-crit') as HTMLSelectElement | null;
  const asks = {
    whatToFix: fix.value,
    reviseBy: (sheet.querySelector('.m-revision-by') as HTMLInputElement).value,
    rowId: crit && crit.value ? toRowId(crit.value) : null,
  };
  sheet._fvBusy = true;
  btn.disabled = true;
  btn.textContent = 'Returning…';
  askForRevision(cellOf(cid, sid, aid), asks).then(function (problem) {
    sheet._fvBusy = false;
    // The sheet went, or the screen moved on: nothing more happens here.
    if (!sheet.isConnected || !_stillOn(cid, aid, sid)) return;
    if (!problem) {
      MC.dismissSheet();
      MC.haptic();
      Grading._revisionMsg = null;
      _redrawSwiper(cid, aid);
      return;
    }
    btn.disabled = false;
    btn.textContent = 'Return for Revision';
    say(problem);
  });
}
export function takeBackRevision(cid: string, aid: string, sid: string, _requestId?: string) {
  if (Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
  Grading._revisionBusy = true;
  Grading._revisionMsg = null;
  _syncReturnBar();
  takeBackRequest(cellOf(cid, sid, aid)).then(function (problem) {
    Grading._revisionBusy = false;
    if (!_stillOn(cid, aid, sid)) return;
    Grading._revisionMsg = problem || null;
    _redrawSwiper(cid, aid);
  });
}
