// @ts-check
/* ── assign-calendar-menu-events.js — opening the calendar's menus (B3) ──
   Right-click a bar, or Shift+F10 or the menu key on a focused bar: its
   menu. Right-click an empty weekday, or click (or Enter on) its number:
   the day's menu. A menu item (data-acal-m) goes to AssignCalendarAct; the
   foot's No Due Date to its toggle. Escape in a menu closes it (CardMenu)
   and the keyboard goes back to the bar or day it came from. A press on
   an empty part of a week starts a new assessment's drag
   (AssignCalendarNew). Added with the calendar's other listeners
   (AssignCalendarEvents.listen). */
export const AssignCalendarMenuEvents = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  function _on() {
    return G.AssignCalendar.on() && !!document.querySelector('.acal-page');
  }
  /** @param {string | null} [key] */
  function _after(key) {
    G.AssignCalendarEvents.redraw(key || null);
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t || !t.closest || !_on()) return;
    // A calendar menu the page has closed (a click outside it) leaves the page.
    var ctx = document.querySelector('.acal-ctx');
    if (ctx && !G.AssignCalendarMenu.isOpen() && !t.closest('.acal-ctx')) ctx.remove();
    var m = /** @type {HTMLElement | null} */ (t.closest('[data-acal-m]'));
    if (m) return G.AssignCalendarAct.act(m, _after);
    // Duplicate: the page has drawn the copy; the keyboard back on the bar it came from.
    var dupe = /** @type {HTMLElement | null} */ (t.closest('.acal-ctx [data-action="dupeAssess"]'));
    if (dupe) return _focusBar(dupe.dataset.aid || '');
    var day = /** @type {HTMLElement | null} */ (t.closest('[data-acal="day"]'));
    if (day) {
      var r = day.getBoundingClientRect();
      return G.AssignCalendarActions.dayMenu(G.AssignCalendarLayout.dayOf(day.dataset.day || ''), r.left, r.bottom);
    }
    if (t.closest('[data-acal="undated"]')) {
      G.AssignCalendarAct.toggleUndated(G.AssignCalendar.state().cid);
      _after('undated');
    }
  }

  /** @param {MouseEvent} e */
  function _onContext(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t || !t.closest || !_on() || !t.closest('.acal-week')) return;
    var bar = /** @type {HTMLElement | null} */ (t.closest('.acal-bar'));
    if (bar) {
      e.preventDefault();
      return G.AssignCalendarActions.barMenu(bar.dataset.aid || '', e.clientX, e.clientY);
    }
    if (t.closest('.acal-piece, .acal-more')) return;
    var n = _dayUnder(t, e.clientX);
    var wd = n == null ? 0 : G.AssignCalendarLayout.weekday(n);
    if (n == null || wd === 0 || wd === 6) return;
    e.preventDefault();
    G.AssignCalendarActions.dayMenu(n, e.clientX, e.clientY);
  }
  // The day of the week's column under x.
  /** @param {HTMLElement} t @param {number} x */
  function _dayUnder(t, x) {
    var week = t.closest('.acal-week');
    var cells = week ? Array.from(week.querySelectorAll('.acal-day')) : [];
    for (var i = 0; i < cells.length; i++) {
      var r = cells[i].getBoundingClientRect();
      if (x >= r.left && x < r.right)
        return G.AssignCalendarLayout.dayOf(/** @type {HTMLElement} */ (cells[i]).dataset.day || '');
    }
    return null;
  }

  /** @param {KeyboardEvent} e */
  function _onKeydown(e) {
    if (!_on()) return;
    var t = /** @type {HTMLElement} */ (e.target);
    var menuKey = e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey);
    var bar = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.acal-bar')) : null;
    if (menuKey && bar) {
      e.preventDefault();
      var r = bar.getBoundingClientRect();
      return G.AssignCalendarActions.barMenu(bar.dataset.aid || '', r.left + 8, r.bottom);
    }
    if (e.key === 'Escape' && G.AssignCalendarNew.cancel()) return e.preventDefault();
    // CardMenu has closed the menu on Escape (the page's listener runs first): back to where it came from.
    if (e.key === 'Escape' && t && t.closest && t.closest('.acal-ctx') && !G.AssignCalendarMenu.isOpen())
      G.AssignCalendarMenu.back();
  }

  /** @param {string} aid */
  function _focusBar(aid) {
    G.AssignCalendarMenu.close();
    var el = /** @type {HTMLElement | null} */ (
      document.querySelector('[data-acal-f^="bar:' + CSS.escape(aid) + ':"]') ||
        document.querySelector('.acal-top [data-acal="today"]')
    );
    if (el) el.focus({ preventScroll: true });
  }

  /* Before the page answers Delete… or Duplicate: the keyboard onto the bar,
     so the app's own Delete question gives it back there on Cancel. After a
     delete the bar is gone and the calendar hands it to Today when drawn
     (AssignCalendarForm.drawn). */
  /** @param {MouseEvent} e */
  function _onClickFirst(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var item =
      t && t.closest
        ? /** @type {HTMLElement | null} */ (
            t.closest('.acal-ctx [data-action="deleteAssess"], .acal-ctx [data-action="dupeAssess"]')
          )
        : null;
    if (!item) return;
    var aid = item.dataset.aid || '';
    var bar = /** @type {HTMLElement | null} */ (
      document.querySelector('[data-acal-f^="bar:' + CSS.escape(aid) + ':"]')
    );
    if (bar) bar.focus({ preventScroll: true });
    if (item.dataset.action === 'deleteAssess') G.AssignCalendarForm.watchDelete(aid);
  }

  /** @param {(type: string, handler: (e: any) => void, capture?: boolean) => void} add */
  function listen(add) {
    add('click', _onClickFirst, true);
    add('click', _onClick);
    add('contextmenu', _onContext);
    add('keydown', _onKeydown);
    add('pointerdown', function (/** @type {PointerEvent} */ e) {
      if (_on()) G.AssignCalendarNew.down(e);
    });
  }

  return { listen: listen };
})();

window.AssignCalendarMenuEvents = AssignCalendarMenuEvents; // bridge until the classic files that read it import it
