// @ts-check
/* grade-card-paint.ts — a grading card drawn again, or its rows painted, after a change. */

import { Grading, _assessmentById } from './grade-shared.ts';
import { _checklistHtml } from './grade-card-criteria.ts';
import { _critState, _currentEntry, _isSix, _ownRubric, _rubricRowState, _sixNow } from './grade-rubric.ts';
import { _drawnUnits, _swiperUnits } from './grade-units.ts';
import { _fitCritComments, _renderStudentCard } from './grade-card.ts';

const MC = window.MComponents;

function _paintSix(group: HTMLElement, current: number, rubric: FvRubric) {
  group.setAttribute(
    'data-level',
    (current ? (RubricScale.toStored(rubric, current) as RsStored).level : 0) as unknown as string,
  );
  (group.querySelectorAll('.m-six-btn') as NodeListOf<HTMLElement>).forEach(function (btn: HTMLElement) {
    var on = Number(btn.getAttribute('data-score')) === current;
    btn.classList.toggle('m-score-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  var now = group.querySelector('.m-six-now');
  if (now) now.textContent = current ? RubricScale.label(rubric, current) : '';
}
/* Redraw one student's card in place after a criterion change. */
/* The card a student's marks are on: their own, or their group's (on a
       split card a member's rows carry their id, grade-group-rows.js). */
function _cardOf(sid: string) {
  var mark = document.querySelector('#m-swiper [data-sid="' + sid + '"]');
  return document.querySelector('.m-swiper-card[data-sid="' + sid + '"]') || (mark && mark.closest('.m-swiper-card'));
}
export function _refreshCard(cid: string, sid: string, aid: string) {
  var card = _cardOf(sid);
  var assessment = _assessmentById(cid, aid);
  var on = card && card.getAttribute('data-sid');
  var st = getStudents(cid).find(function (s: FvStudent) {
    return s.id === on;
  });
  if (!card || !assessment || !st) return;
  var unit = _drawnUnits(cid, assessment).find(function (u: PhoneGradeUnit) {
    return u.st.id === on;
  });
  if (!unit) return;
  // The card is its own vertical scroller: keep its place, or every tap on
  // a lower criterion jumps back to the top.
  var top = card.scrollTop;
  card.outerHTML = _renderStudentCard(cid, st, assessment, getScores(cid), getAssignmentStatuses(cid), unit);
  var fresh = document.querySelector('.m-swiper-card[data-sid="' + on + '"]') as HTMLElement | null;
  if (!fresh) return;
  _fitCritComments(fresh);
  MGradePhotos.hydrate(fresh, cid);
  fresh.scrollTop = top;
}
/* A card's levels after a level or ± on it, without drawing the card
       again (as _syncModBtns does for one row): each criterion's buttons, ±
       and open checklist, and each competency row on rubric work, whose
       level comes from its criteria. The button tapped keeps the focus. */
export function _paintCard(cid: string, sid: string, a: FvAssessment) {
  var card = _cardOf(sid) as HTMLElement;
  if (card && card.querySelector('.m-paper-crits')) return _refreshCard(cid, sid, a.id);
  var crits = (card && (_ownRubric(cid, a) || {}).criteria) || [];
  crits.forEach(function (crit: PhoneCriterion) {
    var group = card.querySelector(
      '.m-crit-group[data-critid="' + crit.id + '"][data-sid="' + sid + '"]',
    ) as HTMLElement | null;
    if (!group) return;
    var state = _critState(cid, sid, a.id, crit);
    var own = _isSix(_ownRubric(cid, a));
    if (own) _paintSix(group, _sixNow(own, state), own);
    else _paintRow(group, state.level || 0, state);
    var list = group.querySelector('.m-checklist');
    // html-safe: _checklistHtml escapes its labels; ids are ours
    if (list) list.outerHTML = _checklistHtml(cid, sid, a.id, crit, state);
  });
  (
    (card ? card.querySelectorAll('.m-score-mods[data-tid][data-sid="' + sid + '"]') : []) as NodeListOf<HTMLElement>
  ).forEach(function (box) {
    var state = _rubricRowState(cid, sid, a, box.getAttribute('data-tid') as string);
    if (state)
      _paintRow(box.closest('.m-score-group') as HTMLElement, state.level ? roundLevel(state.level) : 0, state);
  });
}
function _paintRow(row: HTMLElement, level: number, state: PhoneLevelState) {
  // − and + show once a level is chosen, in that level's colour.
  row.setAttribute('data-level', (state.mixed ? 0 : level) as unknown as string);
  MC.paintLevelButtons(row.querySelectorAll('.m-score-btns .m-score-btn'), level, state.mod, state.mixed);
  var box = row.querySelector('.m-score-mods');
  if (!box) return;
  var tune = state.mixed ? 0 : level;
  var held = box.contains(document.activeElement) ? (document.activeElement as Element).getAttribute('data-mod') : null;
  box.setAttribute('aria-label', MC.fineTuneLabel(tune, box.getAttribute('data-name') as string));
  // html-safe: MC.fineTuneButtonsHTML is fixed markup
  box.innerHTML = MC.fineTuneButtonsHTML(tune, state.mod);
  var again = (held && box.querySelector('[data-mod="' + held + '"]')) as HTMLElement | null;
  if (again) again.focus({ preventScroll: true });
}
export function setGradeView(cid: string, aid: string, view: string) {
  Grading._rubricView[aid] = view !== 'tags';
  var assessment = getAssignedAssessments(cid).find(function (a: FvAssessment) {
    return a.id === aid;
  });
  var swiper = document.getElementById('m-swiper');
  if (!swiper || !assessment) return;
  var left = swiper.scrollLeft;
  var scores = getScores(cid);
  var statuses = getAssignmentStatuses(cid);
  swiper.innerHTML = _swiperUnits(cid, assessment)
    .map(function (u: PhoneGradeUnit) {
      return _renderStudentCard(cid, u.st, assessment, scores, statuses, u);
    })
    .join('');
  _fitCritComments(swiper);
  swiper.scrollLeft = left;
  MGradePhotos.hydrate(swiper, cid);
}
// A competency row after a save or an undo: its levels and Fine-tune.
export function _syncModBtns(cid: string, sid: string, aid: string, tid: string) {
  var card = _cardOf(sid);
  if (!card) return;
  var e = _currentEntry(cid, sid, aid, tid);
  var level = e && e.score > 0 ? roundLevel(e.score) : 0;
  var mod = level ? normalizeScoreMod(level, e.mod) : 0;
  var row = '[data-sid="' + sid + '"][data-aid="' + aid + '"][data-tid="' + tid + '"]';
  MC.paintLevelButtons(card.querySelectorAll('.m-score-btn' + row), level, mod);
  var box = card.querySelector('.m-score-mods' + row);
  if (!box) return;
  (box.closest('.m-score-group') as HTMLElement).setAttribute('data-level', String(level));
  box.setAttribute('aria-label', MC.fineTuneLabel(level, box.getAttribute('data-name') as string));
  // html-safe: MC.fineTuneButtonsHTML is fixed markup
  box.innerHTML = MC.fineTuneButtonsHTML(level, mod);
}
// `sid`: only that student's segment of the progress line, after a score of theirs changed.
export function _updateGraded(cid: string, aid: string, sid?: string) {
  var allScores = getScores(cid);
  var assessment = _assessmentById(cid, aid);
  var segs = document.querySelectorAll('#m-grade-progress .m-prog-seg' + (sid ? '[data-sid="' + sid + '"]' : ''));
  (segs as NodeListOf<HTMLElement>).forEach(function (seg: HTMLElement) {
    var stScores = allScores[seg.dataset.sid as string] || [];
    seg.classList.toggle(
      'is-graded',
      stScores.some(function (s: FvScoreEntry) {
        return s.assessmentId === aid && isScoreEntered(assessment, s);
      }),
    );
  });
}
