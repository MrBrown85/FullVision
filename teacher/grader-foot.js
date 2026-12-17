// @ts-check
/* grader-foot.js — The grader's rubric column as the board draws it (Colin's
   approved "The Grader With Mark Up Built In", Nov 29 2026, with its review):

   - the foot is one row: the grade, then Return & Next with a ▾ that holds
     the plain Return and Return for Revision; with nothing to return, the
     Returned mark and Return for Revision. Every button keeps its own
     data-grader action, so what each does, and what it asks, is the same;
   - the level names: EMG, DEV, PRF, EXT only while a whole name would be
     cut (a wide font), measured again as the column changes size and once
     the fonts have loaded (Colin, Nov 30 2026: small is the old full size);
   - the rubric's name, whole, on hover too;
   - the handle's fixed name, pressed while narrowed;
   - the Overall Comment one line at rest, as tall as an input; with text it
     shows the whole of it, up to 72 px, and then scrolls (Colin, Nov 30
     2026: the rubric's scroll area has the height back). */
import { RubricWords } from './rubric-words.js';
import { esc } from '../shared/html.js';

export const GraderFoot = (function () {
  'use strict';

  /** @type {Record<string, string>} */
  var SHORT = { 1: 'EMG', 2: 'DEV', 3: 'PRF', 4: 'EXT' };
  var CARET =
    '<svg class="grader-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';

  /* Each level button holds its whole name and its short one; a screen
     reader and the hover have the whole name. */
  /** @param {import('../types/strict/L2-23').QEl} b */
  function _wrap(b) {
    var short = SHORT[/** @type {string} */ (b.dataset.level)];
    var name = b.textContent.trim();
    if (!short || !name || b.children.length) return;
    b.setAttribute('aria-label', name);
    if (!b.title) b.title = name;
    // html-safe: fixed short names and the level's fixed name
    b.innerHTML =
      '<span class="lvl-full">' +
      esc(name) +
      '</span><span class="lvl-short" aria-hidden="true">' +
      short +
      '</span><span class="lvl-code" aria-hidden="true"></span>';
  }

  /* The chosen level reads its level alone, "Developing", the − or + shown pressed beside it,
     as the Assignments page's rows do (Colin, Nov 30 2026: "leave it just as the proficiency, and
     allow the user to see that a minus or plus is highlighted"). Only when the button is too
     narrow for the name does it read its code, "DEV" (scoreLevelCode), taking a little more of
     the row if even that is cut. Its name for a screen reader and its hover are the whole level. */
  /** @param {import('../types/strict/L2-23').QEl} dialog */
  function _codes(dialog) {
    dialog.querySelectorAll('.grader-panel-col .grdl-pick').forEach(function (pick) {
      var b = /** @type {import('../types/strict/L2-23').QEl} */ (pick.querySelector('button[data-level]'));
      var on = pick.querySelector('.grdl-stepper [data-mod][aria-pressed="true"], .grdl-stepper [data-mod].is-on');
      var label = b && b.querySelector('.lvl-code');
      if (!label) return;
      var level = Number(b.dataset.level);
      var mod = on ? Number(on.getAttribute('data-mod')) : 0;
      var code = scoreLevelCode(level, 0);
      var name = /** @type {HTMLElement} */ (b.querySelector('.lvl-full')).textContent;
      var whole = scoreLevelText(level, mod) || name;
      label.textContent = name;
      label.dataset.form = 'word';
      b.classList.toggle('has-code', !!code);
      b.setAttribute('aria-label', whole);
      if (mod && !b.title) b.title = whole;
      pick.style.removeProperty('flex-grow');
      if (!code || !(b.scrollWidth > b.clientWidth + 1)) return;
      label.textContent = code;
      label.dataset.form = 'code';
      ['1.4', '1.8', '2.2'].some(function (grow) {
        if (!(b.scrollWidth > b.clientWidth + 1)) return true;
        pick.style.flexGrow = grow;
        return false;
      });
    });
  }

  /* Short names while narrowed; at full width only when a whole one is cut. */
  /** @param {import('../types/strict/L2-23').QEl} dialog */
  function shortLevels(dialog) {
    var levels = dialog.querySelectorAll('.grader-panel-col button[data-level]');
    levels.forEach(_wrap);
    _codes(dialog);
    dialog.classList.remove('is-tight');
    // Measured with the whole names showing: a button whose words run past it.
    var cut = Array.prototype.some.call(levels, function (b) {
      return b.scrollWidth > b.clientWidth + 1;
    });
    dialog.classList.toggle('is-tight', cut);
    if (window.RubricWords) RubricWords.graderApply(dialog);
  }

  /* The column and the fonts: the names measured again as they change. */
  /** @param {import('../types/strict/L2-23').QEl} dialog */
  function watch(dialog) {
    /** @type {(import('../types/strict/L2-23').QEl & { _footWatched?: boolean }) | null} */
    var col = dialog.querySelector('.grader-panel-col');
    if (!col || col._footWatched) return;
    col._footWatched = true;
    var again = function () {
      if (!dialog.isConnected) return;
      shortLevels(dialog);
      fitComment(dialog, true);
    };
    if (typeof ResizeObserver === 'function') new ResizeObserver(again).observe(col);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
  }

  /* The Overall Comment's height: one line (the input's height, from CSS)
     when empty, else its text's, to the max where it scrolls. Typing and a
     column that rewraps it set it at once, so a new line never jumps the
     text; a change of focus, or a comment set from the Bank, glides (CSS:
     180 ms, nothing under reduced motion). */
  /** @param {import('../types/strict/L2-23').QEl | null | undefined} dialog @param {boolean} [instant] */
  function fitComment(dialog, instant) {
    var ta = /** @type {HTMLTextAreaElement | null} */ (
      dialog && dialog.querySelector('.grader-foot-comment textarea')
    );
    if (!ta || !ta.offsetWidth) return;
    _bindComment(ta.closest('.grader-foot-comment'), dialog);
    var cs = getComputedStyle(ta);
    var one = parseFloat(cs.minHeight) || 0;
    var max = parseFloat(cs.maxHeight) || one;
    var want = ta.value ? Math.min(max, Math.max(one, _textHeight(ta, cs))) : one;
    if (Math.abs(want - ta.offsetHeight) < 1) return;
    if (instant) ta.style.transition = 'none';
    ta.style.height = want + 'px';
    if (instant) {
      void ta.offsetHeight;
      ta.style.transition = '';
    }
  }
  var _measure = /** @type {HTMLTextAreaElement | null} */ (null);
  // Its text's height, from a copy off the page with the same width, font and padding.
  /** @param {HTMLTextAreaElement} ta @param {CSSStyleDeclaration} cs */
  function _textHeight(ta, cs) {
    var m = (_measure = _measure || document.createElement('textarea'));
    if (!m.isConnected) {
      m.setAttribute('aria-hidden', 'true');
      m.tabIndex = -1;
      m.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;height:0;min-height:0;overflow:hidden';
      document.body.appendChild(m);
    }
    ['boxSizing', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
      .concat(['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'overflowWrap', 'whiteSpace'])
      .forEach(function (k) {
        /** @type {CSSStyleDeclaration & Record<string, string>} */ (m.style)[k] =
          /** @type {CSSStyleDeclaration & Record<string, string>} */ (cs)[k];
      });
    m.style.width = ta.offsetWidth + 'px';
    m.value = ta.value;
    return m.scrollHeight + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  }
  // The Overall Comment in the foot, at its height.
  /** @param {import('../types/strict/L2-23').QEl} slot @param {HTMLElement | null | undefined} overall */
  function placeComment(slot, overall) {
    if (overall) slot.appendChild(overall);
    fitComment(slot.closest('.grader-dialog'), true);
  }
  /** @param {(Element & { _fitBound?: boolean }) | null} slot @param {import('../types/strict/L2-23').QEl | null | undefined} dialog */
  function _bindComment(slot, dialog) {
    if (!slot || slot._fitBound) return;
    slot._fitBound = true;
    slot.addEventListener('input', function (e) {
      fitComment(dialog, e.isTrusted);
    });
    ['focusin', 'focusout'].forEach(function (type) {
      slot.addEventListener(type, function () {
        fitComment(dialog, false);
      });
    });
  }

  /* The rubric's name: its whole name, and "Rubric" for the narrowed column. */
  /** @param {HTMLElement | null} el @param {string} name */
  function setRubricName(el, name) {
    if (!el) return;
    el.title = name;
    // html-safe: the name goes through esc
    el.innerHTML = name
      ? '<span class="grader-rubric-full">' + esc(name) + '</span><span class="grader-rubric-short">Rubric</span>'
      : '';
  }

  /* The handle's name is what it does; pressed while the rubric is small.
     Its width and Rubric Over the Work are GraderDivider's. */
  /** @param {import('../types/strict/L2-23').QEl} dialog @param {import('../types/strict/L0-07').L007DivWork} w */
  function syncHandle(dialog, w) {
    GraderDivider.apply(dialog, w);
    watch(dialog);
  }

  /* The foot's one row. Return & Next leads; its ▾ holds the plain Return,
     Return for Revision and Take Back, as menu items with their own actions. Drawn
     again only when the Return row was (its buttons are new then). */
  /** @param {import('../types/strict/L2-23').QEl} dialog */
  function arrange(dialog) {
    var box = dialog.querySelector('.grader-foot .grader-return');
    var next = box && box.querySelector('.grader-return-next');
    if (!box || !next || box.querySelector('.grader-return-menu')) return;
    var split = document.createElement('span');
    split.className = 'grader-split-btn';
    /** @type {Node} */ (next.parentNode).insertBefore(split, next);
    split.appendChild(next);
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'grader-split-more';
    more.setAttribute('data-grader-menu', 'return');
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', 'More Ways to Return');
    // html-safe: a fixed icon
    more.innerHTML = CARET;
    split.appendChild(more);
    var menu = document.createElement('div');
    menu.className = 'grader-menu grader-return-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Return');
    menu.hidden = true;
    box.querySelectorAll('.grader-return-btn, .grader-revise-btn, .grader-return-take-back').forEach(function (b) {
      b.classList.add('grader-menu-item');
      b.setAttribute('role', 'menuitem');
      // Its icon, as in the grader's other menus: send to return, the legend's ↺ for revision.
      // html-safe: a fixed icon from LINE_ICONS
      b.insertAdjacentHTML(
        'afterbegin',
        '<span class="grader-menu-tick grader-menu-ic" aria-hidden="true">' +
          LINE_ICONS[b.matches('.grader-revise-btn, .grader-return-take-back') ? 'undo' : 'send'] +
          '</span>',
      );
      menu.appendChild(b);
    });
    split.appendChild(menu);
  }

  return {
    shortLevels: shortLevels,
    watch: watch,
    setRubricName: setRubricName,
    syncHandle: syncHandle,
    arrange: arrange,
    fitComment: fitComment,
    placeComment: placeComment,
  };
})();

window.GraderFoot = GraderFoot; // bridge until the classic files that read it import it
