// @ts-check
/* grade-card-paint.ts — a grading card drawn again, or its rows painted, after a change. */

import type { MarkingLevel } from '../data-api/marking.ts';
import { _fitCritComments, _renderStudentCard } from './grade-card.ts';
import { _checklistHtml } from './grade-card-criteria.ts';
import { _critState, _findCriterion, _isGraded, _keyNow, _levelAt, _ownLabel, _tagState } from './grade-rubric.ts';
import { Grading, cellOf, pieceAt } from './grade-shared.ts';
import { _drawnUnits, _swiperUnits } from './grade-units.ts';

const MC = window.MComponents;

function _paintSix(group: HTMLElement, current: MarkingLevel | undefined) {
  group.setAttribute('data-level', String(current ? current.level : 0));
  (group.querySelectorAll('.m-six-btn') as NodeListOf<HTMLElement>).forEach(function (btn: HTMLElement) {
    const on = !!current && Number(btn.getAttribute('data-score')) === current.key;
    btn.classList.toggle('m-score-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const now = group.querySelector('.m-six-now');
  if (now) now.textContent = _ownLabel(current);
}
/* Redraw one student's card in place after a criterion change. */
/* The card a student's marks are on: their own, or their group's (on a
       split card a member's rows carry their id, grade-group-rows.js). */
function _cardOf(sid: string) {
  const mark = document.querySelector('#m-swiper [data-sid="' + sid + '"]');
  return document.querySelector('.m-swiper-card[data-sid="' + sid + '"]') || (mark && mark.closest('.m-swiper-card'));
}
export function _refreshCard(cid: string, sid: string, aid: string) {
  const card = _cardOf(sid);
  const piece = pieceAt(cid, aid);
  const on = card && card.getAttribute('data-sid');
  if (!card || !piece) return;
  const unit = _drawnUnits(cid, piece).find(function (u: PhoneGradeUnit) {
    return u.st.id === on;
  });
  if (!unit) return;
  // The card is its own vertical scroller: keep its place, or every tap on
  // a lower criterion jumps back to the top.
  const top = card.scrollTop;
  // html-safe: _renderStudentCard is checked
  card.outerHTML = _renderStudentCard(cid, piece, unit);
  const fresh = document.querySelector('.m-swiper-card[data-sid="' + on + '"]') as HTMLElement | null;
  if (!fresh) return;
  _fitCritComments(fresh);
  MGradePhotos.hydrate(fresh, cid);
  fresh.scrollTop = top;
}
/* A card's levels after a level or ± on it, without drawing the card
       again: each criterion's buttons, ± and open checklist, and each
       competency's, whose level on rubric work comes from its criteria. The
       button tapped keeps the focus. */
export function _paintCard(cid: string, sid: string, aid: string) {
  const card = _cardOf(sid) as HTMLElement | null;
  if (!card) return;
  if (card.querySelector('.m-paper-crits')) return _refreshCard(cid, sid, aid);
  const cell = cellOf(cid, sid, aid);
  const mine = '[data-sid="' + sid + '"]';
  (card.querySelectorAll('.m-crit-group' + mine) as NodeListOf<HTMLElement>).forEach(function (group) {
    const found = _findCriterion(cid, aid, group.getAttribute('data-critid') as string);
    if (!found) return;
    if (found.marking.hasOwnLevels) _paintSix(group, _levelAt(found.marking, _keyNow(cell, found.row.id)));
    else _paintRow(group, _critState(cell, found.row.id));
    const list = group.querySelector('.m-checklist');
    // html-safe: _checklistHtml escapes its labels; ids are ours
    if (list) list.outerHTML = _checklistHtml(cell, found);
  });
  (card.querySelectorAll('.m-score-mods[data-tid]' + mine) as NodeListOf<HTMLElement>).forEach(function (box) {
    _paintRow(box.closest('.m-score-group') as HTMLElement, _tagState(cell, box.getAttribute('data-tid') as string));
  });
}
function _paintRow(row: HTMLElement, state: PhoneLevelState) {
  // − and + show once a level is chosen, in that level's colour.
  const tune = state.mixed ? 0 : state.level;
  row.setAttribute('data-level', String(tune));
  MC.paintLevelButtons(row.querySelectorAll('.m-score-btns .m-score-btn'), state.level, state.mod, state.mixed);
  const box = row.querySelector('.m-score-mods');
  if (!box) return;
  const held = box.contains(document.activeElement)
    ? (document.activeElement as Element).getAttribute('data-mod')
    : null;
  box.setAttribute('aria-label', MC.fineTuneLabel(tune, box.getAttribute('data-name') as string));
  // html-safe: MC.fineTuneButtonsHTML is fixed markup
  box.innerHTML = MC.fineTuneButtonsHTML(tune, state.mod);
  const again = (held && box.querySelector('[data-mod="' + held + '"]')) as HTMLElement | null;
  if (again) again.focus({ preventScroll: true });
}
export function setGradeView(cid: string, aid: string, view: string) {
  Grading._rubricView[aid] = view !== 'tags';
  const piece = pieceAt(cid, aid);
  const swiper = document.getElementById('m-swiper');
  if (!swiper || !piece) return;
  const left = swiper.scrollLeft;
  // html-safe: _renderStudentCard is checked
  swiper.innerHTML = _swiperUnits(cid, piece)
    .map(unit => _renderStudentCard(cid, piece, unit))
    .join('');
  _fitCritComments(swiper);
  swiper.scrollLeft = left;
  MGradePhotos.hydrate(swiper, cid);
}
// `sid`: only that student's segment of the progress line, after a score of theirs changed.
export function _updateGraded(cid: string, aid: string, sid?: string) {
  const segs = document.querySelectorAll('#m-grade-progress .m-prog-seg' + (sid ? '[data-sid="' + sid + '"]' : ''));
  (segs as NodeListOf<HTMLElement>).forEach(function (seg: HTMLElement) {
    seg.classList.toggle('is-graded', _isGraded(cellOf(cid, seg.dataset.sid as string, aid)));
  });
}
