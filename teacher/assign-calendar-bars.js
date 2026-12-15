// @ts-check
/* ── assign-calendar-bars.js — one bar in one week ─────────────────────
   A bar is a piece (.acal-piece) on the week's grid: it spans its days and
   repeats those days' columns inside it, so its parts and handles line up
   with the days. In it:

   - the bar itself, a <button>: the part from date assigned to due date (the
     module's colour over the card, a 3 px edge in the full colour where it
     starts) and the striped late-work part after it. A click selects it.
   - for the selected piece, its handles (B2): Assigned at its first day,
     Due at the due date, Until at the last day of late work, and Set a Due
     Date at the open end of a bar with none. A handle's label shows only
     while it is pointed at or focused; Left and Right move it a day.

   While a piece is dragged its old place stays as a dashed outline
   (ghost), and the piece itself is drawn lifted. */
export const AssignCalendarBars = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  function _L() {
    return G.AssignCalendarLayout;
  }
  function _D() {
    return G.AssignCalendarDraw;
  }

  /** The columns a bar from day p to day q repeats. @param {number} p @param {number} q */
  function cols(p, q) {
    var out = [];
    for (var n = p; n <= q; n++) {
      var wd = _L().weekday(n);
      out.push(wd === 0 || wd === 6 ? 'var(--acal-wknd)' : 'minmax(0,1fr)');
    }
    return out.join(' ');
  }

  /* The handles a selected piece shows in this week: [kind, day, words]. */
  /** @param {any} piece @param {number} p @param {number} q @param {number} gridEnd */
  function handles(piece, p, q, gridEnd) {
    var day = _D().short;
    var out = [];
    /** @param {number | null} n */
    var here = function (n) {
      return n != null && isFinite(n) && n >= p && n <= q;
    };
    if (here(piece.a)) out.push(['a', piece.a, 'Assigned ' + day(piece.a)]);
    if (piece.d == null) {
      if (q === gridEnd) out.push(['setdue', q, 'Set a Due Date']);
      return out;
    }
    if (here(piece.d)) out.push(['d', piece.d, 'Due ' + day(piece.d)]);
    var close = piece.close;
    if (piece.takes && here(close) && close > Math.max(piece.d, piece.a))
      out.push(['u', close, (piece.late === 'term' ? 'End of Term ' : 'Until ') + day(close)]);
    return out;
  }

  // html-safe: the words are fixed words and dates; the id through esc
  /** @param {any} piece @param {any[]} h @param {number} p @param {number} ws */
  function _handleHtml(piece, h, p, ws) {
    var esc = G.esc;
    // On the week's own edge a handle sits just inside it, where it can be grabbed.
    var edge = (h[0] === 'a' && h[1] === ws) || (h[0] !== 'a' && h[1] === ws + 6) ? ' is-edge' : '';
    return (
      '<button type="button" class="acal-hdl acal-hdl-' +
      h[0] +
      edge +
      '" data-acal-hdl="' +
      h[0] +
      '" data-aid="' +
      esc(piece.id) +
      '" data-acal-f="h:' +
      esc(piece.id) +
      ':' +
      h[0] +
      '" style="grid-column:' +
      (h[1] - p + 1) +
      '" aria-label="' +
      esc(h[2] + (h[0] === 'setdue' ? '' : ', Left or Right Arrow to move it')) +
      '"><span class="acal-tag">' +
      esc(h[2]) +
      '</span></button>'
    );
  }

  /* Where a piece sits on the week's grid, the columns it repeats, its
     colour, and its colour as a line on light and dark days (inkOf). */
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws */
  function _place(at, ws) {
    var rgb = _D().rgbOf(at.piece.color);
    return (
      'grid-column:' +
      (at.p - ws + 1) +
      ' / ' +
      (at.q - ws + 2) +
      ';grid-row:' +
      (at.lane + 1) +
      ';grid-template-columns:' +
      cols(at.p, at.q) +
      ';--acal-rgb:' +
      rgb +
      ';--acal-ink-l:' +
      _D().inkOf(rgb, false) +
      ';--acal-ink-d:' +
      _D().inkOf(rgb, true)
    );
  }

  /* The bar's parts (assigned to due, late work) on its own columns. A late
     part that fades (long late work, assign-calendar-layout.js) carries its
     fade as a mask: opaque, then out to nothing. */
  // html-safe: numbers and fixed class names
  /** @param {any[]} bits @param {number} p */
  function _parts(bits, p) {
    return bits
      .map(function (/** @type {any} */ b) {
        var span = 'grid-column:' + (b.p - p + 1) + ' / ' + (b.q - p + 2);
        // The day late work ends, after a fade: is-endday.
        var cls = 'acal-late is-fade' + (b.end === 'round' ? ' is-endday' : '');
        if (b.fade) return '<span class="' + cls + '" style="' + span + ';--acal-fade:' + _mask(b) + '"></span>';
        return '<span class="acal-' + b.kind + '" style="' + span + '"></span>';
      })
      .join('');
  }
  /** @param {{ p: number, q: number, fade: number[][] }} b */
  function _mask(b) {
    return (
      'linear-gradient(to right, ' +
      b.fade
        .map(function (st) {
          // Opacities and places are whole days and halves: exact as they are.
          return 'rgba(0,0,0,' + st[1] + ') ' + _along(st[0], b.p, b.q);
        })
        .join(', ') +
      ')'
    );
  }
  /* Where a point x days from day p's left edge falls along the part from
     p to q: weekends are var(--acal-wknd) wide, weekdays share the rest. */
  /** @param {number} x @param {number} p @param {number} q */
  function _along(x, p, q) {
    var k = 0;
    var d = 0;
    var nk = 0;
    var nd = 0;
    for (var n = p; n <= q; n++) {
      var wd = _L().weekday(n);
      var f = Math.max(0, Math.min(1, x - (n - p)));
      if (wd === 0 || wd === 6) {
        nk++;
        k += f;
      } else {
        nd++;
        d += f;
      }
    }
    var terms = [];
    if (k) terms.push(k + ' * var(--acal-wknd)');
    if (d) terms.push(nk ? d + ' * (100% - ' + nk + ' * var(--acal-wknd)) / ' + nd : (d * 100) / nd + '%');
    return terms.length ? 'calc(' + terms.join(' + ') + ')' : '0%';
  }

  /* The bar itself: a button that selects the piece. */
  // html-safe: the title and id through esc; the rest numbers and fixed words
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws @param {any[]} bits @param {string} shape @param {boolean} sel */
  function _button(at, ws, bits, shape, sel) {
    var piece = at.piece;
    var esc = G.esc;
    return (
      '<button type="button" class="acal-bar' +
      shape +
      '" style="grid-template-columns:' +
      cols(at.p, at.q) +
      '" data-acal="bar" data-aid="' +
      esc(piece.id) +
      '" data-acal-f="bar:' +
      esc(piece.id) +
      ':' +
      ws +
      '" aria-pressed="' +
      sel +
      '" aria-label="' +
      esc(_D().label(piece)) +
      '" title="' +
      esc((piece.title || 'Untitled') + _D().lateWords(piece)) +
      '">' +
      _parts(bits, at.p) +
      '<span class="acal-title">' +
      (piece.draft ? '<span class="acal-draft">Draft</span>' : '') +
      '<span class="acal-name">' +
      esc(piece.title || 'Untitled') +
      '</span></span></button>'
    );
  }

  /* One piece in one week. v: { sel, lift, ghost } (the selected piece's
     id, the dragged piece's id, and whether this is its old place). */
  // html-safe: the id through esc; the bar, handles and style build their own
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws @param {number} gridEnd @param {{ sel?: string | null, lift?: string | null, ghost?: boolean }} v */
  function html(at, ws, gridEnd, v) {
    var piece = at.piece;
    var bits = _L().parts(piece, ws, gridEnd);
    var last = bits[bits.length - 1];
    var sel = piece.id === v.sel && !v.ghost;
    var shape =
      (bits[0].start ? ' is-start' : '') + (last.end === 'round' ? ' is-end' : last.end === 'open' ? ' is-open' : '');
    var cls =
      'acal-piece' +
      (sel ? ' is-sel' : '') +
      (v.ghost ? ' is-ghost' : piece.id === v.lift ? ' is-lift' : '') +
      (piece.draft ? ' is-draft' : '');
    var open = '<div class="' + cls + '" style="' + _place(at, ws) + '"';
    if (v.ghost) return open + ' aria-hidden="true"><span class="acal-bar' + shape + '"></span></div>';
    var hdl = sel
      ? handles(piece, at.p, at.q, gridEnd)
          .map(function (h) {
            return _handleHtml(piece, h, at.p, ws);
          })
          .join('')
      : '';
    return open + ' data-aid="' + G.esc(piece.id) + '">' + _button(at, ws, bits, shape, sel) + hdl + '</div>';
  }

  /* A long piece's late work past its drawn days while it is selected or
     dragged (AssignCalendarDraw): a 2 px dashed line in the module's colour
     along the foot of its row, from day tr[0] to tr[1], over whatever
     shares the row and never pushing it; it takes no clicks. With hdl, the
     Until handle on its last day. */
  // html-safe: the id through esc; the handle and style build their own
  /** @param {any} piece @param {number} lane @param {number[]} tr @param {number} ws @param {number} gridEnd @param {boolean} hdl */
  function trackHtml(piece, lane, tr, ws, gridEnd, hdl) {
    var at = { piece: piece, lane: lane, p: tr[0], q: tr[1] };
    var u = hdl
      ? handles(piece, tr[0], tr[1], gridEnd)
          .filter(function (h) {
            return h[0] === 'u';
          })
          .map(function (h) {
            return _handleHtml(piece, h, tr[0], ws);
          })
          .join('')
      : '';
    return (
      '<div class="acal-track" style="' +
      _place(at, ws) +
      '" data-aid="' +
      G.esc(piece.id) +
      '"><span class="acal-track-line"></span>' +
      u +
      '</div>'
    );
  }

  return { cols: cols, handles: handles, html: html, trackHtml: trackHtml };
})();

window.AssignCalendarBars = AssignCalendarBars; // bridge until the classic files that read it import it
