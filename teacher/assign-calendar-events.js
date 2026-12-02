// @ts-check
/* ── assign-calendar-events.js — the calendar's clicks and keys ────────
   On the page's document while the Assignments page is open
   (PageAssignments adds and removes them with its own; AssignCalendar.listen
   passes them here). Each acts only inside the calendar, or on the
   toolbar's Calendar and Back to List.

   Clicks: Calendar / Back to List, the month's buttons, + N More, a module
   in the foot, a bar (selects it), Undo, a Late Work choice, an empty day
   (lets go). Typed days in the selection bar. Keys: Escape lets go; Left
   and Right move a focused handle a day; Cmd/Ctrl+Z undoes. Presses on a
   bar or a handle go to AssignCalendarDrag. */
/** @type {any} */ (window).AssignCalendarEvents = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  function _C() {
    return G.AssignCalendar;
  }
  function _E() {
    return G.AssignCalendarEdit;
  }

  /** @param {string | null} [key] the data-acal-f of what to focus after @param {boolean} [keep] focus stays where it is */
  function redraw(key, keep) {
    var active = /** @type {HTMLElement | null} */ (document.activeElement);
    if (keep) key = active && active.dataset ? active.dataset.acalF || null : null;
    if (G.PageAssignments) G.PageAssignments.render();
    // A bar is often named without its week ('bar:<id>'): its first one drawn.
    var el =
      key &&
      /** @type {HTMLElement | null} */ (
        document.querySelector('[data-acal-f="' + CSS.escape(key) + '"]') ||
          document.querySelector('[data-acal-f^="' + CSS.escape(key) + ':"]')
      );
    if (el) el.focus({ preventScroll: true });
  }

  /* The selected piece, as last drawn. */
  function _piece() {
    return _E().selected(_C().state().pieces);
  }

  /** @param {HTMLElement} el */
  function _act(el) {
    var act = el.dataset.acal;
    var key = el.dataset.acalF || null;
    if (act === 'open') {
      _E().reset();
      // The student list's room is taken (StudentListKeep): focus in it moves to Back to List.
      var after = G.StudentListKeep.hide('[data-acal-f="close"]');
      _C().setOn(true);
      redraw('close');
      return after();
    }
    if (act === 'close') {
      // Undo is for this visit: changes made elsewhere next are not undone from here.
      _E().reset();
      _C().setOn(false);
      if (G.PageAssignments) G.PageAssignments.render();
      var more = /** @type {HTMLElement | null} */ (document.querySelector('.atb-more-wrap [data-atb="more"]'));
      return more && more.focus({ preventScroll: true });
    }
    if (!_C().state().cid || !el.closest('.acal-page')) return;
    if (act === 'prev' || act === 'next' || act === 'today') _C().nav(act);
    else if (act === 'more') _C().toggleWeek(Number(el.dataset.acalWeek));
    else if (act === 'mod') G.AssignCalendar.toggleModule(_C().state().cid, el.dataset.acalMod || '');
    else if (act === 'bar') _E().select(el.dataset.aid || null);
    else if (act === 'undo') return _undo();
    else return;
    redraw(key);
  }

  /* Undo, by click or key: focus stays on Undo while there is more to
     undo, else goes to the bar it changed (Today only when it changed no
     one bar, or that bar is not drawn). */
  function _undo() {
    _E().undo();
    var aid = _E().undone();
    redraw(_E().history() ? 'undo' : aid ? 'bar:' + aid : 'today');
    var at = document.activeElement;
    var today = /** @type {HTMLElement | null} */ (document.querySelector('[data-acal-f="today"]'));
    if ((!at || !at.closest || !at.closest('.acal-page')) && today) today.focus({ preventScroll: true });
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t || !t.closest || G.AssignCalendarDrag.swallow() || G.AssignCalendarNew.swallow()) return;
    var el = /** @type {HTMLElement | null} */ (t.closest('[data-acal]'));
    if (el) _act(el);
    if (!_C().on()) return;
    var pick = /** @type {HTMLElement | null} */ (t.closest('[data-acal-late]'));
    var piece = _piece();
    if (pick && piece) {
      _E().setLate(_C().state().cid, piece, pick.dataset.acalLate || '');
      redraw(_E().askUntil() ? 'sel:u' : 'sel:late');
    } else if (!el && t.closest('.acal-week') && !t.closest('.acal-piece, .acal-more') && _E().sel()) {
      _E().select(null);
      redraw();
    }
    G.AssignCalendarForm.click(t);
  }

  /** @param {Event} e */
  function _onChange(e) {
    var el = /** @type {HTMLInputElement} */ (e.target);
    var kind = el && el.dataset ? el.dataset.acalDay : '';
    var piece = _piece();
    var cid = _C().state().cid;
    if (!kind || !piece || !cid) return;
    if (kind === 'u' && piece.late !== 'until' && piece.late !== 'term') {
      if (!G.LateWork.validUntil(el.value, G.AssignCalendarLayout.isoOf(piece.d))) return;
      _E().setLate(cid, piece, 'until', el.value);
      return redraw('sel:u');
    }
    var c = G.AssignCalendarSelbar.typed(piece, kind, el.value);
    if (!c) return;
    _E().change(cid, piece, c[0], c[1], function () {
      redraw('sel:' + kind);
    });
  }

  /* Left or Right on a focused handle: its day moves one day. */
  /** @param {HTMLElement} h @param {number} delta */
  function _nudge(h, delta) {
    var piece = _piece();
    var cid = _C().state().cid;
    if (!piece || !cid) return;
    var kind = h.dataset.acalHdl || '';
    // The open end of an undated bar: Right sets a due date the day after it was assigned.
    var step = kind === 'setdue' ? Math.max(0, delta) : delta;
    _E().change(cid, piece, kind, step, function () {
      redraw('h:' + piece.id + ':' + (kind === 'setdue' ? 'd' : kind));
    });
  }

  /** @param {KeyboardEvent} e */
  function _onKeydown(e) {
    if (!_C().on() || !document.querySelector('.acal-page')) return;
    var t = /** @type {HTMLElement} */ (e.target);
    var typing = !!t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) {
      // Not while the grade question (or any dialog) is open.
      if (!_E().history() || document.querySelector('.confirm-overlay')) return;
      e.preventDefault();
      return _undo();
    }
    var h = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.acal-hdl')) : null;
    if (h && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      return _nudge(h, e.key === 'ArrowLeft' ? -1 : 1);
    }
    if (
      e.key === 'Escape' &&
      _E().sel() &&
      !document.querySelector('.assess-menu:not([hidden]), .confirm-overlay, .acal-ctx')
    ) {
      if (G.AssignCalendarDrag.cancel()) return;
      if (t && t.closest && t.closest('#new-assess-form')) return;
      var aid = _E().sel();
      _E().select(null);
      redraw('bar:' + aid + ':' + _firstWeek(aid));
    }
  }
  // The week a piece's first bar is drawn in, for its focus key.
  /** @param {string | null} aid */
  function _firstWeek(aid) {
    var el = /** @type {HTMLElement | null} */ (
      document.querySelector('.acal-bar[data-aid="' + CSS.escape(aid || '') + '"]')
    );
    return el
      ? String(el.dataset.acalF || '')
          .split(':')
          .pop()
      : '';
  }

  /** @param {(type: string, handler: (e: any) => void, capture?: boolean) => void} add */
  function listen(add) {
    add('click', _onClick);
    add('change', _onChange);
    add('keydown', _onKeydown);
    add('pointerdown', function (/** @type {PointerEvent} */ e) {
      G.AssignCalendarDrag.down(e);
    });
    // B3: the menus, No School, hiding and drawing a new assessment.
    G.AssignCalendarMenuEvents.listen(add);
  }

  return { listen: listen, redraw: redraw };
})();
