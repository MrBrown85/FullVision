// @ts-check
/* ── assign-calendar-drag.js — dragging a bar or a handle (B2) ─────────
   docs/plans/assignments-calendar-plan.md, section B, Dragging. A press on
   a handle moves that date (Assigned, Due, Until, or Set a Due Date on an
   undated bar's open end); a press on the bar moves every date together.
   A press that moves under 4 px is a click.

   While dragging: the piece is selected and drawn lifted, a dashed outline
   stays where it started, the days it will cover are tinted, and a label
   by the pointer names the date ("Due Fri, Dec 4"). Every piece keeps its
   row (the rows it had when the drag began) so nothing else moves; the
   rows pack again when it ends. Only the weeks whose markup changes are
   drawn again, and only when the day under the pointer changes, so a drag
   follows the pointer with the CPU slowed. Letting go outside the grid,
   or Escape, changes nothing. Letting go saves through
   AssignCalendarEdit.change (which asks first when a grade can move). */
export const AssignCalendarDrag = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var SLOP = 4;

  /**
   * @typedef {{ id: string, kind: string, x: number, y: number, pointer: number, piece: any,
   *   on: boolean, drawn: boolean, day0: number | null, delta: number, out: boolean, memo: Record<string, number>,
   *   cells: { day: number, l: number, r: number, t: number, b: number }[], weeks: string[] }} Drag
   */
  /** @type {Drag | null} */
  var _drag = null;
  // The click a drag ends with is not a click on the bar.
  var _swallow = false;

  function _C() {
    return G.AssignCalendar;
  }

  /** @param {PointerEvent} e */
  function down(e) {
    if (e.button !== 0 || !_C().on() || _drag) return;
    var t = /** @type {HTMLElement} */ (e.target);
    var hdl = t.closest ? /** @type {HTMLElement | null} */ (t.closest('.acal-hdl')) : null;
    var bar = t.closest ? /** @type {HTMLElement | null} */ (t.closest('.acal-bar')) : null;
    var el = hdl || bar;
    if (!el) return;
    var id = el.dataset.aid || '';
    var piece = _C()
      .state()
      .pieces.filter(function (/** @type {any} */ p) {
        return p.id === id;
      })[0];
    if (!piece) return;
    _drag = {
      id: id,
      kind: hdl ? hdl.dataset.acalHdl || 'move' : 'move',
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      piece: piece,
      on: false,
      drawn: false,
      day0: null,
      delta: 0,
      out: false,
      memo: {},
      cells: [],
      weeks: [],
    };
    document.addEventListener('pointermove', _move);
    document.addEventListener('pointerup', _up);
    document.addEventListener('pointercancel', _cancelEvent);
    window.addEventListener('blur', _cancelEvent);
  }

  /* The day under the pointer, from the cells as they were when the drag
     began (no layout is read while it moves), or null outside the grid. */
  /** @param {Drag} d @param {number} x @param {number} y */
  function _dayAt(d, x, y) {
    for (var i = 0; i < d.cells.length; i++) {
      var c = d.cells[i];
      if (x >= c.l && x < c.r && y >= c.t && y < c.b) return c.day;
    }
    return null;
  }

  /* The day cells where they are drawn now. Measured again whenever the
     weeks are drawn again: a dragged piece drawn at its whole length (it is
     selected) can take a row more in a week and move the weeks under it. */
  /** @param {Drag} d */
  function _measure(d) {
    var L = G.AssignCalendarLayout;
    d.cells = Array.from(document.querySelectorAll('.acal-day')).map(function (el) {
      var r = el.getBoundingClientRect();
      return {
        day: /** @type {number} */ (L.dayOf(/** @type {HTMLElement} */ (el).dataset.day || '')),
        l: r.left,
        r: r.right,
        t: r.top,
        b: r.bottom,
      };
    });
  }

  /** @param {Drag} d */
  function _begin(d) {
    d.on = true;
    _measure(d);
    // A handle starts from its own day (it sits on that day's edge); the bar from the day pressed.
    var p = d.piece;
    var own = { a: p.a, d: p.d, u: p.until != null ? p.until : p.close, setdue: p.a };
    d.day0 = d.kind in own ? own[/** @type {'a'} */ (d.kind)] : _dayAt(d, d.x, d.y);
    // Each piece's row as drawn now: it keeps it until the drag ends.
    var st = _C().state();
    G.AssignCalendarDraw.weeksHtml(st.pieces, Object.assign({}, st.view, { drag: { memo: d.memo } }));
    G.AssignCalendarEdit.select(d.id);
    document.querySelectorAll('.acal-week').forEach(function (w) {
      d.weeks.push(w.outerHTML);
    });
    // Drawn lifted where it is (selected, at its whole length), then measured there.
    _preview(d);
    d.drawn = true;
    var root = document.querySelector('.acal');
    if (root) {
      root.classList.add(d.kind === 'move' ? 'is-drag' : 'is-drag-edge');
      // Capture lost (the window lost the pointer): the drag ends and nothing changes.
      root.addEventListener('lostpointercapture', _cancelEvent);
      try {
        root.setPointerCapture(d.pointer);
      } catch (e) {
        /* the pointer is already gone */
      }
    }
  }

  /** @param {PointerEvent} e */
  function _move(e) {
    var d = _drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < SLOP) return;
    if (!d.on) _begin(d);
    var at = _dayAt(d, e.clientX, e.clientY);
    var out = at == null || d.day0 == null;
    var delta = out ? 0 : /** @type {number} */ (at) - /** @type {number} */ (d.day0);
    if (out !== d.out || delta !== d.delta || !d.drawn) {
      d.drawn = true;
      d.out = out;
      d.delta = delta;
      _preview(d);
    }
    _pill(d, e.clientX, e.clientY);
  }

  /* The piece where the drag would put it. */
  /** @param {Drag} d */
  function _moved(d) {
    var p = d.piece;
    if (d.out) return p;
    var to = G.AssignCalendarRules.apply(p, d.kind, d.delta);
    return Object.assign({}, p, to, { close: _C().closeFor(_C().state().cid, to, p.takes) });
  }

  /* Draws the weeks whose markup changed. */
  /** @param {Drag} d */
  function _preview(d) {
    var st = _C().state();
    var L = G.AssignCalendarLayout;
    var moved = _moved(d);
    var pieces = st.pieces.map(function (/** @type {any} */ p) {
      return p.id === d.id ? moved : p;
    });
    var end = L.endOf(moved);
    var view = Object.assign({}, st.view, {
      sel: d.id,
      drag: { id: d.id, from: d.out ? null : d.piece, memo: d.memo },
      target: d.out ? null : [L.startOf(moved), isFinite(end) ? end : st.view.grid.end],
    });
    var weeks = G.AssignCalendarDraw.weeksHtml(pieces, view);
    var els = document.querySelectorAll('.acal-week');
    var changed = false;
    weeks.forEach(function (/** @type {string} */ h, /** @type {number} */ i) {
      if (h === d.weeks[i] || !els[i]) return;
      d.weeks[i] = h;
      changed = true;
      var tpl = document.createElement('template');
      tpl.innerHTML = h; // html-safe: built by AssignCalendarDraw.weeksHtml, which escapes every title
      els[i].replaceWith(tpl.content);
    });
    // A week's height can change with its rows: the pointer is read against what is drawn.
    if (changed) _measure(d);
  }

  /* The label by the pointer. */
  /** @param {Drag} d @param {number} x @param {number} y */
  function _pill(d, x, y) {
    var pill = /** @type {HTMLElement | null} */ (document.querySelector('.acal-pill'));
    if (!pill) return;
    var R = G.AssignCalendarRules;
    pill.hidden = d.out;
    if (d.out) return;
    pill.textContent = R.tag(d.kind, R.apply(d.piece, d.kind, d.delta), G.AssignCalendarEdit.day);
    pill.style.transform = 'translate(' + Math.round(x + 14) + 'px,' + Math.round(y + 16) + 'px)';
  }

  function _stop() {
    if (!_drag) return null;
    document.removeEventListener('pointermove', _move);
    document.removeEventListener('pointerup', _up);
    document.removeEventListener('pointercancel', _cancelEvent);
    window.removeEventListener('blur', _cancelEvent);
    var root = document.querySelector('.acal');
    if (root) root.removeEventListener('lostpointercapture', _cancelEvent);
    var d = _drag;
    _drag = null;
    return d;
  }

  /** @param {PointerEvent} e */
  function _up(e) {
    if (!_drag || e.pointerId !== _drag.pointer) return;
    var d = /** @type {Drag} */ (_stop());
    if (!d.on) return;
    _swallow = true;
    setTimeout(function () {
      _swallow = false;
    }, 0);
    var focus = 'bar:' + d.id;
    var after = function () {
      G.AssignCalendarEvents.redraw();
      var el = /** @type {HTMLElement | null} */ (
        document.querySelector('[data-acal-f^="' + CSS.escape(focus) + ':"]')
      );
      if (el) el.focus({ preventScroll: true });
    };
    if (d.out || d.delta === 0) return after();
    G.AssignCalendarEdit.change(_C().state().cid, d.piece, d.kind, d.delta, after);
  }

  function _cancelEvent() {
    cancel();
  }

  /* Escape or a lost pointer: the drag ends and nothing changes. Returns
     whether a drag was going. */
  function cancel() {
    var d = _stop();
    if (!d || !d.on) return false;
    _swallow = true;
    setTimeout(function () {
      _swallow = false;
    }, 0);
    G.AssignCalendarEvents.redraw();
    return true;
  }

  /* Whether the click that is coming ended a drag (it is not a click on the bar). */
  function swallow() {
    return _swallow;
  }

  return {
    down: down,
    cancel: cancel,
    swallow: swallow,
    dragging: function () {
      return !!(_drag && _drag.on);
    },
  };
})();

window.AssignCalendarDrag = AssignCalendarDrag; // bridge until the classic files that read it import it
