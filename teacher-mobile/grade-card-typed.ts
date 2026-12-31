// @ts-check
/* grade-card-typed.ts — what is typed on a grading card, and its save: points and comments. */

import { readPoints, scoreTyped } from '../data-api/grading.ts';
import { giveRowComment, readBoxes } from '../data-api/marking.ts';
import { readMark } from '../data-api/marks.ts';
import { typeInBox, typePoints } from '../data-api/typed.ts';
import { POINTS_EXTRA_CREDIT_FACTOR, formatPoints, pointsPctHtml } from '../shared/constants.ts';
import { _critComment, MCritOwn } from './crit-own.ts';
import { _fitCritComment } from './grade-card.ts';
import { _updateGraded } from './grade-card-paint.ts';
import { MGradeLook } from './grade-look.ts';
import { _syncReturnBar } from './grade-return-bar.ts';
import { _findCriterion } from './grade-rubric.ts';
import { Grading, cellOf, firstNameOf, studentAt } from './grade-shared.ts';

const MC = window.MComponents;

/* What is typed on the card but not saved yet: a comment saves a moment
       after the last key, and points when the field is left. A phone's button
       does not take the focus from a field, so Return saves them first:
       nothing typed is left behind as a new draft on a grade just returned. */
export function _saveTyped(cid: string, sid: string) {
  const card = document.querySelector('.m-swiper-card[data-sid="' + sid + '"]');
  if (!card) return;
  (card.querySelectorAll('.m-pts-input') as NodeListOf<HTMLInputElement>).forEach(function (inp) {
    commitPointsInput(cid, inp);
  });
  _saveComments(cid, sid);
}
/* The same for the comments alone, points being half typed until their field is left. */
export function _saveComments(cid: string, sid: string) {
  const mark = document.querySelector('.m-swiper-card [data-sid="' + sid + '"]');
  const card = mark && mark.closest('.m-swiper-card');
  if (!card) return;
  (card.querySelectorAll('.m-crit-comment') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
    _saveCritComment(cid, el);
  });
  (card.querySelectorAll('.m-crit-own-input') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
    MCritOwn.save(cid, el);
  });
  (card.querySelectorAll('.m-overall-comment') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
    _saveOverallComment(cid, el);
  });
}
// Comment tapped: show the criterion's box and put the cursor in it.
export function openCritComment(btn: HTMLElement) {
  if (MCritOwn.openOwnRow(btn)) return; // a member's own row: their line alone
  const group = btn.closest('.m-crit-group');
  const box = (group && group.querySelector('.m-crit-comment')) as HTMLTextAreaElement | null;
  if (!box) return;
  box.hidden = false;
  const own = (group as Element).querySelector('.m-crit-own-wrap') as HTMLElement | null;
  if (own) own.hidden = false;
  // The last comment written on this criterion waits under an empty box.
  const suggest = (group as Element).querySelector('.m-crit-suggest') as HTMLElement | null;
  if (suggest) {
    const last = MGradeLook.suggestion(
      Grading._swiperCid as string,
      Grading._swiperAid as string,
      suggest.dataset.critid as string,
    );
    (suggest.querySelector('span') as HTMLElement).textContent = last;
    suggest.hidden = !!box.value || !last;
  }
  box.focus();
}
// The suggestion tapped: it becomes this student's comment.
export function useSuggestion(btn: HTMLElement) {
  const group = btn.closest('.m-crit-group');
  const box = (group && group.querySelector('.m-crit-comment')) as HTMLTextAreaElement | null;
  if (!box) return;
  box.hidden = false;
  box.value = ((btn.querySelector('span') as HTMLElement).textContent as string).trim();
  btn.hidden = true;
  _fitCritComment(box);
  _saveCritComment(Grading._swiperCid as string, box);
  box.focus();
}
// Left empty: back behind its button. On a group's card it stays while
// the names under it show: hiding it would move them as one is tapped,
// and the tap would land on what moved into its place.
export function _closeEmptyCritComment(el: HTMLTextAreaElement) {
  if (el.value.trim()) return;
  const group = el.closest && el.closest('.m-crit-group');
  const own = (group && group.querySelector('.m-crit-own-wrap')) as HTMLElement | null;
  if (own && !own.hidden) return;
  // A tap on the suggestion is not leaving: it ends the box's focus first.
  const suggest = (group && group.querySelector('.m-crit-suggest')) as HTMLElement | null;
  if (suggest && !suggest.hidden) return;
  el.hidden = true;
}
export function _saveCritComment(cid: string, el: HTMLTextAreaElement) {
  const key = el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
  clearTimeout(Grading._commentTimers[key]);
  delete Grading._commentTimers[key];
  const found = _findCriterion(cid, el.dataset.aid as string, el.dataset.critid as string);
  if (!found) return;
  const cell = cellOf(cid, el.dataset.sid as string, el.dataset.aid as string);
  const text = el.value.trim();
  if (text === _critComment(cell, found.row.id)) return;
  giveRowComment(cell, found.row.id, 'comment', text);
  if (text) MGradeLook.rememberComment(cid, el.dataset.aid as string, el.dataset.critid as string, text);
  _markCritCommentBtn(el, found.row.name, !!text);
  _syncReturnBar();
}
// The Comment button filled, or not, as the comment now is.
function _markCritCommentBtn(el: HTMLElement, name: string, has: boolean) {
  const group = el.closest && el.closest('.m-crit-group');
  const btn = group && group.querySelector('.m-crit-comment-btn');
  if (!btn) return;
  btn.classList.toggle('is-on', has);
  btn.setAttribute('aria-label', (has ? 'Edit the comment on ' : 'Comment on ') + name);
}
// The Line for One Student (teacher-mobile/crit-own.ts) borrows these.
MCritOwn.configure({
  syncReturnBar: _syncReturnBar,
  fit: _fitCritComment,
  timers: Grading._commentTimers,
});
export function _saveOverallComment(cid: string, el: HTMLTextAreaElement) {
  const key = el.dataset.sid + ':' + el.dataset.aid;
  clearTimeout(Grading._commentTimers[key]);
  delete Grading._commentTimers[key];
  const cell = cellOf(cid, el.dataset.sid as string, el.dataset.aid as string);
  const text = el.value.trim();
  if (text === readBoxes(cell.classId, cell.studentId, cell.assessmentId).comment) return;
  typeInBox(cell, text);
  _syncReturnBar();
}
// + and − step within the same limit as typing: 0 up to the bonus cap.
export function adjustPointsScore(cid: string, sid: string, aid: string, delta: number, maxPts: number) {
  const cell = cellOf(cid, sid, aid);
  const current = readMark(cell).points || 0;
  const next = Math.max(0, Math.min(maxPts * POINTS_EXTRA_CREDIT_FACTOR, current + delta));
  typePoints(cell, next);
  MC.haptic();
  // Update display
  const el = document.getElementById('m-pts-' + sid + '-' + aid) as HTMLInputElement | null;
  if (el) el.value = formatPoints(next);
  _updatePointsPct(cid, sid, aid, next, maxPts);
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
/* The % beside the points field, as the desktop shows it: "bonus" under
       it above the maximum, nothing with no score. */
export function _updatePointsPct(cid: string, sid: string, aid: string, value: number | null, max: number) {
  const el = document.getElementById('m-pts-pct-' + sid + '-' + aid);
  if (el) el.innerHTML = pointsPctHtml(value, max, 0);
  const fac = document.getElementById('m-pts-fac-' + sid + '-' + aid);
  if (fac) fac.textContent = scoreTyped(cellOf(cid, sid, aid), value === null ? '' : String(value)).factored;
}
const REFUSED_MS = 6000;
/* Typed points save like the desktop points box (parsePointsInput): blank
       clears, a typed 0 is a score, a typo ("abc", or 155 for 15.5) puts back
       the saved score, and leaving the field unchanged saves nothing. */
export function commitPointsInput(cid: string, inp: HTMLInputElement) {
  const sid = inp.dataset.sid as string;
  const aid = inp.dataset.aid as string;
  const cell = cellOf(cid, sid, aid);
  const max = parseFloat(inp.dataset.max as string) || 100;
  const prev = readMark(cell).points;
  const typed = readPoints(cell, inp.value, firstNameOf(studentAt(cid, sid)));
  const back = !!inp.dataset.revert; // Escape puts the saved score back
  delete inp.dataset.revert;
  // Return has often moved on to the next student by then, so it is said over the bar, naming them.
  if (!back && typed.problem) MC.showToast(typed.problem, { low: true, duration: REFUSED_MS });
  const raw = back ? prev : typed.points;
  inp.value = raw != null ? formatPoints(raw) : '';
  _updatePointsPct(cid, sid, aid, raw, max);
  if (raw === prev) return;
  if (!typePoints(cell, raw).saved) {
    // Missing or Excused, so the score stands: it is put back in the box.
    inp.value = prev != null ? formatPoints(prev) : '';
    _updatePointsPct(cid, sid, aid, prev, max);
  }
  _updateGraded(cid, aid, sid);
  _syncReturnBar();
}
