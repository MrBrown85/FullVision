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

   Bulk Edit (teacher/assign-list-bulk.js, its root .alv-page) uses it; the
   Assignments calendar can too. */
/** @type {any} */ (window).StudentListKeep = (function () {
  'use strict';

  /** @param {string} focus a selector for where focus goes if it was in the list */
  function hide(focus) {
    var mount = document.getElementById('sidebar-mount');
    var inList = !!mount && mount.contains(document.activeElement);
    return function () {
      var to = inList ? /** @type {HTMLElement | null} */ (document.querySelector(focus)) : null;
      if (to) to.focus({ preventScroll: true });
    };
  }

  return { hide: hide };
})();
