// @ts-check
/* ── assign-calendar-draw.js — the Assignments calendar's markup ───────
   The month's six weeks and the bars in them, from the pieces
   assign-calendar.js reads and the rows assign-calendar-layout.js lays
   out. Nothing here reads the data layer.

   A bar is one <button> per week it crosses (B2 selects and drags it). It
   spans its days on the week's grid, and the grid inside it repeats those
   days' columns, so the part from date assigned to due date (a tint of
   its module's colour, a 3 px edge in the full colour where it starts)
   and the striped late-work part after it line up with the days. An end
   that does not stop (no due date, or late work taken with no last day)
   is dashed at the last day shown. */
/** @type {any} */ (window).AssignCalendarDraw = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var GREY = '#8e8e93';
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function _L() {
    return G.AssignCalendarLayout;
  }

  /** 'Nov 3' for a day number. @param {number} n */
  function short(n) {
    return new Date(n * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  /* A colour mixed into white: share 1 is the colour, 0 is white. Only a
     #rrggbb colour is read; anything else is grey, so nothing but numbers
     reaches the style. */
  /** @param {string} hex @param {number} share */
  function tint(hex, share) {
    var m = /^#([0-9a-f]{6})$/i.exec(String(hex || '')) || /^#([0-9a-f]{6})$/i.exec(GREY);
    var h = /** @type {RegExpExecArray} */ (m)[1];
    var c = [0, 2, 4].map(function (i) {
      return Math.round(255 + (parseInt(h.slice(i, i + 2), 16) - 255) * share);
    });
    return 'rgb(' + c.join(',') + ')';
  }

  /** The columns a bar from day p to day q repeats. @param {number} p @param {number} q */
  function _cols(p, q) {
    var out = [];
    for (var n = p; n <= q; n++) {
      var wd = _L().weekday(n);
      out.push(wd === 0 || wd === 6 ? 'var(--acal-wknd)' : 'minmax(0,1fr)');
    }
    return out.join(' ');
  }

  /* What a bar says to a screen reader: its title and its days. */
  /** @param {any} piece */
  function label(piece) {
    var s = _L().startOf(piece);
    var words = (piece.draft ? 'Draft: ' : '') + (piece.title || 'Untitled') + ', ';
    if (piece.d == null) return words + 'from ' + short(s) + ', no due date';
    words += s === piece.d ? 'due ' + short(piece.d) : short(s) + ' to ' + short(piece.d);
    if (piece.close === Infinity) return words + ', late work taken, marked late';
    if (piece.close != null && piece.close > piece.d) return words + ', late work until ' + short(piece.close);
    return words;
  }

  /* Where a bar sits and its colours, as its style: the days it spans on
     the week's grid, those days' columns inside it, and the module's colour
     in full (--acal-c), as its tint (--acal-t) and as the light stripe
     (--acal-l). */
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws */
  function _style(at, ws) {
    var color = at.piece.color || GREY;
    return (
      'grid-column:' +
      (at.p - ws + 1) +
      ' / ' +
      (at.q - ws + 2) +
      ';grid-row:' +
      (at.lane + 1) +
      ';grid-template-columns:' +
      _cols(at.p, at.q) +
      ';--acal-c:' +
      tint(color, 1) +
      ';--acal-t:' +
      tint(color, 0.24) +
      ';--acal-l:' +
      tint(color, 0.09)
    );
  }

  // html-safe: the title goes through esc; ids through esc; the style is numbers and rgb() of numbers
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws @param {number} gridEnd */
  function barHtml(at, ws, gridEnd) {
    var piece = at.piece;
    var esc = G.esc;
    var bits = _L().parts(piece, ws, gridEnd);
    var last = bits[bits.length - 1];
    var inner = bits
      .map(function (/** @type {any} */ b) {
        return (
          '<span class="acal-' +
          b.kind +
          '" style="grid-column:' +
          (b.p - at.p + 1) +
          ' / ' +
          (b.q - at.p + 2) +
          '"></span>'
        );
      })
      .join('');
    return (
      '<button type="button" class="acal-bar' +
      (bits[0].start ? ' is-start' : '') +
      (last.end === 'round' ? ' is-end' : last.end === 'open' ? ' is-open' : '') +
      (piece.draft ? ' is-draft' : '') +
      '" data-action="editAssess" data-aid="' +
      esc(piece.id) +
      '" data-acal-f="bar:' +
      esc(piece.id) +
      ':' +
      ws +
      '" style="' +
      _style(at, ws) +
      '" aria-label="' +
      esc(label(piece)) +
      '" title="' +
      esc(piece.title || 'Untitled') +
      '">' +
      inner +
      '<span class="acal-title">' +
      (piece.draft ? '<span class="acal-draft">Draft</span>' : '') +
      esc(piece.title || 'Untitled') +
      '</span></button>'
    );
  }

  /* One day's cell: its number (the month's name on the 1st and on the
     first day shown), today marked, a term's end. */
  // html-safe: the term's words go through esc; the rest are numbers and fixed words
  /** @param {number} n @param {{ grid: any, today: number | null, ends: Record<number, string> }} v */
  function dayHtml(n, v) {
    var wd = _L().weekday(n);
    var date = new Date(n * 86400000).getUTCDate();
    var end = v.ends[n];
    return (
      '<div class="acal-day' +
      (wd === 0 || wd === 6 ? ' is-wknd' : '') +
      (n < v.grid.first || n > v.grid.last ? ' is-out' : '') +
      (n === v.today ? ' is-today' : '') +
      (end ? ' is-term' : '') +
      '" data-day="' +
      _L().isoOf(n) +
      '"><span class="acal-n"' +
      (n === v.today ? ' aria-label="Today, ' + short(n) + '"' : '') +
      '>' +
      (date === 1 || n === v.grid.start ? short(n) : date) +
      '</span>' +
      (end ? '<span class="acal-flag" title="' + G.esc(end) + '">' + G.esc(end) + '</span>' : '') +
      '</div>'
    );
  }

  /* One week: the days behind, the bars over them, and "+ N More" or
     "Show Less" under them when the week has more than three rows. */
  // html-safe: bars and days build their own; the counts are numbers
  /** @param {number} ws @param {any[]} pieces @param {{ grid: any, today: number | null, ends: Record<number, string>, open: boolean, icons: any }} v */
  function weekHtml(ws, pieces, v) {
    var lay = _L().weekRows(pieces, ws, { open: v.open });
    var days = '';
    for (var n = ws; n < ws + 7; n++) days += dayHtml(n, v);
    var bars = lay.placed
      .map(function (at) {
        return barHtml(at, ws, v.grid.end);
      })
      .join('');
    var more = lay.hidden
      ? v.icons.down + '+ ' + lay.hidden + ' More'
      : v.open && lay.rows > _L().ROWS
        ? v.icons.up + 'Show Less'
        : '';
    return (
      '<div class="acal-week' +
      (more ? ' has-more' : '') +
      '" style="--acal-rows:' +
      lay.rows +
      '"><div class="acal-cols acal-days">' +
      days +
      '</div><div class="acal-cols acal-lanes">' +
      bars +
      '</div>' +
      (more
        ? '<button type="button" class="acal-more" data-acal="more" data-acal-week="' +
          ws +
          '" data-acal-f="more:' +
          ws +
          '" aria-expanded="' +
          !lay.hidden +
          '">' +
          more +
          '</button>'
        : '') +
      '</div>'
    );
  }

  /* The six weeks under their day names. */
  // html-safe: weeks build their own; day names are fixed words
  /** @param {any[]} pieces @param {{ grid: any, today: number | null, ends: Record<number, string>, openWeeks: Record<number, boolean>, icons: any }} v */
  function gridHtml(pieces, v) {
    var out =
      '<div class="acal"><div class="acal-cols acal-head" aria-hidden="true">' +
      DAYS.map(function (d, i) {
        return '<div class="acal-dn' + (i === 0 || i === 6 ? ' is-wknd' : '') + '">' + d + '</div>';
      }).join('') +
      '</div>';
    for (var w = 0; w < 6; w++) {
      var ws = v.grid.start + w * 7;
      out += weekHtml(ws, pieces, Object.assign({}, v, { open: !!v.openWeeks[ws] }));
    }
    return out + '</div>';
  }

  return { tint: tint, label: label, short: short, barHtml: barHtml, gridHtml: gridHtml };
})();
