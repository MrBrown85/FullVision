// @ts-check
/* ── assign-calendar-layout.js — the Assignments calendar's rules ──────
   Pure: no page, no data layer. assign-calendar.js turns the class's
   assessments into pieces and draws what these return
   (docs/plans/assignments-calendar-plan.md, section B; the board's
   layout() in Spans.dc.html is where the rules were tried).

   Days are whole numbers, days since 1970-01-01 in UTC, so a date never
   moves with the device's zone. A piece is
     { id, a, d, close }
   a: the date assigned; d: the due date, or null; close: the last day late
   work is taken, Infinity while it is taken with no end (Yes, Marked
   Late), or null when none is.

   A month shows six weeks, Sunday to Saturday. A week shows at most three
   rows of bars; the rest wait behind "+ N More" until the week is opened.
   Within a week: pieces assigned, due or closing that week come first (by
   that day), then dated pieces passing through, then pieces with no due
   date. A piece keeps the row it had (memo) when it still fits there, so
   nothing jumps while one is dragged (B2), and the dragged piece always
   shows. Rows are packed as if nothing were selected, so selecting never
   moves another bar (the orchestrator, Dec 2, on the design council's
   stable-layout rule).

   Long late work fades (Colin, Dec 2: "it can have a bar that fades in a
   gradient to indicate it's very long"; then "just a single day rather
   than a week"). Late work that ends within FADE days of the due date is
   drawn to its last day. Longer late work (Yes, Marked Late, Until End of
   Term, an Until day further out) is drawn DRAWN day long, its first late
   day, fading out across it, so the bar does not fill the weeks after;
   view() marks such a piece with cut, the last day drawn. The day its late
   work ends is always drawn, in whatever week it falls, fading in with a
   round end (after a gap, in the fade's own week). Both count from the
   later of its due date and date assigned, where its late work starts.
   Selected or dragged, a cut piece keeps its row and its drawn days; its
   late work runs on to its real end as a thin track along its row
   (track()), with its Until handle at that end. */
