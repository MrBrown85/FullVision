// @ts-check
/* tab-slide.js — a tap on another tab slides the page sideways, the way the
   tab lies in the bar, as the student page does (s/motion.js; Colin, Dec 4
   2026: "like instagram or snapchat"). Only on a tap: a sideways swipe
   already means the next student on the Students card and in the grader.

   The top bar stays still when both tabs show it (the student page's header
   does). What moves are copies, drawn over the page in a closed shadow root
   (as s/motion-ghost.js does), inert, out of reach of screen readers, taps,
   the page's scripts and tests, and removed when the move ends: the page leaving
   goes out one side while the new page comes in the other. The new page is
   the real one under them from the first frame, in its own place, so a tap
   or a measure never waits on the move. With Reduce Motion the page leaving
   fades out over 150 ms. shell.js calls take() before it draws the new tab
   and play() after. */
export const MTabSlide = (function () {
  'use strict';

  const ORDER = ['students', 'observe', 'grade', 'bulletins'];
  const MS = 280; // as the student page's tab (s/motion.js TAB_MS)
  const FADE_MS = 150; // Reduce Motion: --motion-fast
  const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease
  /** @type {HTMLElement | null} */
  let running = null;
  /** @type {HTMLElement | null} */
  let host = null;
  /** @type {HTMLElement | null} */
  let stage = null;

  /* The host, after the page's own content, with copies of the page's stylesheets in its closed shadow root (they
     load once). The copies sit in a <body class="mobile-mode"> of their own there, so the phone's selectors match;
     it paints nothing and takes no room. */
  function ensureHost() {
    if (!host) {
      if (!document.body || typeof document.body.attachShadow !== 'function') return null;
      host = document.createElement('div');
      host.className = 'm-tab-host';
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('inert', '');
      const shadow = host.attachShadow({ mode: 'closed' });
      document.querySelectorAll('link[rel="stylesheet"]').forEach(function (l) {
        shadow.appendChild(l.cloneNode(false));
      });
      stage = document.createElement('body');
      stage.style.cssText = 'margin:0;padding:0;height:0;overflow:visible;background:transparent;pointer-events:none';
      shadow.appendChild(stage);
      document.body.appendChild(host);
    }
    /** @type {HTMLElement} */ (stage).className = document.body.className;
    return stage;
  }

  // Reduce Motion, read when a move starts (the list follows the setting).
  const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function calm() {
    return !!reduced && reduced.matches;
  }
  function canMove() {
    try {
      return typeof Element.prototype.animate === 'function' && document.visibilityState !== 'hidden';
    } catch (e) {
      return false;
    }
  }

  /** The screen showing on the stack: the last one not hidden. @param {HTMLElement} stack */
  function topScreen(stack) {
    const all = stack.querySelectorAll(':scope > .m-screen');
    for (let i = all.length - 1; i >= 0; i--) {
      const s = /** @type {HTMLElement} */ (all[i]);
      if (s.style.display !== 'none' && !s.classList.contains('m-screen-hidden')) return s;
    }
    return null;
  }

  /** A still copy of `el`, ids and all: the copies live in the closed shadow root, where no getElementById
   * reaches, and the page's rules that name an id must match them too. Without its ids the Bulletins copy lost
   * #m-bulletin-head's place at the bottom, and Post a Photo and Write a Bulletin slid in at the top before the feed
   * had loaded (Colin, Dec 6 2026: "when i open bulletins page before they load the buttons are at the top.
   * jarring"). @param {HTMLElement} el @returns {HTMLElement} */
  function still(el) {
    return /** @type {HTMLElement} */ (el.cloneNode(true));
  }
  /** The fixed parts of a copy (Observe's + button) keep their place on screen. In a moving copy, fixed measures from
   * the copy, not the screen, so the button sat low in the tab bar until the move ended and then jumped up (Colin,
   * Dec 6 2026: it "starts clipped into the bottom menu bar then jumps above it"). @param {HTMLElement} from
   * @param {HTMLElement} copy */
  function pinFixed(from, copy) {
    const at = from.getBoundingClientRect();
    const a = from.querySelectorAll('*');
    const b = copy.querySelectorAll('*');
    for (let i = 0; i < a.length && i < b.length; i++) {
      if (getComputedStyle(a[i]).position !== 'fixed') continue;
      const r = a[i].getBoundingClientRect();
      const s = /** @type {HTMLElement} */ (b[i]).style;
      s.position = 'absolute';
      s.top = r.top - at.top + 'px';
      s.left = r.left - at.left + 'px';
      s.right = s.bottom = 'auto';
    }
  }

  /** Put the copies' scroll where the page's was. @param {HTMLElement} from @param {HTMLElement} to */
  function keepScroll(from, to) {
    const a = from.querySelectorAll('*');
    const b = to.querySelectorAll('*');
    for (let i = 0; i < a.length && i < b.length; i++) {
      if (a[i].scrollTop) b[i].scrollTop = a[i].scrollTop;
      if (a[i].scrollLeft) b[i].scrollLeft = a[i].scrollLeft;
    }
    if (from.scrollTop) to.scrollTop = from.scrollTop;
  }

  // The phone page loads with the host, so its stylesheets are ready by the first tap.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureHost);
  else ensureHost();

  /** Before the new tab is drawn: a copy of the page now showing. null when nothing moves.
   * @param {string} fromTab @param {string} toTab */
  function take(fromTab, toTab) {
    finish();
    const a = ORDER.indexOf(fromTab);
    const b = ORDER.indexOf(toTab);
    if (a < 0 || b < 0 || a === b || !canMove()) return null;
    const stack = /** @type {HTMLElement | null} */ (document.getElementById('m-nav-stack'));
    const screen = stack && topScreen(stack);
    if (!stack || !screen) return null;
    const tabBar = !!screen.querySelector(':scope > .m-tabbar');
    const copy = still(screen);
    copy.classList.add('m-tab-ghost');
    pinFixed(screen, copy);
    return { dir: b > a ? 1 : -1, copy: copy, tabBar: tabBar, from: screen };
  }

  /** After the new tab is drawn (and put back where it was left): the move. @param {any} m */
  function play(m) {
    if (!m) return;
    const stack = /** @type {HTMLElement | null} */ (document.getElementById('m-nav-stack'));
    const screen = stack && topScreen(stack);
    if (!stack || !screen) return;
    const r = stack.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'm-tab-ghosts';
    box.setAttribute('aria-hidden', 'true');
    box.inert = true;
    box.style.cssText = 'top:' + r.top + 'px;left:' + r.left + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    // Both tabs show the top bar: it stays still, over the pages that move.
    const keepBar = m.tabBar && !!screen.querySelector(':scope > .m-tabbar');
    const leaving = m.copy;
    if (keepBar) hideBar(leaving);
    box.appendChild(leaving);
    const coming = calm() ? null : still(screen);
    if (coming) pinFixed(screen, coming);
    const anims = moves(box, leaving, coming, keepBar ? screen : null, m.dir * r.width);
    const into = ensureHost();
    if (!into) return;
    into.appendChild(box);
    // The copies' scroll is set once they are in the page.
    keepScroll(m.from, leaving);
    if (coming) keepScroll(screen, coming);
    running = box;
    let left = anims.length;
    anims.forEach(function (a) {
      a.onfinish = a.oncancel = function () {
        if (--left <= 0 && running === box) finish();
      };
    });
    // If the page's clock stalls, the copies still go.
    setTimeout(function () {
      if (running === box) finish();
    }, MS + 200);
  }

  /**
   * The copies' moves: the page leaving goes out one side and the copy of the page coming comes in the other, under
   * a still copy of the top bar when both have it (`barOf`). With Reduce Motion (no `coming`) the page leaving fades.
   * @param {HTMLElement} box @param {HTMLElement} leaving @param {HTMLElement | null} coming
   * @param {HTMLElement | null} barOf @param {number} dx @returns {Animation[]}
   */
  function moves(box, leaving, coming, barOf, dx) {
    if (!coming) return [leaving.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })];
    coming.classList.add('m-tab-ghost');
    if (barOf) hideBar(coming);
    box.appendChild(coming);
    if (barOf) {
      const bar = still(/** @type {HTMLElement} */ (barOf.querySelector(':scope > .m-tabbar')));
      bar.classList.add('m-tab-ghost-bar');
      box.appendChild(bar);
    }
    const o = { duration: MS, easing: EASE, fill: /** @type {FillMode} */ ('forwards') };
    return [
      leaving.animate([{ transform: 'none' }, { transform: 'translateX(' + -dx + 'px)' }], o),
      coming.animate([{ transform: 'translateX(' + dx + 'px)' }, { transform: 'none' }], o),
    ];
  }

  /** The copy keeps its bar's room but draws no bar. @param {HTMLElement} layer */
  function hideBar(layer) {
    const nav = /** @type {HTMLElement | null} */ (layer.querySelector(':scope > .m-nav-bar'));
    if (nav) nav.style.visibility = 'hidden';
  }

  // Any move still playing ends at once (another tab tapped mid-move).
  function finish() {
    if (running && running.parentNode) running.parentNode.removeChild(running);
    running = null;
  }

  return { take: take, play: play, finish: finish };
})();

window.MTabSlide = MTabSlide; // bridge until the classic files that read it import it
