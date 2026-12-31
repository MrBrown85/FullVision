// @ts-check
/* grade-swiper.ts — the grading screen's listeners: typing, saving on leaving a field, swiping and arrows. */

import { askForWording, readLevelMeaning } from '../data-api/competencyScores.ts';
import { toClassId, toLinkedTagId } from '../data-api/ids.ts';
import { parsePointsInput } from '../shared/constants.ts';
import { MCritOwn } from './crit-own.ts';
import {
  _closeEmptyCritComment,
  _saveCritComment,
  _saveOverallComment,
  _updatePointsPct,
  commitPointsInput,
} from './grade-card-typed.ts';
import { _fitCritComment, _fitCritComments } from './grade-card.ts';
import { _noteReturnBar } from './grade-return-bar.ts';
import { _tagRows } from './grade-rubric.ts';
import { _noteScroll, jumpToStudent } from './grade-screen.ts';
import { Grading, pieceAt } from './grade-shared.ts';

/* ── Swiper scroll tracking ─────────────────────────────────── */
export function setupSwiper(cid: string, aid: string) {
  const swiper = document.getElementById('m-swiper');
  if (!swiper) return;
  // A bank competency's wording, ready for the level sheet.
  const piece = pieceAt(cid, aid);
  const isShort = ({ id }: { id: string }) => readLevelMeaning(toClassId(cid), toLinkedTagId(id), 1)?.isAll === false;
  if (piece && _tagRows(cid, piece).some(isShort)) askForWording();
  _fitCritComments(swiper);
  _noteReturnBar(cid, aid);
  // The work's pages, the pinned strip and the page dots (S7-F2).
  MGradePhotos.wire(swiper, cid);

  // Points field: tapping selects the number so typing replaces it; Done
  // or tapping away saves. The tap's mouseup would put the caret back, so
  // that one mouseup is cancelled.
  let selectOnUp: EventTarget | null = null;
  swiper.addEventListener('focusin', function (e) {
    if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
    (e.target as HTMLInputElement).setSelectionRange(0, (e.target as HTMLInputElement).value.length);
    selectOnUp = e.target;
  });
  swiper.addEventListener('mouseup', function (e) {
    if (e.target === selectOnUp) e.preventDefault();
    selectOnUp = null;
  });
  _installArrowKeys();
  const lastCard =
    typeof swiper.querySelector === 'function' ? swiper.querySelector('.m-swiper-card:last-child .m-pts-input') : null;
  if (lastCard) lastCard.setAttribute('enterkeyhint', 'done');
  // Enter saves and moves to the next student's points, as Enter does in
  // the desktop grader; on the last student it just saves. Escape puts
  // the score back.
  swiper.addEventListener('keydown', function (e) {
    if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
    if (e.key === 'Escape') {
      (e.target as HTMLInputElement).dataset.revert = '1';
      (e.target as HTMLInputElement).blur();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const inp = e.target as HTMLInputElement;
      inp.blur();
      _nextStudentPoints(swiper as HTMLElement, inp);
    }
  });
  // The % follows the typing, as on the desktop.
  swiper.addEventListener('input', function (e) {
    const inp = e.target as HTMLInputElement;
    if (!inp.classList.contains('m-pts-input')) return;
    const max = parseFloat(inp.dataset.max as string) || 100;
    _updatePointsPct(cid, inp.dataset.sid as string, inp.dataset.aid as string, parsePointsInput(inp.value, max), max);
  });
  swiper.addEventListener('focusout', function (e) {
    if ((e.target as HTMLInputElement).classList.contains('m-overall-comment'))
      return _saveOverallComment(cid, e.target as HTMLTextAreaElement);
    if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
      _saveCritComment(cid, e.target as HTMLTextAreaElement);
      return _closeEmptyCritComment(e.target as HTMLTextAreaElement);
    }
    if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input')) {
      MCritOwn.save(cid, e.target as HTMLTextAreaElement);
      return MCritOwn.closeEmpty(e.target as HTMLTextAreaElement);
    }
    if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
    selectOnUp = null;
    commitPointsInput(cid, e.target as HTMLInputElement);
  });
  // The Overall Comment saves as the teacher types and when they leave it.
  swiper.addEventListener('input', function (e) {
    if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input'))
      return MCritOwn.input(cid, e.target as HTMLTextAreaElement);
    if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
      const box = e.target as HTMLTextAreaElement;
      _fitCritComment(box);
      const ckey = box.dataset.sid + ':' + box.dataset.aid + ':' + box.dataset.critid;
      clearTimeout(Grading._commentTimers[ckey]);
      Grading._commentTimers[ckey] = setTimeout(function () {
        _saveCritComment(cid, box);
      }, 800);
      return;
    }
    if (!(e.target as HTMLInputElement).classList.contains('m-overall-comment')) return;
    const el = e.target as HTMLTextAreaElement;
    const key = el.dataset.sid + ':' + el.dataset.aid;
    clearTimeout(Grading._commentTimers[key]);
    Grading._commentTimers[key] = setTimeout(function () {
      _saveOverallComment(cid, el);
    }, 800);
  });

  swiper.addEventListener(
    'scroll',
    function () {
      if (Grading._scrollRAF) return;
      Grading._scrollRAF = requestAnimationFrame(function () {
        Grading._scrollRAF = null;
        _noteScroll(swiper as HTMLElement);
      });
    },
    { passive: true },
  );
}
// ← and → move between students on the grading screen, unless the
// cursor is in a text field. Installed once; it acts only while the
// grading screen is the open one and no sheet is up.
let _arrowKeysOn = false;
function _installArrowKeys() {
  if (_arrowKeysOn) return;
  _arrowKeysOn = true;
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const screen = document.getElementById('m-screen-grade-swiper');
    if (!screen || screen.offsetParent === null || screen.nextElementSibling) return;
    const backdrop = document.getElementById('m-sheet-backdrop');
    if (backdrop && !backdrop.classList.contains('u-hidden')) return;
    if (
      (e.target as HTMLInputElement).closest &&
      (e.target as HTMLInputElement).closest('input, textarea, select, [contenteditable]')
    )
      return;
    const total = document.querySelectorAll('#m-grade-progress .m-prog-seg').length;
    const next = Grading._currentIdx + (e.key === 'ArrowRight' ? 1 : -1);
    if (next < 0 || next >= total) return;
    e.preventDefault();
    jumpToStudent(next);
  });
}
function _nextStudentPoints(swiper: HTMLElement, inp: HTMLInputElement) {
  const cards = Array.prototype.slice.call(swiper.querySelectorAll('.m-swiper-card'));
  const idx = cards.indexOf(inp.closest('.m-swiper-card'));
  if (idx < 0 || idx >= cards.length - 1) return;
  jumpToStudent(idx + 1);
  const next = cards[idx + 1].querySelector('.m-pts-input');
  if (next) next.focus({ preventScroll: true });
}
