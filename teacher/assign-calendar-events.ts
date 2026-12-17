// @ts-check
/* ── assign-calendar-events.js — the calendar's clicks and keys ────────
   On the page's document while the Assignments page is open
   (PageAssignments adds and removes them with its own; AssignCalendar.listen
   passes them here). Each acts only inside the calendar; the way in and
   out is the toolbar's Assess | Calendar | Bulk Edit (assign-views.js).

   Clicks: the month's buttons, + N More, a module
   in the foot, a bar (selects it), Undo, a Late Work choice, an empty day
   (lets go). Typed days in the selection bar. Keys: Escape lets go; Left
   and Right move a focused handle a day; Cmd/Ctrl+Z undoes. Presses on a
   bar or a handle go to AssignCalendarDrag. */
export const AssignCalendarEvents = (function () {
  'use strict';

  var G = window as any;

  function _C() {
    return G.AssignCalendar;
  }
  function _E() {
    return G.AssignCalendarEdit;
  }

  /**
   * @param [key] the data-acal-f of what to focus after
   * @param [keep] focus stays where it is
   */
  function redraw(key?: string | null, keep?: boolean) {
    var active = document.activeElement as HTMLElement | null;
    if (keep) key = active && active.dataset ? active.dataset.acalF || null : null;
    if (G.PageAssignments) G.PageAssignments.render();
    // A bar is often named without its week ('bar:<id>'): its first one drawn.
    var el =
      key &&
      ((document.querySelector('[data-acal-f="' + CSS.escape(key) + '"]') ||
        document.querySelector('[data-acal-f^="' + CSS.escape(key) + ':"]')) as HTMLElement | null);
    if (el) el.focus({ preventScroll: true });
  }

  /* The selected piece, as last drawn. */
  function _piece() {
    return _E().selected(_C().state().pieces);
  }

  function _act(el: HTMLElement) {
    var act = el.dataset.acal;
    var key = el.dataset.acalF || null;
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
    var today = document.querySelector('[data-acal-f="today"]') as HTMLElement | null;
    if ((!at || !at.closest || !at.closest('.acal-page')) && today) today.focus({ preventScroll: true });
  }

  function _onClick(e: MouseEvent) {
    var t = e.target as HTMLElement;
    if (!t || !t.closest || G.AssignCalendarDrag.swallow() || G.AssignCalendarNew.swallow()) return;
    var el = t.closest('[data-acal]') as HTMLElement | null;
    if (el) _act(el);
    if (!_C().on()) return;
    var pick = t.closest('[data-acal-late]') as HTMLElement | null;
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

  function _onChange(e: Event) {
    var el = e.target as HTMLInputElement;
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
  function _nudge(h: HTMLElement, delta: number) {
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

  function _onKeydown(e: KeyboardEvent) {
    if (!_C().on() || !document.querySelector('.acal-page')) return;
    var t = e.target as HTMLElement;
    var typing = !!t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) {
      // Not while the grade question (or any dialog) is open.
      if (!_E().history() || document.querySelector('.confirm-overlay')) return;
      e.preventDefault();
      return _undo();
    }
    var h = t && t.closest ? (t.closest('.acal-hdl') as HTMLElement | null) : null;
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
  function _firstWeek(aid: string | null) {
    var el = document.querySelector('.acal-bar[data-aid="' + CSS.escape(aid || '') + '"]') as HTMLElement | null;
    return el
      ? String(el.dataset.acalF || '')
          .split(':')
          .pop()
      : '';
  }

  function listen(add: (type: string, handler: (e: any) => void, capture?: boolean) => void) {
    add('click', _onClick);
    add('change', _onChange);
    add('keydown', _onKeydown);
    add('pointerdown', function (e: PointerEvent) {
      G.AssignCalendarDrag.down(e);
    });
    // B3: the menus, No School, hiding and drawing a new assessment.
    G.AssignCalendarMenuEvents.listen(add);
  }

  return { listen: listen, redraw: redraw };
})();

window.AssignCalendarEvents = AssignCalendarEvents; // bridge until the classic files that read it import it