export const AssignCalendarLayout = (function () {
  'use strict';

  var DAY = 86400000;
  var ROWS = 3;
  var FADE = 7;
  var DRAWN = 1;

  /** @typedef {{ id: string, a: number, d: number | null, close: number | null, cut?: number }} Piece */
  /** @typedef {{ piece: any, lane: number, p: number, q: number }} Placed */

  /** @param {string} iso @returns {number | null} */
  function dayOf(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY : null;
  }
  /** @param {number} n */
  function isoOf(n) {
    return new Date(n * DAY).toISOString().slice(0, 10);
  }
  /** 0 is Sunday. @param {number} n */
  function weekday(n) {
    return new Date(n * DAY).getUTCDay();
  }

  /** A month ('2026-12') moved by k months. @param {string} ym @param {number} k */
  function addMonths(ym, k) {
    var y = Number(ym.slice(0, 4));
    var m = Number(ym.slice(5, 7)) - 1 + k;
    var d = new Date(Date.UTC(y, m, 1));
    return d.toISOString().slice(0, 7);
  }

  /** The six weeks a month shows. @param {string} ym */
  function monthGrid(ym) {
    var first = /** @type {number} */ (dayOf(ym + '-01'));
    var last = /** @type {number} */ (dayOf(addMonths(ym, 1) + '-01')) - 1;
    var start = first - weekday(first);
    return { first: first, last: last, start: start, end: start + 41 };
  }

  /* A piece due before its date assigned (Bulk Edit flags it "Before the
     date assigned") is drawn over both days, from its due date to its date
     assigned, so neither date is lost; its late work runs on after the
     later of the two. */
  /** The first day a piece's bar covers. @param {Piece} p */
  function startOf(p) {
    return p.d != null && p.d < p.a ? p.d : p.a;
  }
  /** The last day of its solid part: Infinity with no due date. @param {Piece} p */
  function dueEndOf(p) {
    return p.d == null ? Infinity : Math.max(p.d, p.a);
  }
  /** The last day it covers: Infinity for an open end. @param {Piece} p */
  function endOf(p) {
    var due = dueEndOf(p);
    return p.close != null && p.close > due ? p.close : due;
  }

  /* Whether a piece's late work runs past FADE days after its due date. */
  /** @param {Piece} p */
  function isLong(p) {
    return p.d != null && p.close != null && p.close > dueEndOf(p) + FADE;
  }

  /* The pieces as they are drawn: a long one that is not selected carries
     cut, the last of the DRAWN days drawn. Nothing else changes: close
     stays its real last day, for its words. */
  /** @param {Piece[]} pieces @param {string | null | undefined} sel @returns {Piece[]} */
  function view(pieces, sel) {
    return pieces.map(function (p) {
      if (p.id === sel || !isLong(p)) return p;
      return Object.assign({}, p, { cut: dueEndOf(p) + DRAWN });
    });
  }

  /* The days of week ws a piece is drawn on, or null: its bar to its last
     day drawn (cut, or its real end), and for a cut piece on to the day its
     late work ends when that day is in this week (after a gap when the fade
     is in this week too; that day alone when the rest is not). */
  /** @param {Piece} p @param {number} ws @returns {number[] | null} */
  function spanIn(p, ws) {
    var we = ws + 6;
    var s = Math.max(startOf(p), ws);
    var e = Math.min(p.cut != null ? p.cut : endOf(p), we);
    var c = endDay(p, ws);
    if (c != null) return s <= e ? [s, c] : [c, c];
    return s <= e ? [s, e] : null;
  }
  /* A cut piece's last day of late work when it falls in week ws, or null. */
  /** @param {Piece} p @param {number} ws */
  function endDay(p, ws) {
    var c = p.close;
    return p.cut != null && c != null && isFinite(c) && c >= ws && c <= ws + 6 ? c : null;
  }

  /* A long piece's late work as a thin track (selected or dragged): the
     days of week ws from its first late day to its real last day (the
     grid's last day for no last day), or null. */
  /** @param {Piece} p @param {number} ws @param {number} gridEnd @returns {number[] | null} */
  function track(p, ws, gridEnd) {
    if (!isLong(p)) return null;
    var c = /** @type {number} */ (p.close);
    var s = Math.max(dueEndOf(p) + 1, ws);
    var e = Math.min(isFinite(c) ? c : gridEnd, ws + 6);
    return s <= e ? [s, e] : null;
  }

  /* The days in [ws, we] on which something happens to the piece: it is
     assigned, due, or late work closes. */
  /** @param {Piece} p @param {number} ws @param {number} we */
  function eventsIn(p, ws, we) {
    return /** @type {number[]} */ (
      [p.a, p.d, p.close].filter(function (x) {
        return x != null && isFinite(x) && x >= ws && x <= we;
      })
    );
  }

  /* The order a week's pieces take rows in. */
  /** @param {Piece[]} pieces @param {number} ws */
  function weekOrder(pieces, ws) {
    var we = ws + 6;
    return pieces
      .map(function (p, i) {
        var ev = eventsIn(p, ws, we);
        return { p: p, i: i, ev: ev.length ? Math.min.apply(null, ev) : null };
      })
      .filter(function (x) {
        return spanIn(x.p, ws) != null;
      })
      .sort(function (x, y) {
        var rx = x.ev != null ? 0 : x.p.d != null ? 1 : 2;
        var ry = y.ev != null ? 0 : y.p.d != null ? 1 : 2;
        return rx - ry || (rx === 0 ? Number(x.ev) - Number(y.ev) : 0) || startOf(x.p) - startOf(y.p) || x.i - y.i;
      })
      .map(function (x) {
        return x.p;
      });
  }

  /* Gives each piece of a week a row: pieces in the row they had, then
     the rest in order, each in the first row it fits. */
  /** @param {Piece[]} order @param {number} ws @param {Record<string, number>} memo */
  function _pack(order, ws, memo) {
    /** @type {number[][][]} */
    var lanes = [];
    /** @type {Record<string, number>} */
    var at = {};
    /** @param {Piece} p */
    function span(p) {
      return /** @type {number[]} */ (spanIn(p, ws));
    }
    /** @param {number} l @param {number[]} s */
    function fits(l, s) {
      return !(lanes[l] || []).some(function (r) {
        return !(s[1] < r[0] || s[0] > r[1]);
      });
    }
    /** @param {Piece} p @param {number} from */
    function put(p, from) {
      var s = span(p);
      var l = from;
      while (!fits(l, s)) l++;
      (lanes[l] = lanes[l] || []).push(s);
      at[p.id] = l;
    }
    order.forEach(function (p) {
      var k = memo[p.id + ':' + ws];
      if (at[p.id] == null && k != null && fits(k, span(p))) put(p, k);
    });
    order.forEach(function (p) {
      if (at[p.id] == null) put(p, 0);
    });
    return at;
  }

  /* One week's rows. opts: open (the week shows every row), lift (the
     dragged piece's id), memo (id + ':' + ws → the row it had; filled in).
     Returns the pieces placed (each with its row and the days it covers in
     the week; a long piece cut short, selected or not), how many wait
     behind "+ N More", and how many rows show. A piece being dragged never
     moves another: it takes a free row, a fourth if it must, and shows
     there. */
  /**
   * @param {Piece[]} pieces @param {number} ws
   * @param {{ open?: boolean, lift?: string | null, memo?: Record<string, number> }} [opts]
   * @returns {{ placed: Placed[], hidden: number, rows: number }}
   */
  function weekRows(pieces, ws, opts) {
    var o = opts || {};
    var memo = o.memo || {};
    var order = weekOrder(view(pieces, null), ws);
    var at = _pack(order, ws, memo);
    var hidden = 0;
    var rows = ROWS;
    /** @type {Placed[]} */
    var placed = [];
    order.forEach(function (p) {
      var l = at[p.id];
      memo[p.id + ':' + ws] = l;
      if (l >= ROWS && !o.open && p.id !== o.lift) {
        hidden++;
        return;
      }
      rows = Math.max(rows, l + 1);
      var s = /** @type {number[]} */ (spanIn(p, ws));
      placed.push({ piece: p, lane: l, p: s[0], q: s[1] });
    });
    return { placed: placed, hidden: hidden, rows: rows };
  }

  /* The parts of a piece's bar in one week: 'due' (assigned to due) and
     'late' (the days after the due date late work is taken). start: the
     bar begins in this week. end: 'round' where the bar ends in this week,
     'open' where it runs past the last day shown (gridEnd) with no end,
     'fade' where a cut piece's drawn days end, '' where it carries on into
     the next week. A late part that fades carries fade (see _fade). */
  /** @param {Piece} p @param {number} ws @param {number} gridEnd */
  function parts(p, ws, gridEnd) {
    var we = ws + 6;
    /** @type {{ kind: string, p: number, q: number, start: boolean, end: string, fade?: number[][] }[]} */
    var out = [];
    var s = startOf(p);
    var dueEnd = dueEndOf(p);
    var p0 = Math.max(s, ws);
    var q0 = Math.min(dueEnd, we);
    var late = p.close != null && p.close > dueEnd;
    if (p0 <= q0) out.push({ kind: 'due', p: p0, q: q0, start: p0 === s, end: _end(dueEnd, q0, gridEnd, late) });
    if (!late) return out;
    var cut = p.cut;
    var p1 = Math.max(dueEnd + 1, ws);
    var q1 = Math.min(/** @type {number} */ (cut != null ? cut : p.close), we);
    if (cut == null) {
      if (p1 <= q1) out.push({ kind: 'late', p: p1, q: q1, start: false, end: _end(p.close, q1, gridEnd, false) });
      return out;
    }
    // Cut: from full at the start of its DRAWN days out to nothing at their end.
    if (p1 <= q1)
      out.push(
        _faded(p1, q1, q1 === cut ? 'fade' : '', [
          [dueEnd + 1, 1],
          [cut + 1, 0],
        ]),
      );
    // The day late work ends, whenever it is in this week: fading in, its end round.
    var c = endDay(p, ws);
    if (c != null)
      out.push(
        _faded(c, c, 'round', [
          [c, 0],
          [c + 0.5, 1],
        ]),
      );
    return out;
  }
  /** @param {number} p @param {number} q @param {string} end @param {number[][]} stops */
  function _faded(p, q, end, stops) {
    /** @type {{ kind: string, p: number, q: number, start: boolean, end: string, fade?: number[][] }} */
    var bit = { kind: 'late', p: p, q: q, start: false, end: end };
    var fade = _fade(stops, p, q);
    if (fade) bit.fade = fade;
    return bit;
  }

  /* How a late part fades: stops [day, opacity] along it, where day counts
     days from its first day's left edge (1.5: half way across its second
     day). From stops given on the calendar's days ([day's left edge,
     opacity], straight between, level beyond), for the part from p to q.
     Null when the part shows in full. */
  /** @param {number[][]} stops @param {number} p @param {number} q @returns {number[][] | null} */
  function _fade(stops, p, q) {
    /** @param {number} x */
    function at(x) {
      if (x <= stops[0][0]) return stops[0][1];
      for (var i = 1; i < stops.length; i++) {
        var a = stops[i - 1];
        var b = stops[i];
        if (x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      }
      return stops[stops.length - 1][1];
    }
    var out = [[0, at(p)]];
    stops.forEach(function (st) {
      if (st[0] > p && st[0] < q + 1) out.push([st[0] - p, st[1]]);
    });
    out.push([q + 1 - p, at(q + 1)]);
    return out.every(function (st) {
      return st[1] === 1;
    })
      ? null
      : out;
  }
  /** @param {any} last @param {number} q @param {number} gridEnd @param {boolean} more */
  function _end(last, q, gridEnd, more) {
    if (more) return '';
    if (last === q) return 'round';
    return last === Infinity && q === gridEnd ? 'open' : '';
  }

  return {
    ROWS: ROWS,
    FADE: FADE,
    isLong: isLong,
    view: view,
    track: track,
    spanIn: spanIn,
    dayOf: dayOf,
    isoOf: isoOf,
    weekday: weekday,
    addMonths: addMonths,
    monthGrid: monthGrid,
    startOf: startOf,
    dueEndOf: dueEndOf,
    endOf: endOf,
    weekOrder: weekOrder,
    weekRows: weekRows,
    parts: parts,
  };
})();

window.AssignCalendarLayout = AssignCalendarLayout; // bridge until the classic files that read it import it
