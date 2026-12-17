// @ts-check
/* A Standard rubric's cell words on the class grid (Colin, Nov 18): teachers
   see an Advanced Rubric's boxes under each level and asked for the words
   they wrote for a Standard one too. Show Level Words, in the card's menu
   where an Advanced rubric has Show Checklists, shows every Standard row's
   wording joined under the level bar, each level's under its own button,
   and this device remembers the choice. The words are drawn only
   while Words is on (a long class grid stays as light as before), so
   switching draws the page again. It takes the place of the descriptor bar
   that showed one level's words on hover. */
import { esc } from '../shared/html.js';

/** @typedef {{ levels?: Record<string, string> | null } | null | undefined} WordsCriterion */

export const RubricWords = (function () {
  'use strict';

  var KEY = 'rsg-words';
  var WIDE = 560; // px of rubric column in the grader from which its words show without asking

  // 'show', 'hide', or '' when the teacher has not chosen.
  function _state() {
    try {
      return localStorage.getItem(KEY) || '';
    } catch (e) {
      return '';
    }
  }
  function _save(/** @type {string} */ v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {
      /* storage blocked: this page only */
    }
  }

  function shown() {
    return _state() === 'show';
  }

  function toggle() {
    _save(shown() ? 'hide' : 'show');
    if (window.PageAssignments && PageAssignments.render) PageAssignments.render();
  }

  // What the teacher wrote for one level of a criterion.
  function words(/** @type {WordsCriterion} */ crit, /** @type {number} */ lv) {
    var l = crit && crit.levels;
    return (l && (l[lv] || l[String(lv)])) || '';
  }
  function hasWords(/** @type {WordsCriterion} */ crit, /** @type {number[]} */ order) {
    return order.some(function (lv) {
      return !!words(crit, lv);
    });
  }

  // html-safe: each level's words go through esc
  function panelHtml(
    /** @type {WordsCriterion} */ crit,
    /** @type {number[]} */ order,
    /** @type {number | string | null | undefined} */ chosen,
  ) {
    if (!shown()) return '';
    return _panel(crit, order, chosen);
  }
  // html-safe: as panelHtml
  function _panel(
    /** @type {WordsCriterion} */ crit,
    /** @type {number[]} */ order,
    /** @type {number | string | null | undefined} */ chosen,
  ) {
    if (!hasWords(crit, order)) return '';
    return (
      '<div class="rsg-words">' +
      order
        .map(function (lv) {
          return (
            '<div class="rsg-words-col' +
            (Number(chosen) === lv ? ' is-chosen' : '') +
            '">' +
            esc(words(crit, lv)) +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* The grader (Colin, Nov 30 2026: "i can't see the words from the descriptions like i can on
     the assignments page? ... when it's pulled wide, it should show the descriptions. there
     should be an option to view them"). Its rubric always holds the words; they show while the
     column is at least WIDE px, unless the teacher hid them, and at any width once the teacher
     chose to show them (teacher/grader.css). ⋯ › Level Words is the same choice as the
     Assignments page's Show Level Words: one setting on this device. */
  // html-safe: as panelHtml
  function graderHtml(
    /** @type {WordsCriterion} */ crit,
    /** @type {number[]} */ order,
    /** @type {number | string | null | undefined} */ chosen,
  ) {
    return _panel(crit, order, chosen);
  }

  // Shown now in this dialog: chosen, or not hidden and the column wide enough.
  function _showing(/** @type {Element} */ dialog) {
    var st = _state();
    if (st) return st === 'show';
    var col = dialog.querySelector('.grader-panel-col');
    return !!col && col.clientWidth >= WIDE;
  }

  // After each draw, and as the column changes width: the dialog's class and the menu's tick.
  function graderApply(/** @type {Element | null} */ dialog) {
    if (!dialog) return;
    var st = _state();
    dialog.classList.toggle('words-always', st === 'show');
    dialog.classList.toggle('words-hidden', st === 'hide');
    var on = String(_showing(dialog));
    dialog.querySelectorAll('[data-rw="grader"]').forEach(function (b) {
      b.setAttribute('aria-checked', on);
    });
  }

  function _graderToggle(/** @type {Element} */ b) {
    var dialog = b.closest('.grader-dialog');
    _save(dialog && _showing(dialog) ? 'hide' : 'show');
    graderApply(dialog);
  }

  if (document.addEventListener)
    document.addEventListener(
      'click',
      function (e) {
        var t = /** @type {any} */ (e.target);
        var b = t && t.closest && t.closest('[data-rw="toggle"], [data-rw="grader"]');
        if (!b) return;
        e.stopPropagation();
        if (b.getAttribute('data-rw') === 'grader') _graderToggle(b);
        else toggle();
      },
      true,
    );

  return { panelHtml: panelHtml, shown: shown, toggle: toggle, graderHtml: graderHtml, graderApply: graderApply };
})();

window.RubricWords = RubricWords; // bridge until the classic files that read it import it
