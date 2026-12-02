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
  var GREY = '142,142,147';
  var MODULE = '#6366f1';
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function _L() {
    return G.AssignCalendarLayout;
  }

  /** 'Nov 3' for a day number. @param {number} n */
  function short(n) {
    return new Date(n * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  /* A colour as 'r,g,b', for the style's rgba(): the bar's tint and
     stripes are the colour laid over the card, so they are light on a
     light page and dark on a dark one. A module's colour is read as the
     browser reads it (#rgb, #rrggbb, rgb(), a name); one the browser does
     not know, or none, is the app's module colour, #6366f1, never grey.
     null (a piece in no module) is grey. Only numbers reach the style. */
  /** @param {string | null} color */
  function rgbOf(color) {
    if (color == null) return GREY;
    var c = String(color).trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) c = _normal(c);
    m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c) || /^#([0-9a-f]{6})$/i.exec(MODULE);
    var h = /** @type {RegExpExecArray} */ (m)[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [0, 2, 4]
      .map(function (i) {
        return parseInt(h.slice(i, i + 2), 16);
      })
      .join(',');
  }
  // Any CSS colour as #rrggbb through a canvas; '' where there is none.
  /** @param {string} c */
  function _normal(c) {
    var rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    if (rgb)
      return '#' + [rgb[1], rgb[2], rgb[3]].map(v => ('0' + Math.min(255, Number(v)).toString(16)).slice(-2)).join('');
    try {
      var ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#010203';
      ctx.fillStyle = c;
      return ctx.fillStyle === '#010203' ? '' : String(ctx.fillStyle);
    } catch (e) {
      return '';
    }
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
    var words = (piece.draft ? 'Draft: ' : '') + (piece.title || 'Untitled') + ', ';
    if (piece.d == null) return words + 'from ' + short(piece.a) + ', no due date';
    if (piece.d < piece.a) words += 'due ' + short(piece.d) + ', before its date assigned ' + short(piece.a);
    else words += piece.a === piece.d ? 'due ' + short(piece.d) : short(piece.a) + ' to ' + short(piece.d);
    var last = _L().endOf(piece);
    if (piece.close === Infinity) return words + ', late work taken, marked late';
    if (piece.close != null && last === piece.close && piece.close > piece.d)
      return words + ', late work until ' + short(piece.close);
    return words;
  }

  /* Where a bar sits and its colours, as its style: the days it spans on
     the week's grid, those days' columns inside it, and the module's colour
     (--acal-rgb, which assign-calendar.css lays over the card). */
  /** @param {{ piece: any, lane: number, p: number, q: number }} at @param {number} ws */
  function _style(at, ws) {
    return (
      'grid-column:' +
      (at.p - ws + 1) +
      ' / ' +
      (at.q - ws + 2) +
      ';grid-row:' +
      (at.lane + 1) +
      ';grid-template-columns:' +
      _cols(at.p, at.q) +
      ';--acal-rgb:' +
      rgbOf(at.piece.color)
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

  /* The foot: each module as a button that hides or shows its bars (a
     hollow swatch and its name struck through while hidden), then the
     key, naming No Module when a piece in no module is shown. */
  // html-safe: module names and ids through esc; colours are numbers
  /** @param {{ id: string, name: string, color: string, hidden: boolean }[]} mods @param {boolean} loose */
  function footHtml(mods, loose) {
    var esc = G.esc;
    var buttons = mods
      .map(function (m) {
        var name = esc(m.name || 'Untitled');
        return (
          '<button type="button" class="acal-mod' +
          (m.hidden ? ' is-hidden' : '') +
          '" data-acal="mod" data-acal-mod="' +
          esc(m.id) +
          '" data-acal-f="mod:' +
          esc(m.id) +
          '" aria-pressed="' +
          !m.hidden +
          '" title="' +
          (m.hidden ? 'Show ' : 'Hide ') +
          name +
          '"><span class="acal-sw" style="--acal-rgb:' +
          rgbOf(m.color) +
          '"></span>' +
          name +
          '</button>'
        );
      })
      .join('');
    /** @param {string} cls @param {string} words */
    var key = function (cls, words) {
      return '<span class="acal-key-item"><span class="acal-sw ' + cls + '"></span>' + words + '</span>';
    };
    return (
      '<div class="acal-foot">' +
      (buttons ? '<div class="acal-mods" role="group" aria-label="Modules">' + buttons + '</div>' : '') +
      '<div class="acal-key" aria-label="Key">' +
      (loose ? key('acal-sw-none', 'No Module') : '') +
      key('acal-sw-due', 'Assigned to Due') +
      key('acal-sw-late', 'Late Work') +
      '</div></div>'
    );
  }

  return { rgbOf: rgbOf, footHtml: footHtml, label: label, short: short, barHtml: barHtml, gridHtml: gridHtml };
})();
