// @ts-check
/* ── assign-calendar-selbar.js — the bar above the grid (B2) ───────────
   The selected piece's title, Assigned, Due, Late Work (a menu with icons
   from shared/late-work.js; only for a piece that takes work and has a due
   date) and, for Until, its day, then Open, which opens the form. Each date
   field saves when a whole day is typed or picked, by the same rules a
   drag follows (AssignCalendarEdit.change). With nothing selected there is
   no bar and no room kept for one; selected, it lies over the top of the
   grid (a slot of no height, assign-calendar-edit.css), so nothing below it
   moves, and reveal() brings the selected bar out from under it. */
/** @type {any} */ (window).AssignCalendarSelbar = (function () {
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
      .map(function (c) {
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
      '<span class="acal-sel-lab">Late Work</span><span class="assess-menu-wrap acal-sel-late-wrap">' +
      '<button type="button" class="acal-sel-late" data-action="toggleCardMenu" data-acal-f="sel:late" aria-haspopup="menu" aria-expanded="false" aria-label="Late Work: ' +
      esc(now.full) +
      '" title="' +
      esc(now.full) +
      '">' +
      now.icon +
      '<span>' +
      esc(now.words) +
      '</span>' +
      CHEVRON +
      '</button><div class="assess-menu acal-sel-menu" role="menu" aria-label="Late Work" hidden>' +
      items +
      '</div></span>' +
      dayField
    );
  }

  // html-safe: the title and id through esc; dates are ISO days; the rest fixed words
  /** @param {string} cid @param {any} piece @param {boolean} askUntil @param {any} icons */
  function html(cid, piece, askUntil, icons) {
    if (!piece) {
      _slot(null);
      return '';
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
      _slot(piece) +
      '<div class="acal-selbar" role="group" aria-label="The selected assessment"><span class="acal-sel-title">' +
      esc(piece.title || 'Untitled') +
      '</span>' +
      field('a', 'Assigned', a, d ? ' max="' + d + '"' : '') +
      field('d', 'Due', d, ' min="' + a + '"') +
      (piece.takes && piece.d != null ? _lateHtml(cid, piece, askUntil) : '') +
      '<span class="acal-sel-gap"></span><button type="button" class="tb-action-btn tb-action-secondary" data-action="editAssess" data-acal-open data-aid="' +
      esc(piece.id) +
      '" data-acal-f="sel:open">' +
      icons.edit +
      'Open</button></div></div>'
    );
  }

  /* The selected bar is never left under the selection bar. Stuck under
     the top bar, the selection bar stays put while the page scrolls up and
     brings the bar down from under it. A bar at the very top of the month
     cannot be scrolled clear (the selection bar sits there itself, which
     happens when it takes two lines): the bar is lifted instead
     (--acal-lift), over the month's buttons, never above where it sticks,
     for as long as that piece stays selected. */
  var _lift = 0;
  /** @type {string | null} */
  var _liftFor = null;
  /** @param {any} piece */
  function _slot(piece) {
    if (!piece || piece.id !== _liftFor) _lift = 0;
    _liftFor = piece ? piece.id : null;
    return _lift
      ? '<div class="acal-sel-slot is-lifted" style="--acal-lift:' + _lift + 'px">'
      : '<div class="acal-sel-slot">';
  }
  function reveal() {
    var sb = document.querySelector('.acal-selbar');
    var main = document.getElementById('main');
    var slot = sb && /** @type {HTMLElement} */ (sb.parentElement);
    var next = slot && slot.nextElementSibling;
    if (!sb || !main || !slot || !next) return;
    var cover = sb.getBoundingClientRect();
    var view = main.getBoundingClientRect();
    var over = 0;
    document.querySelectorAll('.acal-piece.is-sel').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom > view.top && r.top < view.bottom && r.top < cover.bottom && r.bottom > cover.top)
        over = Math.max(over, cover.bottom + 8 - r.top);
    });
    if (over <= 0) return;
    // Where it sticks, and where it would be unstuck (the grid's top).
    var stuck = view.top + parseFloat(getComputedStyle(slot).top) - _lift;
    var natural = next.getBoundingClientRect().top;
    var up = Math.max(0, Math.min(over, stuck + _lift - natural, main.scrollTop));
    if (up > 0) {
      var calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      main.scrollBy({ top: -up, behavior: calm ? 'auto' : 'smooth' });
    }
    var rest = Math.min(over - up, natural + up - _lift - stuck);
    if (rest <= 0) return;
    _lift += rest;
    slot.classList.add('is-lifted');
    slot.style.setProperty('--acal-lift', _lift + 'px');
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

  return { html: html, typed: typed, lateChoices: lateChoices, reveal: reveal };
})();
