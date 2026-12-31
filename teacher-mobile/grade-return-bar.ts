// @ts-check
/* grade-return-bar.ts — the grading screen's bottom bar, for the card on screen. */

import type { Assessment } from '../data-api/assessments.ts';
import { toClassId } from '../data-api/ids.ts';
import { readReturnState, type ReturnState } from '../data-api/returns.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { MGradeLook } from './grade-look.ts';
import { _revisionBarParts } from './grade-revision-bar.ts';
import { _holdsGrades, Grading, firstNameOf, pieceAt } from './grade-shared.ts';
import { phoneTakeBackHtml } from './grade-take-back.ts';
import { _drawnUnits, _lastCard } from './grade-units.ts';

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

// { state, act }: the line that says where the grade stands, and the buttons.
// html-safe: fixed labels; the name and the date go through MC.esc
export function _returnBarParts(cid: string, a: Assessment, unit: PhoneGradeUnit, last: boolean) {
  const parts = _returnBarOwn(cid, a, unit, last);
  // For Revision or Take Back, then the blue button.
  return { state: parts.state, act: (parts.lead || '') + parts.act };
}
// The blue button of a class that returns as it saves: on to the next card.
function _nextStudentBtn(last: boolean) {
  return (
    '<button type="button" class="m-grade-return-btn" data-action="m-grade-next-student">' +
    (last ? 'Finish' : 'Next Student') +
    '</button>'
  );
}
function _returnBarOwn(cid: string, a: Assessment, unit: PhoneGradeUnit, last: boolean): PhoneBarParts {
  const none = { state: '', act: '' };
  if (!unit) return none;
  // A return held for Undo already reads as returned.
  if (MGradeLook.held(cid, a.id, unit.st.id))
    return { state: '<span class="m-returned-mark">Returned</span>', act: '' };
  // What the bar says is worked out once for both layouts (S11-T1),
  // revisions with it (S11-F1, the board "Phone: Return for Revision").
  const where = readReturnState(toClassId(cid), unit.st.id, a.id);
  const base = !_holdsGrades(cid)
    ? { state: '', act: _nextStudentBtn(last) }
    : where
      ? _returnBarArea(cid, a, unit, last, where)
      : none;
  return _revisionBarParts(cid, a, unit, where, base);
}
// html-safe: fixed labels; the name and the date go through MC.esc
function _returnBarArea(cid: string, a: Assessment, unit: PhoneGradeUnit, last: boolean, where: ReturnState) {
  const label = last ? 'Return and Finish' : 'Return and Next';
  // Out for revision: no Return until the revision is in.
  if (where.stands === 'revising') return { state: '', act: '' };
  if (where.stands === 'empty' || where.stands === 'revised') {
    return {
      state: '',
      act:
        '<button type="button" class="m-grade-return-btn" data-action="m-grade-return-next" disabled>' +
        label +
        '</button>',
    };
  }
  // Marks made on work already returned leave it returned here: the phone's bar offers no Return for them.
  if (where.stands === 'returned' || where.stands === 'marks') {
    return {
      state: '<span class="m-returned-mark">' + MC.esc(('Returned ' + where.day).trim()) + '</span>',
      act: phoneTakeBackHtml(cid, a, unit),
    };
  }
  let still = '';
  if (where.isGiven) {
    const who = unit.view ? unit.label : firstNameOf(unit.st);
    const when = where.day ? ' ' + where.day : '';
    still =
      '<span class="m-grade-return-still">' +
      MC.esc(who + ' still sees the grade you returned' + when + '.') +
      '</span>';
  }
  return {
    state: still,
    act: '<button type="button" class="m-grade-return-btn" data-action="m-grade-return-next">' + label + '</button>',
  };
}
// The card on screen's parts.
function _returnBarNow(cid: string, a: Assessment) {
  const units = _drawnUnits(cid, a);
  return _returnBarParts(cid, a, units[Grading._currentIdx], _lastCard(units, Grading._currentIdx));
}
// html-safe: built by _returnBarParts
export function _returnBarHtml(cid: string, a: Assessment, units: PhoneGradeUnit[], idx: number) {
  const parts = _returnBarParts(cid, a, units[idx], _lastCard(units, idx));
  return (
    '<div class="m-grade-return' +
    (parts.state || parts.act ? '' : ' is-empty') +
    (parts.act ? '' : ' is-alone') +
    '" id="m-grade-return" tabindex="-1">' +
    '<div class="m-grade-return-state" id="m-grade-return-state" role="status">' +
    parts.state +
    '</div>' +
    '<div class="m-grade-return-act" id="m-grade-return-act">' +
    parts.act +
    '</div></div>'
  );
}
/* The bar, for the card on screen now: after a save, and when the card
       changes. When the
       button under the focus goes or changes, the focus stays on the bar.
       `scrolled` says the cards moved under a finger or a slide: while
       Return and Next's own slide runs, the bar already shows the card it is
       going to and stays on it. */
export function _syncReturnBar(scrolled?: boolean) {
  MGroupRows.paint(); // each member's grade on a group's split card
  const cid = Grading._swiperCid as string;
  const a = pieceAt(cid, Grading._swiperAid);
  if (!a) return;
  if (scrolled && Grading._returnSliding) return;
  const bar = document.getElementById('m-grade-return') as
    (HTMLElement & { _fvShown?: { state?: unknown; act?: unknown } }) | null;
  if (!bar) return;
  const parts = _returnBarNow(cid, a);
  const shown = bar._fvShown || {};
  if (shown.state === parts.state && shown.act === parts.act) return;
  bar._fvShown = parts;
  const state = document.getElementById('m-grade-return-state') as HTMLElement;
  const act = document.getElementById('m-grade-return-act') as HTMLElement;
  // Each part is drawn again only when it changes: the line is read out
  // when it does, and a button swapped out under a finger loses its tap.
  if (shown.state !== parts.state) {
    // html-safe: built by _returnBarParts
    state.innerHTML = parts.state;
  }
  if (shown.act !== parts.act) {
    const held = !!document.activeElement && act.contains(document.activeElement);
    // html-safe: built by _returnBarParts
    act.innerHTML = parts.act;
    // Never to Take Back: an Enter meant for Return and Next must not take a grade back.
    const to = act.querySelector('button:not([disabled]):not([data-m-take-back])') || bar;
    if (held) (to as HTMLElement).focus({ preventScroll: true });
  }
  bar.classList.toggle('is-empty', !parts.state && !parts.act);
  // "Returned Nov 3" stands alone, with no button under it.
  bar.classList.toggle('is-alone', !parts.act);
}
/* A grading screen just drawn (renderSwiper) shows its first card's bar:
       the bar is told so, and is not drawn a second time. */
export function _noteReturnBar(cid: string, aid: string) {
  const a = pieceAt(cid, aid);
  if (!a) return;
  const bar = document.getElementById('m-grade-return') as
    (HTMLElement & { _fvShown?: { state?: unknown; act?: unknown } }) | null;
  if (bar) bar._fvShown = _returnBarNow(cid, a);
}
