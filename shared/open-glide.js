// @ts-check
/* open-glide.js — the grader grows out of what was pressed to open it.

   The grader opened from a gradebook cell, a student's row or an Inbox stack
   used to appear all at once over the page. Now it starts at the size and
   place of what was pressed and grows to its own in 220 ms (FLIP,
   docs/design.md "Motion"), so the eye follows the student into the grader.

   Nothing calls this file. It notes where each press or Enter lands, and when
   a dialog in DIALOGS is added to the page it glides that dialog from there.
   The dialog is already drawn and working by then (the watcher runs after the
   code that drew it, before the screen is painted); only its look moves, so
   nothing waits on the glide and no click is held. Transform only (no fade,
   no overshoot), and nothing at all with Reduce Motion, in print, without Web
   Animations, with a stalled animation clock or a hidden page, or when nothing was pressed in the last moment. */
export const OpenGlide = (function () {
  'use strict';

  var MS = 220;
  // --motion-ease (teacher/styles.css): no value above 1, so no overshoot.
  var EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
  // A press this recent opened the dialog.
  var PRESS_MS = 1500;
  // Smaller than this is an icon or a word inside the thing pressed.
  var MIN = 24;
  // The dialogs that grow: the overlay added to the page, and the dialog in it.
  var DIALOGS = [
    { overlay: 'grader-overlay', dialog: '.grader-dialog' },
    // The Help panel's video viewer grows from the poster (teacher/ui.js, openHelpVideo).
    { overlay: 'help-video-overlay', dialog: '.help-video-card' },
  ];

  /** @type {{ rect: DOMRect, at: number } | null} */
  var last = null;

  /** @returns {boolean} */
  function motionOK() {
    if (!window.matchMedia) return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !window.matchMedia('print').matches;
  }

  // The glide is decoration: if the page's animation clock stalls, the card goes
  // and the dialog shows once this much longer than the glide has passed.
  var MARGIN = 80;
  // A clock that is moving is waited for this many times at most.
  var MAX_WAITS = 8;

  /** The safety net: a clock that does not advance never fires finish, so the card is taken off after the
   * glide's time and a look again. Judged by the clock, not the wall: a page busy drawing the dialog (no frame
   * for half a second on a slow laptop) is only slow, and its glide plays when frames resume. Timed by the
   * wall alone, the card showed for one frame at the cell and went (issue #2090).
   * @param {() => boolean} ended @param {() => void} done @returns {() => void} the net taken down */
  function net(ended, done) {
    var timer = 0;
    var waits = 0;
    var t0 = document.timeline.currentTime;
    /** @param {boolean} confirm */
    function check(confirm) {
      if (ended()) return;
      var now = document.timeline.currentTime;
      if (now !== t0 && waits++ < MAX_WAITS) {
        t0 = now;
        timer = window.setTimeout(check, MS + MARGIN, false);
      } else if (now === t0 && !confirm) timer = window.setTimeout(check, MARGIN, true);
      else done();
    }
    timer = window.setTimeout(check, MS + MARGIN, false);
    return function () {
      clearTimeout(timer);
    };
  }

  /** A usable animation clock and a visible page; otherwise no glide.
   * @returns {boolean} */
  function clockOK() {
    if (document.visibilityState !== 'visible') return false;
    var t = document.timeline;
    return !!t && typeof t.currentTime === 'number' && isFinite(t.currentTime);
  }

  /** The box of what was pressed: the element, or the nearest one around it
   * big enough to be the cell, row or button itself.
   * @param {any} el @returns {DOMRect | null} */
  function boxOf(el) {
    var node = el instanceof Element ? el : null;
    while (node && node !== document.body) {
      var r = node.getBoundingClientRect();
      if (r.width >= MIN && r.height >= MIN) return r;
      node = node.parentElement;
    }
    return null;
  }

  /** Notes the box of what was pressed, read now, before anything redraws.
   * @param {any} el */
  function note(el) {
    // A press inside an open dialog (the grader's next piece) opens it again in place: no glide.
    var inDialog =
      el instanceof Element &&
      DIALOGS.some(function (d) {
        return !!el.closest('.' + d.overlay);
      });
    var rect = inDialog ? null : boxOf(el);
    last = rect ? { rect: rect, at: Date.now() } : null;
  }

  /** The dialog grows from rect to its own place. The dialog itself never
   * moves: it is drawn in its place and working at once, held out of sight for
   * the glide, while a plain card with its colour, corners and shadow grows
   * from rect to it and takes no clicks. A click in that moment lands on the
   * dialog's own button where it will be seen. At the end the card goes and the
   * dialog is there, with no fade.
   * @param {Element | null} el @param {DOMRect | null} rect
   * @returns {Animation | null} the card's glide */
  function run(el, rect) {
    if (!el || !rect || typeof el.animate !== 'function' || !motionOK() || !clockOK()) return null;
    var to = el.getBoundingClientRect();
    if (!to.width || !to.height) return null;
    var look = getComputedStyle(el);
    var card = document.createElement('div');
    card.className = 'open-glide-card';
    card.setAttribute('aria-hidden', 'true');
    var st = card.style;
    st.position = 'fixed';
    st.left = to.left + 'px';
    st.top = to.top + 'px';
    st.width = to.width + 'px';
    st.height = to.height + 'px';
    st.background = look.backgroundColor;
    st.borderRadius = look.borderRadius;
    st.boxShadow = look.boxShadow;
    st.pointerEvents = 'none';
    st.zIndex = String((parseInt(getComputedStyle(el.parentElement || el).zIndex, 10) || 0) + 1);
    st.transformOrigin = '0 0';
    document.body.appendChild(card);
    var sx = Math.max(0.05, rect.width / to.width);
    var sy = Math.max(0.05, rect.height / to.height);
    var dx = rect.left - to.left;
    var dy = rect.top - to.top;
    var glide = card.animate(
      [{ transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + sx + ', ' + sy + ')' }, { transform: 'none' }],
      { duration: MS, easing: EASE },
    );
    var hold = el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: MS });
    /** @type {(() => void) | null} */
    var stop = null;
    var ended = false;
    function done() {
      if (ended) return;
      ended = true;
      if (stop) stop();
      card.remove();
      // Finished, not cancelled: code that waits on the page's animations sees it end, not fail.
      if (hold.playState !== 'finished') hold.finish();
    }
    glide.onfinish = done;
    glide.oncancel = done;
    // The dialog's and overlay's own CSS animations are finished the same way by shared/motion-safety.js.
    stop = net(function () {
      return ended;
    }, done);
    return glide;
  }

  /** A node added to the page: a dialog in DIALOGS glides from the last press, once.
   * @param {Node} node */
  function added(node) {
    if (!(node instanceof Element)) return;
    var kind = DIALOGS.filter(function (d) {
      return node.classList.contains(d.overlay);
    })[0];
    if (!kind) return;
    var press = last;
    last = null;
    if (press && Date.now() - press.at <= PRESS_MS) run(node.querySelector(kind.dialog), press.rect);
  }

  function watch() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        r.addedNodes.forEach(added);
      });
    }).observe(document.body, { childList: true });
  }

  document.addEventListener(
    'pointerdown',
    function (e) {
      note(e.target);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    function (e) {
      if (e.key === 'Enter' || e.key === ' ') note(e.target);
    },
    true,
  );
  // Loaded in the page's head, before there is a body to watch.
  if (document.body) watch();
  else document.addEventListener('DOMContentLoaded', watch);

  return { run: run, boxOf: boxOf, MS: MS };
})();

window.OpenGlide = OpenGlide; // bridge until the classic files that read it import it
