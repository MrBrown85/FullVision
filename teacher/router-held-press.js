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

  /** @type {{ current: () => boolean, sid: string | null } | null} */
  var armed = null;

  /** @param {MouseEvent} e */
  function onPress(e) {
    if (!armed || !armed.current() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var t = /** @type {any} */ (e.target);
    var row = t && t.closest ? t.closest('#sidebar-mount .student-row[data-sid]') : null;
    if (!row) return;
    e.preventDefault();
    e.stopPropagation();
    armed.sid = row.getAttribute('data-sid');
  }
  /** Presses that student's row in the page's list, if it has one.
   * @param {string | null} sid */
  function replay(sid) {
    if (!sid) return;
    var rows = document.querySelectorAll('#sidebar-mount .student-row[data-sid]');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-sid') === sid) return /** @type {any} */ (rows[i]).click();
    }
  }
  // Capture, at the window: before the row's own handler and the link follower (shared/link-nav.js).
  window.addEventListener('click', onPress, true);

  return {
    /** A page's scripts are loading (`load`): once they have run, `open` (the route again), then the
     * held press. `current` says the teacher is still waiting for this page; `failed` shows it did not open.
     * @param {Promise<any>} load
     * @param {() => boolean} current
     * @param {() => void} open
     * @param {() => void} failed */
    wait: function (load, current, open, failed) {
      var mine = { current: current, sid: /** @type {string | null} */ (null) };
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
