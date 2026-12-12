// @ts-check
/* A quiz graded in its own card, By Question: the pointer (Quiz Answers Board, slice G4). The students in the class list
   who gave the answer pointed at are lit, and the name card over an answer's count sits under it, or over it near the
   bottom of the screen. Reads only the data-sids and the markup teacher/quiz-card-question-draw.js draws. */
(function () {
  'use strict';

  /** @type {string} */
  let lit = '';

  /** The students in the class list that gave an answer, lit while the pointer or focus is on it. @param {Event} e */
  function _light(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const on = e.type === 'mouseover' || e.type === 'focusin';
    const el = on && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.quiz-grade [data-sids]')) : null;
    const ids = el ? el.dataset.sids || '' : '';
    if (ids === lit) return;
    lit = ids;
    const set = ids.split(' ');
    document
      .querySelectorAll('#gb-roster-list .student-row')
      .forEach(row =>
        row.classList.toggle('is-lit', set.indexOf(/** @type {HTMLElement} */ (row).dataset.sid || '') >= 0),
      );
  }

  /** The name card sits under the count it belongs to, or over it near the bottom of the screen. @param {Event} e */
  function _card(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const wrap = t.closest ? t.closest('.qq-gn-wrap') : null;
    const card = /** @type {HTMLElement | null} */ (wrap && wrap.querySelector('.qq-peek'));
    if (!wrap || !card) return;
    const r = wrap.getBoundingClientRect();
    const h = card.offsetHeight || 160;
    card.style.left = Math.max(8, r.right - 320) + 'px';
    card.style.top = (r.bottom + h < window.innerHeight - 8 ? r.bottom : Math.max(8, r.top - h)) + 'px';
  }

  ['mouseover', 'mouseout', 'focusin', 'focusout'].forEach(type => document.addEventListener(type, _light));
  ['mouseover', 'focusin'].forEach(type => document.addEventListener(type, _card));
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
