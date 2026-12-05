// @ts-check
/* page-reread.js — Assignments and My Learning read again when the student looks back (Colin, Dec 4 2026:
   "yes"; docs/decisions/2026-12-04-student-page-reads-again.md).

   The page used to be read once, when it opened: work the teacher returned or posted mid-class did not show until
   the student signed in again. Now the page is asked for again when the student comes back to the browser tab
   (visibilitychange, focus) or presses Assignments or My Learning, if what is on screen is older than 20 seconds.
   There is no timer: a class of 30 on a timer would ask about once a second all period; asked when they look, a
   change still shows when it matters. Reflect's own 20-second rule (it asked again on its tab) moved here from
   s/app.js so the three tabs follow one rule. Bulletins keeps its own (s/bulletins.js).

   The student's place is kept: the tab, To Do or Coming Up, the piece picked on a Chromebook, the scroll, and the
   focus. Nothing is drawn while a finger is down (StudentPage.whenFree), while the student is typing, or after the
   page has moved on (another screen, another class, a sign-out). A failed read changes nothing and says nothing;
   a read that says the session or the card is over signs out the way the page itself does (sessionRefused).
   Demo Mode asks nothing: there is no teacher to change anything. */
/** @type {any} */ (window).StudentPageReread = (function () {
  'use strict';
  const w = /** @type {any} */ (window);
  const SP = w.StudentPage;
  const SESSION_OVER = { signed_out: 1, card_stopped: 1, card_expired: 1, closed: 1, not_found: 1 };
  const TABS = { assignments: 1, learning: 1 };

  const api = {
    FRESH_MS: 20000, // what is on screen is read again once it is older than this; tests lower it
    look: look,
  };
  /** @type {any} */
  let S = null;
  /** @type {any} */
  let readPage = null; // the page object `at` belongs to
  let at = 0; // when that page arrived
  let asking = false;

  /** @param {object} o @param {string} k */
  function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  // Typing in a box: a redraw would take the caret away.
  function typing() {
    const el = typeof document !== 'undefined' ? /** @type {HTMLElement | null} */ (document.activeElement) : null;
    return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable);
  }

  function onPage() {
    return !!S && !!S.page && !S.demo && !S.sending && S.screen === 'assignments' && has(TABS, S.tab);
  }

  /* Asked again if the student is on Assignments or My Learning and what is there is old. */
  function look() {
    if (!onPage() || asking || typing()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (S.page === readPage && Date.now() - at < api.FRESH_MS) return;
    if (!SP || typeof SP.askClass !== 'function') return;
    const state = S;
    const page = S.page;
    asking = true;
    Promise.resolve(SP.askClass('page', {}, page.student && page.student.id)).then(
      function (/** @type {any} */ res) {
        asking = false;
        if (state !== S || S.page !== page) return; // signed out, another class, or opened afresh meanwhile
        if (!res || res.ok !== true) {
          const e = String((res && res.error) || '');
          if (has(SESSION_OVER, e) && typeof SP.sessionRefused === 'function')
            SP.sessionRefused({ ok: false, error: e });
          return;
        }
        SP.whenFree(function () {
          if (state !== S || S.page !== page || S.screen !== 'assignments' || typing()) return;
          apply(res);
        });
      },
      function () {
        asking = false;
      },
    );
  }

  /** The new page in place of the old, drawn where the student is. @param {any} res */
  function apply(res) {
    /** @type {any} */
    let read;
    try {
      read = w.StudentData.fromServer(res);
    } catch (e) {
      return; // a reply the page cannot read: the page stays as it was
    }
    w.StudentData.use(read);
    S.reply = res;
    S.page = read;
    readPage = read;
    at = Date.now();
    const y = typeof window.scrollY === 'number' ? window.scrollY : 0;
    const side = document.querySelector('.sp-side');
    const sideY = side ? side.scrollTop : 0;
    SP.paint(focusOf());
    if (typeof window.scrollTo === 'function' && window.scrollY !== y) window.scrollTo(0, y);
    const sideNow = document.querySelector('.sp-side');
    if (sideNow && sideNow.scrollTop !== sideY) sideNow.scrollTop = sideY;
    if (SP.reread && typeof SP.reread.rows === 'function') SP.reread.rows(); // the returned rows watched again
  }

  /* The focused button found again in the new drawing, by its id, or its act and the attribute that names it. */
  function focusOf() {
    const el = typeof document !== 'undefined' ? /** @type {HTMLElement | null} */ (document.activeElement) : null;
    if (!el || el === document.body || !el.closest('#app')) return '';
    if (el.id) return '#' + CSS.escape(el.id);
    const act = el.getAttribute('data-act');
    if (!act) return '';
    let sel = '[data-act="' + CSS.escape(act) + '"]';
    ['data-tab', 'data-segment', 'data-id', 'data-piece'].forEach(function (k) {
      const v = el.getAttribute(k);
      if (v != null) sel += '[' + k + '="' + CSS.escape(v) + '"]';
    });
    return sel;
  }

  /** A press, after s/app.js has drawn it. @param {string} act */
  function onClick(act) {
    if (act !== 'tab' || !S || S.screen !== 'assignments') return;
    if (has(TABS, S.tab)) return look();
    // Reflect: its list asked again (at most every 20 s), so one turned on mid-class shows.
    const R = SP.reread;
    if (S.tab === 'questionnaires' && R && Date.now() - R.formsAt() >= api.FRESH_MS) R.forms();
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') look();
    });
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    // A Chromebook's window clicked back into, which can leave the tab visible the whole time.
    window.addEventListener('focus', look);
  }

  if (SP && SP.addScreens) {
    SP.addScreens({
      file: 'page-reread',
      render: {},
      click: onClick,
      // A page drawn for the first time (opened, another class) starts its 20 seconds now.
      drawn: function (/** @type {any} */ root, /** @type {any} */ state) {
        if (state && state.page && state.page !== readPage) {
          readPage = state.page;
          at = Date.now();
        }
      },
      share: function (/** @type {any} */ state) {
        S = state;
      },
    });
  }

  return api;
})();
