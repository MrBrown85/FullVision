// @ts-check
/* student-list-keep.js — the student list kept as it was while a view hides it.

   Bulk Edit (teacher/assign-list.js) hides the student list while it is
   open, as the Assignments calendar does (docs/plans/assignments-calendar-plan.md,
   section A). The list is only hidden, by CSS while the view is on the page
   (`.page-layout:has(.alv-page) #sidebar-mount`), so its order and the
   student picked stay. A hidden list loses its scroll, so keep() notes it
   before the view opens and restore() puts it back after it closes.

   keep(focus): when focus was in the list, it moves to `focus` (a selector)
   once the view is drawn, rather than to nothing. */
/** @type {any} */ (window).StudentListKeep = (function () {
  'use strict';

  /** @type {{ el: Element, top: number }[]} */
  var _scroll = [];

  /** @param {string} [focus] */
  function keep(focus) {
    _scroll = [];
    document.querySelectorAll('#sidebar-mount, #sidebar-mount *').forEach(function (el) {
      if (el.scrollTop > 0) _scroll.push({ el: el, top: el.scrollTop });
    });
    var mount = document.getElementById('sidebar-mount');
    var inList = !!mount && mount.contains(document.activeElement);
    return function () {
      var to = focus && inList ? /** @type {HTMLElement | null} */ (document.querySelector(focus)) : null;
      if (to) to.focus({ preventScroll: true });
    };
  }

  function restore() {
    _scroll.forEach(function (k) {
      if (k.el.isConnected) k.el.scrollTop = k.top;
    });
    _scroll = [];
  }

  return { keep: keep, restore: restore };
})();
