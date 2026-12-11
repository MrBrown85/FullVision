// @ts-check
/* ── assign-calendar-new.js — a new assessment from the calendar (B3) ──
   docs/plans/assignments-calendar-plan.md, section B: drag across empty
   days to draw a new assessment; the form opens with those dates (date
   assigned and due), in view under the top bar with the keyboard in its
   title (AssignCalendarForm). A day's menu offers New Assessment on This
   Day, the same with one day, for the keyboard.

   A press on an empty part of a week (not a bar, a handle, a day's number
   or + N More) that moves 4 px or more draws; the days it covers are
   tinted (classes on the day cells, nothing drawn again). Letting go
   outside the grid, or Escape, draws nothing. Under 4 px it is a click
   (which lets go of the selection). */
export const AssignCalendarNew = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var SLOP = 4;
  /** @type {{ x: number, y: number, pointer: number, on: boolean, from: number | null, to: number | null, cells: { day: number, l: number, r: number, t: number, b: number }[] } | null} */
  var _d = null;
  var _swallow = false;

  /* Opens the form for a new assessment from day `a` to day `b`. */
  /** @param {number} a @param {number} b */
  function open(a, b) {
    // A form open with changes asks first, with the form's own question (Keep Editing / Discard).
    var form = document.getElementById('new-assess-form');
    if (form && form.style.display !== 'none' && form.querySelector('#af-title') && G.AssignCrud)
      return G.AssignCrud.cancelAssessForm(function () {
        _open(a, b);
      });
    _open(a, b);
  }
  /** @param {number} a @param {number} b */
  function _open(a, b) {
    var L = G.AssignCalendarLayout;
    var btn = /** @type {HTMLElement | null} */ (document.querySelector('.atb-new [data-action="showNewForm"]'));
    if (!btn) return;
    btn.click();
    /** @param {string} id @param {string} value */
    var set = function (id, value) {
      var el = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
      if (!el) return;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('af-date-assigned', L.isoOf(Math.min(a, b)));
    set('af-due', L.isoOf(Math.max(a, b)));
    // The form opened with these dates: Cancel with nothing else typed closes it without asking.
    if (G.AssignFormChecks) G.AssignFormChecks._markFormStart();
    G.AssignCalendarForm.opened(null);
  }

  /** @param {PointerEvent} e */
  function down(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (e.button !== 0 || !t.closest || !t.closest('.acal-week') || _d) return false;
    if (t.closest('.acal-piece, .acal-hdl, .acal-more, button')) return false;
    _d = { x: e.clientX, y: e.clientY, pointer: e.pointerId, on: false, from: null, to: null, cells: [] };
    document.addEventListener('pointermove', _move);
    document.addEventListener('pointerup', _up);
    document.addEventListener('pointercancel', cancel);
    return true;
  }

  /** @param {number} x @param {number} y */
  function _dayAt(x, y) {
    var d = /** @type {any} */ (_d);
    for (var i = 0; i < d.cells.length; i++) {
      var c = d.cells[i];
      if (x >= c.l && x < c.r && y >= c.t && y < c.b) return c.day;
    }
    return null;
  }

  /** @param {PointerEvent} e */
  function _move(e) {
    var d = _d;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < SLOP) return;
      d.on = true;
      var L = G.AssignCalendarLayout;
      d.cells = Array.from(document.querySelectorAll('.acal-day')).map(function (el) {
        var r = el.getBoundingClientRect();
        return {
          day: L.dayOf(/** @type {HTMLElement} */ (el).dataset.day || ''),
          l: r.left,
          r: r.right,
          t: r.top,
          b: r.bottom,
        };
      });
      d.from = _dayAt(d.x, d.y);
    }
    d.to = _dayAt(e.clientX, e.clientY);
    _tint(d.from != null && d.to != null ? [Math.min(d.from, d.to), Math.max(d.from, d.to)] : null);
  }

  /** @param {number[] | null} span */
  function _tint(span) {
    var L = G.AssignCalendarLayout;
    document.querySelectorAll('.acal-day').forEach(function (el) {
      var n = L.dayOf(/** @type {HTMLElement} */ (el).dataset.day || '');
      el.classList.toggle('is-target', !!span && n != null && n >= span[0] && n <= span[1]);
    });
  }

  function _stop() {
    document.removeEventListener('pointermove', _move);
    document.removeEventListener('pointerup', _up);
    document.removeEventListener('pointercancel', cancel);
    _tint(null);
    var d = _d;
    _d = null;
    return d;
  }

  /** @param {PointerEvent} e */
  function _up(e) {
    if (!_d || e.pointerId !== _d.pointer) return;
    var d = _stop();
    if (!d || !d.on) return;
    _swallow = true;
    setTimeout(function () {
      _swallow = false;
    }, 0);
    if (d.from != null && d.to != null) open(d.from, d.to);
  }

  /* Escape or a lost pointer: nothing is drawn. Whether one was going. */
  function cancel() {
    var d = _stop();
    return !!(d && d.on);
  }

  return {
    open: open,
    down: down,
    cancel: cancel,
    swallow: function () {
      return _swallow;
    },
  };
})();

window.AssignCalendarNew = AssignCalendarNew; // bridge until the classic files that read it import it
