// @ts-check
/* motion-safety.js — decoration must never hide a working screen.

   A dialog, sheet, menu or toast often enters with an animation that starts
   at opacity 0 or off to one side. If the page's animation clock does not
   advance (seen in an embedded browser view: the page is visible, scripts and
   timers run, the clock does not), the animation never moves and the screen
   stays invisible. No animation event fires then either, so nothing in the
   animation can be trusted to end it.

   This file ends it from outside. Every finite animation that starts (a CSS
   animation or transition found after the page changes, or any Element.animate call) gets
   one plain timer: its own remaining time, read from the animation, plus a
   small margin. When the timer fires and the animation has not finished and
   the clock has not moved since it was seen, the animation is finished
   (Animation.finish), so the element lands exactly where the animation would
   have left it. A clock that is moving is left alone, however slow the page
   (the timer waits again); a paused animation and an endless animation are
   never touched. Reduce Motion turns slides into fades, and a fade from
   opacity 0 can hide a screen as a slide can, so it is watched like any other.
   Nothing here throws. CSS transitions count
   too: a phone sheet that slides up by a transition is held off screen the
   same way.

   The scan runs at most once every SCAN_MS after the page changes, and does
   one document.getAnimations() call, so a page that adds thousands of rows
   pays for one call, not one per row. */
window.MotionSafety = (function () {
  'use strict';

  // After an animation should have ended, how much longer before it is checked.
  var MARGIN = 80;
  // The clock is looked at twice, this far apart, before an animation is finished.
  var CONFIRM = 80;
  // After the page changes, how long before the new animations are looked for.
  var SCAN_MS = 30;
  // A slow page waits again at most this many times.
  var MAX_WAITS = 8;

  var seen = new WeakSet();
  var queued = false;
  var stats = { watched: 0, finished: 0 };

  /** @returns {boolean} */
  function reduced() {
    try {
      return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  /** What stands in for a glide under Reduce Motion: the part that would have moved fades up where it is
   * (150 ms, --motion-fast on --motion-ease; docs/design.md, "Motion"). @param {Element | null} el */
  function fade(el) {
    try {
      if (el && typeof el.animate === 'function')
        el.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 150, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    } catch (e) {
      /* decoration: never throws */
    }
  }

  /** Milliseconds from now until the animation ends by itself, or -1 for never.
   * @param {Animation} a @returns {number} */
  function remaining(a) {
    var fx = a.effect;
    var state = /** @type {string} */ (a.playState);
    if (!fx || (state !== 'running' && state !== 'pending')) return -1;
    var end = fx.getComputedTiming().endTime;
    var rate = a.playbackRate;
    if (typeof end !== 'number' || !isFinite(end) || !(rate > 0)) return -1;
    var at = typeof a.currentTime === 'number' ? a.currentTime : 0;
    return Math.max(0, (end - at) / rate);
  }

  /** The clock now: a number, or null when there is none.
   * @returns {number | null} */
  function clock() {
    var t = document.timeline && document.timeline.currentTime;
    return typeof t === 'number' ? t : null;
  }

  /** @param {Animation} a @param {number} t0 the clock when last looked at
   * @param {number} waits @param {boolean} confirm */
  function check(a, t0, waits, confirm) {
    try {
      var left = remaining(a);
      if (left < 0) return;
      var now = clock();
      if (now !== t0 && waits < MAX_WAITS) {
        // The clock moves: the page is only slow. Wait for it to finish by itself.
        setTimeout(check, left + MARGIN, a, now, waits + 1, false);
      } else if (!confirm) {
        // Looks stalled: look once more before ending anything.
        setTimeout(check, CONFIRM, a, now, waits, true);
      } else {
        a.finish();
        stats.finished++;
      }
    } catch (e) {
      /* decoration: never throws */
    }
  }

  /** @param {Animation} a */
  function watch(a) {
    try {
      if (seen.has(a)) return;
      seen.add(a);
      var left = remaining(a);
      if (left < 0) return;
      stats.watched++;
      setTimeout(check, left + MARGIN, a, clock(), 0, false);
    } catch (e) {
      /* decoration: never throws */
    }
  }

  /** Every animation in the page not seen before. */
  function scan() {
    queued = false;
    try {
      document.getAnimations().forEach(watch);
    } catch (e) {
      /* decoration: never throws */
    }
  }

  function changed() {
    if (queued) return;
    queued = true;
    setTimeout(scan, SCAN_MS);
  }

  // Animations a script starts are known the moment they start.
  var proto = /** @type {any} */ (window.Element && Element.prototype);
  var animate = proto && proto.animate;
  if (typeof animate === 'function') {
    proto.animate = function () {
      var a = animate.apply(this, arguments);
      watch(a);
      return a;
    };
  }

  // CSS animations and transitions start when something is added to the page or an attribute changes.
  function observe() {
    if (typeof MutationObserver !== 'function' || !document.documentElement) return;
    new MutationObserver(changed).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden', 'open', 'style'],
    });
    changed();
  }
  observe();
  document.addEventListener('DOMContentLoaded', changed);

  return {
    scan: scan,
    reduced: reduced,
    fade: fade,
    get watched() {
      return stats.watched;
    },
    /** How many animations the net finished: zero when every animation ended by itself. */
    get finished() {
      return stats.finished;
    },
  };
})();
