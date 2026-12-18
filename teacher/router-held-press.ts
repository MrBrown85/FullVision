// @ts-check
/* router-held-press.js — a press on a student while a page's scripts load.

   The first time Assignments (or Reports) opens, the router shows its loading
   screen, but the student list beside it is still the last page's and looks
   live. A press on a student in that moment used to follow the old page's
   row, or land on nothing. It is kept instead: the last student pressed is
   pressed again in the new page's list once the page has drawn, so the one
   press the teacher made does what it does on that page. The press is held
   once however often the row is pressed, so a second press cannot toggle the
   card shut. Cmd, Ctrl and Shift presses (a new tab) are left alone. */
export const RouterHeldPress = (function () {
  'use strict';

  var armed: { current: () => boolean; sid: string | null } | null = null;

  function onPress(e: MouseEvent) {
    if (!armed || !armed.current() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var t = e.target as HTMLElement;
    var row = t && t.closest ? t.closest('#sidebar-mount .student-row[data-sid]') : null;
    if (!row) return;
    e.preventDefault();
    e.stopPropagation();
    armed.sid = row.getAttribute('data-sid');
  }
  /** Presses that student's row in the page's list, if it has one.
   **/
  function replay(sid: string | null) {
    if (!sid) return;
    var rows = document.querySelectorAll('#sidebar-mount .student-row[data-sid]');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-sid') === sid) return (rows[i] as HTMLElement).click();
    }
  }
  // Capture, at the window: before the row's own handler and the link follower (shared/link-nav.js).
  window.addEventListener('click', onPress, true);

  return {
    /** A page's scripts are loading (`load`): once they have run, `open` (the route again), then the
     * held press. `current` says the teacher is still waiting for this page; `failed` shows it did not open.
     **/
    wait: function (load: Promise<unknown>, current: () => boolean, open: () => void, failed: () => void) {
      var mine = { current: current, sid: null as string | null };
      armed = mine;
      return load.then(
        function () {
          if (!current()) return;
          armed = null;
          open();
          replay(mine.sid);
        },
        function () {
          if (armed === mine) armed = null;
          if (current()) failed();
        },
      );
    },
  };
})();

window.RouterHeldPress = RouterHeldPress; // bridge until the classic files that read it import it
