// @ts-check
/* ── assign-calendar-selbar.js — the bar above the grid (B2) ───────────
   The selected piece's title, Assigned, Due, Late Work (a menu with icons
   from shared/late-work.js; only for a piece that takes work and has a due
   date) and, for Until, its day, then Open, which opens the form. Each date
   field saves when a whole day is typed or picked, by the same rules a
   drag follows (AssignCalendarEdit.change). With nothing selected the bar
   keeps its height, so the grid does not jump. */
/** @type {any} */ (window).AssignCalendarSelbar = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var CHEVRON =
    '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';

  /** @param {number | null} n */
  function _iso(n) {
    return n == null || !isFinite(n) ? '' : G.AssignCalendarLayout.isoOf(n);
  }

  /* The Late Work words and icon for a stored value. Until End of Term
     ('term') is not in shared/late-work.js's list yet: it is named here and
     saved back untouched. */
  /** @param {string} cid @param {any} piece */
  function _now(cid, piece) {
    var LW = G.LateWork;
    if (piece.late === 'term') return { words: 'Until End of Term', icon: LW.icon('flag') };
    var c = LW.CHOICES.filter(function (/** @type {any} */ x) {
      return x.value === piece.late;
    })[0];
    return { words: LW.words(cid, piece.id), icon: c ? LW.icon(c) : '' };
  }

  // html-safe: words and values through esc; dates are ISO days
  /** @param {string} cid @param {any} piece @param {boolean} askUntil */
  function _lateHtml(cid, piece, askUntil) {
    var LW = G.LateWork;
    var esc = G.esc;
    var now = _now(cid, piece);
    var items = LW.CHOICES.map(function (/** @type {any} */ c) {
      return (
        '<button type="button" role="menuitemradio" class="assess-menu-item" aria-checked="' +
        (c.value === piece.late) +
        '" data-acal-late="' +
        esc(c.value) +
        '">' +
        LW.icon(c) +
        '<span>' +
        esc(LW.choiceLabel(cid, piece.id, c)) +
        '</span></button>'
      );
    }).join('');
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
      esc(now.words) +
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
    if (!piece) return '<div class="acal-selbar is-empty" aria-hidden="true"></div>';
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
      'Open</button></div>'
    );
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

  return { html: html, typed: typed };
})();
