// @ts-check
/* grade-revision.ts — Return for Revision and its Take Back. */

import { Grader } from '../shared/grader.ts';
import { Grading, _assessmentById } from './grade-shared.ts';
import { _redrawSwiper } from './grade-screen.ts';
import { _saveTyped } from './grade-card-typed.ts';
import { _swiperUnits } from './grade-units.ts';
import { _syncReturnBar } from './grade-return-bar.ts';

const MC = window.MComponents;

// The grading screen still shows `sid`'s card on `aid` in `cid`.
function _stillOn(cid: string, aid: string, sid: string) {
  if (Grading._swiperCid !== cid || Grading._swiperAid !== aid || !document.getElementById('m-screen-grade-swiper'))
    return false;
  var a = _assessmentById(cid, aid);
  var unit = a ? _swiperUnits(cid, a)[Grading._currentIdx] : null;
  return !!unit && unit.st.id === sid;
}
function _revisionKey(prefix: string) {
  return window.crypto && crypto.randomUUID
    ? crypto.randomUUID()
    : prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}
export function openRevisionSheet(cid: string, aid: string, sid: string) {
  var a = _assessmentById(cid, aid);
  var st = (getStudents(cid) || []).find(function (x: FvStudent) {
    return x.id === sid;
  });
  if (!a || !st || Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
  _saveTyped(cid, sid);
  MC.presentSheet(MRevisionSheet.html(cid, a, st));
  MRevisionSheet.wire();
  var fix = document.getElementById('m-revision-fix');
  if (fix) fix.focus();
}
export function sendRevision(cid: string, aid: string, sid: string, btn: HTMLButtonElement | HTMLInputElement) {
  var sheet = (btn && btn.closest('.m-revision-sheet')) as HTMLElement & { _fvBusy?: boolean };
  if (!sheet || sheet._fvBusy) return;
  var say = function (text: string) {
    (sheet.querySelector('.m-revision-msg') as HTMLElement).textContent = text;
  };
  var fix = sheet.querySelector('.m-revision-fix') as HTMLTextAreaElement; // may be empty: the feedback can be in the work itself
  var crit = sheet.querySelector('.m-revision-crit') as HTMLSelectElement | null;
  var request = {
    what_to_fix: fix.value.slice(0, 2000),
    revise_by: (sheet.querySelector('.m-revision-by') as HTMLInputElement).value || null,
    criterion_ids: crit && crit.value ? [crit.value] : [],
  };
  sheet._fvBusy = true;
  btn.disabled = true;
  btn.textContent = 'Returning…';
  Grader.returnForRevision(cid, sid, aid, request, _revisionKey('rv')).then(function (
    res: PhoneRevisionReply | null | undefined,
  ) {
    sheet._fvBusy = false;
    // The sheet went, or the screen moved on: nothing more happens here.
    if (!sheet.isConnected || !_stillOn(cid, aid, sid)) return;
    var result = res && res.result;
    if (result === 'made' || result === 'already_open') {
      MC.dismissSheet();
      MC.haptic();
      Grading._revisionMsg = null;
      _redrawSwiper(cid, aid);
      return;
    }
    btn.disabled = false;
    btn.textContent = 'Return for Revision';
    say(
      result === 'invalid'
        ? 'Check What to Fix and the date, then try again.'
        : 'This couldn’t be returned for revision. Try again.',
    );
  });
}
export function takeBackRevision(cid: string, aid: string, sid: string, requestId: string) {
  if (Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
  var r = getRevisionRequest(cid, sid, aid);
  if (!r || r.id !== requestId) return;
  Grading._revisionBusy = true;
  Grading._revisionMsg = null;
  _syncReturnBar();
  Grader.cancelRevision(cid, sid, aid, r.id, _revisionKey('rc')).then(function (
    res: PhoneRevisionReply | null | undefined,
  ) {
    Grading._revisionBusy = false;
    var ok = res && (res.result === 'cancelled' || res.result === 'not_open');
    if (!_stillOn(cid, aid, sid)) return;
    Grading._revisionMsg = ok ? null : 'This couldn’t be taken back. Try again.';
    _redrawSwiper(cid, aid);
  });
}
