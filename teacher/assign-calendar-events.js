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

  /** @param {string | null} [key] the data-acal-f of what to focus after */
  function redraw(key) {
    if (G.PageAssignments) G.PageAssignments.render();
    var el =
      key && /** @type {HTMLElement | null} */ (document.querySelector('[data-acal-f="' + CSS.escape(key) + '"]'));
    if (el) el.focus({ preventScroll: true });
  }

  // The student list's scroll, kept while the calendar hides it.
  /** @type {{ el: Element, top: number }[]} */
  var _listScroll = [];
  function _keepList() {
    if (G.StudentListKeep) return G.StudentListKeep.keep();
    _listScroll = [];
    document.querySelectorAll('#sidebar-mount, #sidebar-mount *').forEach(function (el) {
      if (el.scrollTop > 0) _listScroll.push({ el: el, top: el.scrollTop });
    });
  }
  function _restoreList() {
    if (G.StudentListKeep) return G.StudentListKeep.restore();
    _listScroll.forEach(function (k) {
      if (k.el.isConnected) k.el.scrollTop = k.top;
    });
    _listScroll = [];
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
      _keepList();
      _C().setOn(true);
      return redraw('close');
    }
    if (act === 'close') {
      _C().setOn(false);
      if (G.PageAssignments) G.PageAssignments.render();
      var more = /** @type {HTMLElement | null} */ (document.querySelector('.atb-more-wrap [data-atb="more"]'));
      if (more) more.focus({ preventScroll: true });
      return _restoreList();
    }
    if (!_C().state().cid || !el.closest('.acal-page')) return;
    if (act === 'prev' || act === 'next' || act === 'today') _C().nav(act);
    else if (act === 'more') _C().toggleWeek(Number(el.dataset.acalWeek));
    else if (act === 'mod') G.AssignCalendar.toggleModule(_C().state().cid, el.dataset.acalMod || '');
    else if (act === 'bar') _E().select(el.dataset.aid || null);
    else if (act === 'undo') {
      _E().undo();
      if (!_E().history()) key = 'today';
    } else return;
    redraw(key);
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t || !t.closest || G.AssignCalendarDrag.swallow()) return;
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
      if (!_E().history()) return;
      e.preventDefault();
      _E().undo();
      return redraw(_E().history() ? 'undo' : 'today');
    }
    var h = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.acal-hdl')) : null;
    if (h && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      return _nudge(h, e.key === 'ArrowLeft' ? -1 : 1);
    }
    if (e.key === 'Escape' && _E().sel() && !document.querySelector('.assess-menu:not([hidden]), .confirm-overlay')) {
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
  }

  return { listen: listen, redraw: redraw };
})();
