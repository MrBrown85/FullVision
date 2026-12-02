// @ts-check
/* ── assign-calendar-edit.js — changing a piece in the calendar (B2) ───
   docs/plans/assignments-calendar-plan.md, section B: Selecting, Undo.

   Selecting: a click on a bar selects its piece (outlined in every week it
   crosses, its handles shown) and the bar above the grid shows its title,
   Assigned, Due, Late Work (a menu with icons, shared/late-work.js) and,
   for Until, the day, then Open. Everything a drag does can be typed there
   (WCAG 2.2, 2.5.7). Escape or a click on an empty day lets go.

   Every change goes through change(): it applies the rules
   (assign-calendar-rules.js), asks first when the date assigned moves a
   grade (GradeChange.question, as Bulk Edit does), saves the dates through
   AssignCalendarSave, and puts a line under the top bar naming it, with
   Undo. Undo steps back through every change made here, one at a time, and
   the line always names the change it will undo. */
/** @type {any} */ (window).AssignCalendarEdit = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /** @type {string | null} */
  var _sel = null;
  /** @type {{ text: string, undo: () => void }[]} */
  var _history = [];
  // Late Work's Until chosen with no day yet: its day field shows.
  var _askUntil = false;

  function _L() {
    return G.AssignCalendarLayout;
  }

  /** A day in words: 'Fri, Dec 4'. @param {number} n */
  function day(n) {
    return new Date(n * 86400000).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }

  function sel() {
    return _sel;
  }
  /** @param {string | null} id */
  function select(id) {
    if (id !== _sel) _askUntil = false;
    _sel = id;
  }
  // Another class, or the page opened again.
  function reset() {
    _sel = null;
    _history = [];
    _askUntil = false;
  }

  /** @param {any[]} pieces */
  function selected(pieces) {
    return (
      pieces.filter(function (p) {
        return p.id === _sel;
      })[0] || null
    );
  }

  /* ── Changing a piece ─────────────────────────────────────── */
  /** @param {string} cid @param {string} aid */
  function _assessment(cid, aid) {
    return (G.getAssessments(cid) || []).find(function (/** @type {any} */ a) {
      return a && a.id === aid;
    });
  }

  /** @param {string} text @param {() => void} undo */
  function _push(text, undo) {
    _history.push({ text: text, undo: undo });
  }

  /* Moves `kind` of the piece by `delta` days and saves it. Asks first when
     the date assigned crosses a term's end (GradeChange); Cancel changes
     nothing. after(): called once it is saved (or not), to draw again. */
  /** @param {string} cid @param {any} piece @param {string} kind @param {number} delta @param {() => void} after */
  function change(cid, piece, kind, delta, after) {
    var R = G.AssignCalendarRules;
    var to = R.apply(piece, kind, delta);
    if (R.same(piece, to)) return after();
    var a = _assessment(cid, piece.id);
    if (!a) return after();
    var from = { a: piece.a, d: piece.d, late: piece.late, until: piece.until };
    var text = R.words(piece.title, kind, to, day, piece);
    function go() {
      G.AssignCalendarSave.write(cid, piece.id, to);
      _push(text, function () {
        G.AssignCalendarSave.write(cid, piece.id, from);
      });
      after();
    }
    // A move that takes the date assigned across a term's end asks first, naming it.
    var to1 = {};
    to1[piece.id] = _L().isoOf(to.a);
    var ask =
      to.a !== piece.a && G.GradeChange
        ? G.GradeChange.datesQuestion(cid, [a], to1, kind === 'move' ? 'Move It' : 'Change Date')
        : null;
    if (!ask || typeof G.showConfirm !== 'function') return go();
    after();
    G.showConfirm(ask.title, ask.message, ask.ok, 'primary', go);
  }

  /* Late Work picked in the selection bar: its words and choices are
     shared/late-work.js's; it is saved with the piece's dates, as a drag
     is. Until with no day yet waits for one (its field shows). */
  /** @param {string} cid @param {any} piece @param {string} value @param {string} [until] */
  function setLate(cid, piece, value, until) {
    var dayN = value === 'until' ? (until ? _L().dayOf(until) : piece.late === 'until' ? piece.until : null) : null;
    if (value === 'until' && dayN == null) {
      _askUntil = true;
      return;
    }
    _askUntil = false;
    var from = { a: piece.a, d: piece.d, late: piece.late, until: piece.until };
    var to = { a: piece.a, d: piece.d, late: value, until: dayN };
    if (G.AssignCalendarRules.same(from, to)) return;
    var c = G.LateWork.CHOICES.filter(function (/** @type {any} */ x) {
      return x.value === value;
    })[0];
    var words = value === 'until' ? 'Until ' + day(/** @type {number} */ (dayN)) : c ? c.label : value;
    G.AssignCalendarSave.write(cid, piece.id, to);
    _push('Set Late Work for “' + (piece.title || 'Untitled') + '” to ' + words + '.', function () {
      G.AssignCalendarSave.write(cid, piece.id, from);
    });
  }

  /* Steps back one change. Returns whether there was one. */
  function undo() {
    var last = _history.pop();
    if (!last) return false;
    last.undo();
    return true;
  }

  /* ── The line and the selection bar ───────────────────────── */
  /* The line beside the month's buttons: the change Undo will undo. */
  // html-safe: the change's words go through esc
  /** @param {any} icons */
  function lineHtml(icons) {
    var last = _history[_history.length - 1];
    if (!last) return '';
    return (
      '<span class="acal-said" role="status">' +
      G.esc(last.text) +
      '</span><button type="button" class="tb-action-btn tb-action-secondary acal-undo" data-acal="undo" data-acal-f="undo">' +
      icons.undo +
      'Undo</button>'
    );
  }

  return {
    day: day,
    sel: sel,
    select: select,
    reset: reset,
    selected: selected,
    change: change,
    setLate: setLate,
    undo: undo,
    // A change made elsewhere in the calendar (B3: menus, No School, hiding), with its Undo.
    push: _push,
    lineHtml: lineHtml,
    askUntil: function () {
      return _askUntil;
    },
    history: function () {
      return _history.length;
    },
  };
})();
