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
export const AssignCalendarEdit = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /** @type {string | null} */
  var _sel = null;
  /** @type {{ text: string, undo: () => any, check?: () => boolean, title?: string, aid?: string }[]} */
  var _history = [];
  // The piece the last Undo put back ('' for a change to no one piece): focus goes to its bar.
  var _undone = '';
  // Said once, in place of the line, when an Undo was skipped.
  var _note = '';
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
    _note = '';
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

  /* A change on the line, with its Undo. check(): whether the piece still
     holds what the change left (Undo is skipped, and says so, when not). */
  /** @param {string} text @param {() => any} undo @param {() => boolean} [check] @param {string} [title] */
  function _push(text, undo, check, title) {
    _note = '';
    _history.push({ text: text, undo: undo, check: check, title: title || '' });
    announce(text);
  }

  /* Saves `to` over `from` for one piece, with Undo; redraws once the save
     has settled too, so a write sent later (signed in) is shown, and the
     next change starts from what is stored then. */
  /** @param {string} cid @param {any} piece @param {any} from @param {any} to @param {boolean} keepA @param {string} text */
  function _save(cid, piece, from, to, keepA, text) {
    saveMany(cid, [{ aid: piece.id, title: piece.title, from: from, to: to, keepA: keepA }], text);
  }

  /* Saves several pieces as one change (No School moves them together),
     with one Undo. Each entry: { aid, title, from, to, keepA }. What a save
     leaves includes what the server does with it (an Until day before a new
     due date becomes Yes, Marked Late, AssignCalendarSave.after), so Undo
     puts the stored Late Work back too, shown or not. Undo skips a piece
     changed since, and the line names it. */
  /* also(): what else Undo puts back (No School's records of a day). */
  /** @param {string} cid @param {{ aid: string, title: string, from: any, to: any, keepA: boolean }[]} entries @param {string} text @param {() => void} [also] */
  function saveMany(cid, entries, text, also) {
    var S = G.AssignCalendarSave;
    var done = entries.map(function (e) {
      var left = S.after(e.to);
      _settled(S.write(cid, e.aid, S.diff(e.from, e.to, e.keepA)));
      return { e: e, left: S.diff(e.from, left, e.keepA), back: S.diff(left, e.from, e.keepA) };
    });
    _push(text, function () {
      if (also) also();
      return done
        .filter(function (x) {
          if (!S.matches(cid, x.e.aid, x.left)) return true;
          _settled(S.write(cid, x.e.aid, x.back));
          return false;
        })
        .map(function (x) {
          return x.e.title;
        });
    });
    _history[_history.length - 1].aid = entries.length ? entries[0].aid : '';
  }
  /** @param {Promise<any>} p */
  function _settled(p) {
    Promise.resolve(p).then(function () {
      if (G.AssignCalendar.on() && document.querySelector('.acal-page') && !G.AssignCalendarDrag.dragging())
        G.AssignCalendarEvents.redraw('', true);
    });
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
    // A piece with no date assigned has none to start from, and keeps none
    // unless its Assigned is what moved (then GradeChange asks: an undated
    // piece counts in every term).
    var from = { a: piece.noA ? null : piece.a, d: piece.d, late: piece.late, until: piece.until };
    var text = R.words(piece.title, kind, to, day, piece);
    var keepA = !!piece.noA && kind !== 'a';
    function go() {
      _save(cid, piece, from, to, keepA, text);
      after();
    }
    // A move that takes the date assigned across a term's end asks first, naming it.
    var to1 = /** @type {Record<string, string>} */ ({});
    to1[piece.id] = _L().isoOf(to.a);
    var ask =
      to.a !== from.a && !keepA && G.GradeChange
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
    _save(cid, piece, from, to, true, '');
    // Its words are shared/late-work.js's, read once saved (Late Work alone is written at once).
    var last = _history[_history.length - 1];
    last.text = 'Set Late Work for “' + (piece.title || 'Untitled') + '” to ' + G.LateWork.words(cid, piece.id) + '.';
    announce(last.text);
  }

  /* Steps back one change. Returns whether there was one. A change whose
     piece has been changed since (in the form, in Bulk Edit) is not undone:
     the line says so. */
  function undo() {
    var last = _history.pop();
    if (!last) return false;
    _undone = last.aid || '';
    var skipped = last.check && !last.check() ? [last.title || ''] : last.undo();
    _note = '';
    if (Array.isArray(skipped) && skipped.length) {
      var who =
        '“' + (skipped[0] || 'Untitled') + '”' + (skipped.length > 1 ? ' and ' + (skipped.length - 1) + ' more' : '');
      _note = 'Not undone: ' + who + (skipped.length > 1 ? ' were' : ' was') + ' changed since.';
      announce(_note);
      return true;
    }
    var next = _history[_history.length - 1];
    announce('Undone. ' + (next ? 'Next: ' + next.text : ''));
    return true;
  }

  /* One live region for the calendar's life, outside what is drawn again,
     so a screen reader hears each change once. */
  /** @param {string} text */
  function announce(text) {
    var el = document.getElementById('acal-live');
    if (!el) {
      el = document.createElement('div');
      el.id = 'acal-live';
      el.className = 'acal-live';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = text;
  }

  /* ── The line and the selection bar ───────────────────────── */
  /* The line beside the month's buttons: the change Undo will undo. While
     a bar is selected (short) its fields take the line's room: Undo is an
     icon button named Undo, the line its title and so its description. */
  // html-safe: the change's words go through esc
  /** @param {any} icons @param {boolean} [short] */
  function lineHtml(icons, short) {
    var last = _history[_history.length - 1];
    var text = _note || (last ? last.text : '');
    if (!text) return '';
    if (short)
      return last
        ? '<button type="button" class="atb-icon-btn acal-undo" data-acal="undo" data-acal-f="undo" aria-label="Undo" title="' +
            G.esc(text) +
            '">' +
            icons.undo +
            '</button>'
        : '';
    return (
      '<span class="acal-said">' +
      G.esc(text) +
      '</span>' +
      (last
        ? '<button type="button" class="tb-action-btn tb-action-secondary acal-undo" data-acal="undo" data-acal-f="undo">' +
          icons.undo +
          'Undo</button>'
        : '')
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
    saveMany: saveMany,
    lineHtml: lineHtml,
    askUntil: function () {
      return _askUntil;
    },
    history: function () {
      return _history.length;
    },
    undone: function () {
      return _undone;
    },
  };
})();

window.AssignCalendarEdit = AssignCalendarEdit; // bridge until the classic files that read it import it
