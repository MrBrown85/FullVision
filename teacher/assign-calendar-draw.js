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
export const AssignCalendarDraw = (function () {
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

  /* The late work's line under the module's colour (the edge of its
     stripe): the colour darkened (light mode) or lightened (dark mode)
     until it has 3:1 against every day it can sit on (a weekday, a weekend,
     a No School day; WCAG 1.4.11), so the stripe's extent never rests on a
     faint tint alone. 'r,g,b' in, 'r,g,b' out. */
  var DAYS_LIGHT = ['#ffffff', '#eeeff2', '#efeff0'];
  var DAYS_DARK = ['#2c2c2e', '#1c1c1e', '#3e3e42'];
  /** @type {Record<string, string>} */
  var _inks = {};
  /** Worked out once per colour and mode. @param {string} rgb @param {boolean} dark */
  function inkOf(rgb, dark) {
    var key = rgb + (dark ? ':d' : ':l');
    return _inks[key] || (_inks[key] = _ink(rgb, dark));
  }
  /** @param {string} rgb @param {boolean} dark */
  function _ink(rgb, dark) {
    var c = rgb.split(',').map(Number);
    var days = (dark ? DAYS_DARK : DAYS_LIGHT).map(function (h) {
      return _lum([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    });
    var to = dark ? 255 : 0;
    for (var t = 0; t <= 1.0001; t += 0.05) {
      var m = c.map(ch => Math.round(ch + (to - ch) * t));
      var l = _lum(m);
      var ok = days.every(function (b) {
        return (Math.max(l, b) + 0.05) / (Math.min(l, b) + 0.05) >= 3.1;
      });
      if (ok) return m.join(',');
    }
    return dark ? '255,255,255' : '0,0,0';
  }
  /** WCAG relative luminance. @param {number[]} c */
  function _lum(c) {
    var v = c.map(function (x) {
      var s = x / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }

  /* Its late work in words, for its name and its hover title: the real
     last day, however much of it is drawn. */
  /** @param {any} piece */
  function lateWords(piece) {
    if (piece.d == null || piece.close == null || !(piece.close > _L().dueEndOf(piece))) return '';
    if (piece.close === Infinity) return ', late work, no last day';
    if (piece.late === 'term') return ', late work until the end of term, ' + short(piece.close);
    return ', late work until ' + short(piece.close);
  }

  /* What a bar says to a screen reader: its title and its days. */
  /** @param {any} piece */
  function label(piece) {
    var words = (piece.draft ? 'Draft: ' : '') + (piece.title || 'Untitled') + ', ';
    if (piece.d == null) return words + 'from ' + short(piece.a) + ', no due date';
    if (piece.d < piece.a) words += 'due ' + short(piece.d) + ', before its date assigned ' + short(piece.a);
    else words += piece.a === piece.d ? 'due ' + short(piece.d) : short(piece.a) + ' to ' + short(piece.d);
    return words + lateWords(piece);
  }

  /* One day's cell: its number (the month's name on the 1st and on the
     first day shown), today marked, a term's end. */
  // html-safe: the term's words go through esc; the rest are numbers and fixed words
  /** @param {number} n @param {{ grid: any, today: number | null, ends: Record<number, string>, target?: number[] | null, off?: Record<string, any> }} v */
  function dayHtml(n, v) {
    var wd = _L().weekday(n);
    var date = new Date(n * 86400000).getUTCDate();
    var end = v.ends[n];
    var off = !!(v.off && v.off[String(n)]);
    var school = wd !== 0 && wd !== 6;
    return (
      '<div class="acal-day' +
      (wd === 0 || wd === 6 ? ' is-wknd' : '') +
      (n < v.grid.first || n > v.grid.last ? ' is-out' : '') +
      (n === v.today ? ' is-today' : '') +
      (end ? ' is-term' : '') +
      (off ? ' is-off' : '') +
      (v.target && n >= v.target[0] && n <= v.target[1] ? ' is-target' : '') +
      '" data-day="' +
      _L().isoOf(n) +
      '">' +
      _numberHtml(n, v, date, school, off) +
      (off ? '<span class="acal-flag acal-off">No School</span>' : '') +
      (end ? '<span class="acal-flag" title="' + G.esc(end) + '">' + G.esc(end) + '</span>' : '') +
      '</div>'
    );
  }

  /* A day's number: on a school day a button that opens the day's menu
     (No School This Day, New Assessment on This Day; B3). */
  // html-safe: numbers and fixed words
  /** @param {number} n @param {any} v @param {number} date @param {boolean} school @param {boolean} off */
  function _numberHtml(n, v, date, school, off) {
    var words = date === 1 || n === v.grid.start ? short(n) : String(date);
    var long = (n === v.today ? 'Today, ' : '') + G.AssignCalendarEdit.day(n) + (off ? ', No School' : '');
    if (!school)
      return '<span class="acal-n"' + (n === v.today ? ' aria-label="' + long + '"' : '') + '>' + words + '</span>';
    return (
      '<button type="button" class="acal-n" data-acal="day" data-day="' +
      _L().isoOf(n) +
      '" data-acal-f="day:' +
      n +
      '" aria-haspopup="menu" aria-label="' +
      long +
      '">' +
      words +
      '</button>'
    );
  }

  /* One week: the days behind, the bars over them, and "+ N More" or
     "Show Less" under them when the week has more than three rows. */
  /* v also carries the selection and a drag (B2): sel, the selected piece's
     id; drag, { id, from, memo } while one is dragged (from: the piece as it
     was, drawn as a dashed outline in its row; memo: each piece's row, so
     nothing else moves until the drag ends); target, the days it will
     cover. */
  /** @param {number} ws @param {any[]} pieces @param {any} v */
  // html-safe: bars and days build their own; the counts are numbers
  function weekHtml(ws, pieces, v) {
    var drag = v.drag || null;
    var lay = _L().weekRows(pieces, ws, {
      open: v.open,
      lift: drag && drag.id,
      memo: drag ? drag.memo : {},
    });
    var days = '';
    for (var n = ws; n < ws + 7; n++) days += dayHtml(n, v);
    var ghost = drag && drag.from ? _ghost(drag, ws, v.grid.end) : '';
    var bars =
      ghost +
      lay.placed
        .map(function (/** @type {{ piece: Record<string, unknown>, lane: number, p: number, q: number }} */ at) {
          return G.AssignCalendarBars.html(at, ws, v.grid.end, { sel: v.sel, lift: drag && drag.id });
        })
        .join('') +
      _track(ws, pieces, v, lay);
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

  /* The selected (or dragged) piece's late work past its drawn days, as a
     thin track in its own row (layout track()): its row in this week, else
     its row in the week of its first late day, kept within the rows shown.
     Its Until handle is on the track's end unless the bar holds that day. */
  // html-safe: built by AssignCalendarBars.trackHtml
  /** @param {number} ws @param {any[]} pieces @param {any} v @param {{ placed: any[], rows: number }} lay */
  function _track(ws, pieces, v, lay) {
    var L = _L();
    var p = v.sel
      ? pieces.filter(function (x) {
          return x.id === v.sel;
        })[0]
      : null;
    var tr = p ? L.track(p, ws, v.grid.end) : null;
    if (!tr) return '';
    var here = lay.placed.filter(function (at) {
      return at.piece.id === p.id;
    })[0];
    var lane = here ? here.lane : _laneAt(pieces, p, v);
    var inBar = !!here && here.p <= p.close && p.close <= here.q;
    return G.AssignCalendarBars.trackHtml(p, Math.min(lane, lay.rows - 1), tr, ws, v.grid.end, !inBar);
  }
  /* A piece's row in the week of its first late day (the rows kept while
     dragging, if any; never changed here). */
  /** @param {any[]} pieces @param {any} p @param {any} v */
  function _laneAt(pieces, p, v) {
    var first = _L().dueEndOf(p) + 1;
    var ws = first - _L().weekday(first);
    var memo = Object.assign({}, v.drag ? v.drag.memo : {});
    var at = _L()
      .weekRows(pieces, ws, { lift: v.drag && v.drag.id, memo: memo })
      .placed.filter(
        function (/** @type {{ piece: Record<string, unknown>, lane: number, p: number, q: number }} */ x) {
          return x.piece.id === p.id;
        },
      )[0];
    return at ? at.lane : 0;
  }

  /* Where the dragged piece was, in this week: its old days in its row. */
  // html-safe: built by AssignCalendarBars.html
  /** @param {{ from: any, memo: Record<string, number> }} drag @param {number} ws @param {number} gridEnd */
  function _ghost(drag, ws, gridEnd) {
    var f = drag.from;
    var lane = drag.memo[f.id + ':' + ws];
    var p = Math.max(_L().startOf(f), ws);
    var q = Math.min(_L().endOf(f), ws + 6);
    if (lane == null || p > q) return '';
    return G.AssignCalendarBars.html({ piece: f, lane: lane, p: p, q: q }, ws, gridEnd, { ghost: true });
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
    return out + weeksHtml(pieces, v).join('') + '</div>';
  }

  /* Each week's markup, in order: a drag draws again only the weeks that
     change. */
  // html-safe: weeks build their own
  /** @param {any[]} pieces @param {any} v */
  function weeksHtml(pieces, v) {
    var out = [];
    for (var w = 0; w < 6; w++) {
      var ws = v.grid.start + w * 7;
      out.push(weekHtml(ws, pieces, Object.assign({}, v, { open: !!v.openWeeks[ws] })));
    }
    return out;
  }

  /* The foot: each module as a button that hides or shows its bars (a
     hollow swatch and its name struck through while hidden), then the
     key, naming No Module when a piece in no module is shown. */
  // html-safe: module names and ids through esc; colours are numbers
  /** @param {{ id: string, name: string, color: string, hidden: boolean }[]} mods @param {boolean} loose @param {string} [extra] the foot's No Due Date and N Hidden (B3) */
  function footHtml(mods, loose, extra) {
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
      (extra || '') +
      '<div class="acal-key" aria-label="Key">' +
      (loose ? key('acal-sw-none', 'No Module') : '') +
      key('acal-sw-due', 'Assigned to Due') +
      key('acal-sw-late', 'Late Work') +
      '</div></div>'
    );
  }

  return {
    rgbOf: rgbOf,
    inkOf: inkOf,
    footHtml: footHtml,
    label: label,
    lateWords: lateWords,
    short: short,
    gridHtml: gridHtml,
    weeksHtml: weeksHtml,
  };
})();

window.AssignCalendarDraw = AssignCalendarDraw; // bridge until the classic files that read it import it
