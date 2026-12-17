// @ts-check
/* ── assign-calendar-selbar.js — the selected piece's fields (B2) ──────
   The selected piece's title, Assigned, Due, Late Work (a menu with icons
   from shared/late-work.js; only for a piece that takes work and has a due
   date) and, for Until, its day, then Open, which opens the form. Each date
   field saves when a whole day is typed or picked, by the same rules a
   drag follows (AssignCalendarEdit.change). They sit in the month's own
   bar, after Today, where the line naming the last change sits with
   nothing selected (Colin, Dec 2: no clipping, and no grey gap when not in
   use): nothing lies over the grid and no room is kept for them. Where
   they do not fit on the bar's row they take a line of their own under
   it, lined up with the month's name (assign-calendar-edit.css). */
export const AssignCalendarSelbar = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var CHEVRON =
    '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';

  /** @param {number | null} n */
  function _iso(n) {
    return n == null || !isFinite(n) ? '' : G.AssignCalendarLayout.isoOf(n);
  }

  /* Late Work's choices for one piece, all from shared/late-work.js: those
     offered for it (Until End of Term only where a term holds its due
     date), each with its icon and words, the one it reads as ticked; and
     the words and icon of its setting now. The bar menu's Late Work
     submenu (AssignCalendarActions) reads the same. */
  /** @param {string} cid @param {any} piece */
  function lateChoices(cid, piece) {
    var LW = G.LateWork;
    var a = (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === piece.id;
    });
    var now = a ? LW.chosen(cid, a) : piece.late;
    var list = LW.CHOICES.filter(function (/** @type {any} */ c) {
      return !a || LW.offered(cid, a, c);
    }).map(function (/** @type {any} */ c) {
      return { value: c.value, icon: LW.icon(c), label: LW.choiceLabel(cid, piece.id, c), on: c.value === now };
    });
    var cur = LW.CHOICES.filter(function (/** @type {any} */ c) {
      return c.value === now;
    })[0];
    return {
      list: list,
      words: LW.words(cid, piece.id),
      full: LW.fullWords(cid, piece.id),
      icon: cur ? LW.icon(cur) : '',
    };
  }

  // html-safe: words and values through esc; dates are ISO days
  /** @param {string} cid @param {any} piece @param {boolean} askUntil */
  function _lateHtml(cid, piece, askUntil) {
    var esc = G.esc;
    var now = lateChoices(cid, piece);
    var items = now.list
      .map(function (/** @type {{ value: string, icon: string, label: string, on: boolean }} */ c) {
        return (
          '<button type="button" role="menuitemradio" class="assess-menu-item" aria-checked="' +
          c.on +
          '" data-acal-late="' +
          esc(c.value) +
          '">' +
          c.icon +
          '<span>' +
          esc(c.label) +
          '</span></button>'
        );
      })
      .join('');
    var dayField =
      piece.late === 'until' || askUntil
        ? '<input type="date" class="acal-sel-date" data-acal-day="u" data-acal-f="sel:u" min="' +
          _iso(piece.d) +
          '" value="' +
          _iso(piece.late === 'until' ? piece.until : null) +
          '" aria-label="Last day for late work">'
        : '';
    return (
      '<span class="acal-sel-field"><span>Late Work</span><span class="assess-menu-wrap acal-sel-late-wrap">' +
      '<button type="button" class="acal-sel-late" data-action="toggleCardMenu" data-acal-f="sel:late" aria-haspopup="menu" aria-expanded="false" aria-label="Late Work: ' +
      esc(now.full) +
      '" title="' +
      esc(now.full) +
      '">' +
      now.icon +
      '<span>' +
      // Its day is in the field beside it: the button says Until alone.
      esc(piece.late === 'until' && dayField ? 'Until' : now.words) +
      '</span>' +
      CHEVRON +
      '</button><div class="assess-menu acal-sel-menu" role="menu" aria-label="Late Work" hidden>' +
      items +
      '</div></span>' +
      dayField +
      '</span>'
    );
  }

  // html-safe: the title and id through esc; dates are ISO days; the rest fixed words
  /** @param {string} cid @param {any} piece @param {boolean} askUntil @param {any} icons */
  function html(cid, piece, askUntil, icons) {
    if (!piece) return '';
    // Once the page is drawn, before it is painted.
    if (!_queued && typeof queueMicrotask === 'function') {
      _queued = true;
      queueMicrotask(uncover);
    }
    var esc = G.esc;
    /** @param {string} kind @param {string} words @param {string} value @param {string} limit */
    var field = function (kind, words, value, limit) {
      return (
        '<label class="acal-sel-field"><span>' +
        words +
        '</span><input type="date" class="acal-sel-date" data-acal-day="' +
        kind +
        '" data-acal-f="sel:' +
        kind +
        '" value="' +
        value +
        '"' +
        limit +
        (kind === 'a' ? ' required' : '') +
        '></label>'
      );
    };
    var a = _iso(piece.a);
    var d = _iso(piece.d);
    return (
      '<div class="acal-selbar" role="group" aria-label="The selected assessment"><span class="acal-sel-title" title="' +
      esc(piece.title || 'Untitled') +
      '">' +
      esc(piece.title || 'Untitled') +
      '</span>' +
      field('a', 'Assigned', a, d ? ' max="' + d + '"' : '') +
      field('d', 'Due', d, ' min="' + a + '"') +
      (piece.takes && piece.d != null ? _lateHtml(cid, piece, askUntil) : '') +
      '<button type="button" class="tb-action-btn tb-action-secondary" data-action="editAssess" data-acal-open data-aid="' +
      esc(piece.id) +
      '" data-acal-f="sel:open">' +
      icons.edit +
      'Open</button></div>'
    );
  }

  /* While a bar is selected the month's bar sticks under the Assignments
     top bar as the month scrolls, so the fields stay in sight. Stuck, it
     can lie over the part of the selected bar just clicked or focused (one
     picked near the top of the window, or the fields taking a second line):
     the page scrolls up just enough to bring that part out, after the
     draw. Any other part, and a part already in sight below it, is left. */
  var _queued = false;
  function uncover() {
    _queued = false;
    var top = document.querySelector('.acal-top.is-sel');
    var main = document.getElementById('main');
    var el = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!top || !main || !main.scrollTop || !el || !el.closest || !el.closest('.acal-piece.is-sel, .acal-track'))
      return;
    var r = el.getBoundingClientRect();
    var foot = top.getBoundingClientRect().bottom;
    if (r.top >= foot || r.bottom <= main.getBoundingClientRect().top) return;
    var up = Math.min(foot + 8 - r.top, main.scrollTop);
    if (up <= 0 || typeof main.scrollBy !== 'function') return;
    var calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    main.scrollBy({ top: -up, behavior: calm ? 'auto' : 'smooth' });
  }

  /* A typed or picked day in one of the bar's date fields, as a change:
     [kind, delta] for AssignCalendarEdit.change, or null for nothing to do
     (not a whole day). Until with no day yet is set by the caller. */
  /** @param {any} piece @param {string} kind @param {string} value */
  function typed(piece, kind, value) {
    var n = /^\d{4}-\d{2}-\d{2}$/.test(value) ? G.AssignCalendarLayout.dayOf(value) : null;
    if (n == null) return null;
    if (kind === 'a') return ['a', n - piece.a];
    if (kind === 'd') return piece.d == null ? ['setdue', n - piece.a] : ['d', n - piece.d];
    var from = piece.until != null ? piece.until : piece.close != null && isFinite(piece.close) ? piece.close : piece.d;
    return ['u', n - from];
  }

  return { html: html, typed: typed, lateChoices: lateChoices, uncover: uncover };
})();

window.AssignCalendarSelbar = AssignCalendarSelbar; // bridge until the classic files that read it import it
