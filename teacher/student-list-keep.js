// @ts-check
/* student-list-keep.js — a view that takes the student list's room, and gives it back as it was.

   Any view whose root element carries `data-hides-student-list` hides the
   student list beside the page while it is on the page
   (teacher/student-list-keep.css). The list is folded to no width and made
   invisible, not taken out of the layout, so its order, the student picked
   and its scroll stay as they were: Done Editing, leaving the page or
   switching class all find it where it was, with nothing to put back. A
   reload starts the list at its top, as any reload does.

   One thing needs a hand: where focus goes. Call hide(focus) just before
   drawing such a view and the function it returns just after: if focus was
   in the list, it moves to the `focus` selector rather than to nothing.

   The app's sidebar button has nothing to show or hide in such a view, so
   while one is on the page it is dimmed and does nothing (aria-disabled,
   kept in its place and in the tab order), named "The Student List Is
   Hidden Here": a press flips no saved preference and opens no overlay
   (ui.js asks held() before toggleSidebar). sync() keeps it in step with
   the page; it runs whenever #main or the top bar is drawn. Leaving the
   view gives the button back as it was, and the list shows as the
   preference says. The toolbar's own class picker shows
   in such a view whatever the preference (teacher/assignments.css).

   Bulk Edit (teacher/assign-list-bulk.js, its root .alv-page) and the
   Assignments calendar (.acal-page) use it. */
/** @type {any} */ (window).StudentListKeep = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var HERE = 'The Student List Is Hidden Here';
  var BUTTON = '[data-action="toggleSidebar"]';

  /** @param {string} focus a selector for where focus goes if it was in the list */
  function hide(focus) {
    var mount = document.getElementById('sidebar-mount');
    var inList = !!mount && mount.contains(document.activeElement);
    return function () {
      var to = inList ? /** @type {HTMLElement | null} */ (document.querySelector(focus)) : null;
      if (to) to.focus({ preventScroll: true });
    };
  }

  /* Whether a view on the page takes the student list's room. */
  function held() {
    return !!document.querySelector('[data-hides-student-list]');
  }

  /* The sidebar button dimmed and named for this view, or given back. */
  function sync() {
    var on = held();
    document.querySelectorAll(BUTTON).forEach(function (el) {
      var btn = /** @type {HTMLElement} */ (el);
      var dimmed = btn.getAttribute('aria-disabled') === 'true';
      if (on && !dimmed) {
        btn.dataset.fvTitle = btn.getAttribute('title') || '';
        btn.dataset.fvLabel = btn.getAttribute('aria-label') || '';
        btn.setAttribute('aria-disabled', 'true');
        btn.setAttribute('title', HERE);
        btn.setAttribute('aria-label', HERE);
      } else if (!on && dimmed && btn.dataset.fvTitle != null) {
        btn.removeAttribute('aria-disabled');
        btn.setAttribute('title', btn.dataset.fvTitle);
        btn.setAttribute('aria-label', btn.dataset.fvLabel || btn.dataset.fvTitle);
        delete btn.dataset.fvTitle;
        delete btn.dataset.fvLabel;
      }
    });
    var layout = document.getElementById('page-layout');
    if (on && layout && layout.classList.contains('sidebar-overlay') && typeof G.setSidebarOverlay === 'function')
      G.setSidebarOverlay(false);
  }

  var MO = G.MutationObserver;
  if (typeof MO === 'function') {
    var watch = new MO(sync);
    ['main', 'dock-mount'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) watch.observe(el, { childList: true });
    });
  }

  return { hide: hide, held: held, sync: sync };
})();
