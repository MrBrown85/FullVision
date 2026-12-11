// @ts-check
/* seg-glide.js — every slider's lit pill glides to its new place.

   A slider is a row of buttons with one lit: the desktop's .seg-btn (the top
   tabs among them), the phone's .m-seg-btn, the Work Wall's .ww-seg-btn, the
   student preview's .ps-seg-btn, Add Work's .awc-seg-btn and .awc-choice,
   the Sentences sheet's parts (.qn-browse-tab), the rubric's scope
   (.rb-scope-btn), and the student page's tabs on a Chromebook and its
   To Do and Coming Up (.sp-tab, .sp-segment), and the teacher phone's tab
   bar (.m-tab-item) (KINDS). Also (Colin, Dec 6 2026: "make sure all the
   sliders have the same animations"): Work Together's choices
   (.team-seg-btn), the quiz maker's (.qz-seg-btn), a group recording's
   (.sp-rec-seg-b), the writing and Word tabs (.sp-wr-tab, .sp-wd-tab), a
   questionnaire's one-of-three answers (.sp-seg-btn) and the phone grader's
   row of a student's work (.m-work-tab). The tabs along the
   bottom of the student's phone glide too, but s/motion.js plays that, in
   step with the page, since a swipe turns the tab as well (SKIP). When the lit
   button changes, a copy of its pill slides from the old place to the new
   one in 220 ms, the way the top tabs do (router.js), then the real pill is
   back. Nothing waits on it: the change itself has already happened.

   run(track, from, to) is the glide itself; segSelect (teacher/ui.js) and the
   router call it. Most sliders draw their whole bar again on a click, so a
   watcher here notes the lit pill on each click or key in a slider and, on
   the next frames before they are painted, finds the bar again (the same
   one, or the one drawn in its place) and glides it if the lit one moved.
   No glide with reduced motion, in print, or when one is already running. */
export const SegGlide = (function () {
  'use strict';

  var MS = 220;
  // The slider buttons, by the class each kind uses.
  var KINDS = [
    'seg-btn',
    'm-seg-btn',
    'ww-seg-btn',
    'ps-seg-btn',
    'awc-seg-btn',
    'awc-choice',
    'qn-browse-tab',
    'rb-scope-btn',
    'sp-tab',
    'sp-segment',
    'm-tab-item',
    'team-seg-btn',
    'qz-seg-btn',
    'sp-rec-seg-b',
    'sp-wr-tab',
    'sp-wd-tab',
    'sp-seg-btn',
    'm-work-tab',
  ];
  const SKIP = '.sp-tabs-bottom';
  var BTN = KINDS.map(function (k) {
    return '.' + k;
  }).join(', ');
  var LIT =
    '.active, .is-on, .is-active, .m-seg-active, .tb-seg-active, [aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current="page"]';

  /** @returns {boolean} */
  function motionOK() {
    if (!window.matchMedia) return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !window.matchMedia('print').matches;
  }

  /** A slider's buttons: the direct children that are slider buttons.
   * @param {Element} track @returns {HTMLElement[]} */
  function _buttons(track) {
    return Array.prototype.filter.call(track.children, function (/** @type {Element} */ c) {
      return c.matches(BTN);
    });
  }

  /** The lit button of a slider, or null. @param {Element} track @returns {HTMLElement | null} */
  function lit(track) {
    var on = _buttons(track).filter(function (b) {
      return b.matches(LIT);
    });
    return on.length === 1 ? on[0] : null;
  }

  /** The slider a button sits in, or null. @param {any} el @returns {HTMLElement | null} */
  function trackOf(el) {
    var btn = el && el.closest ? el.closest(BTN) : null;
    var track = btn && btn.parentElement;
    return track && !track.matches(SKIP) && _buttons(track).length > 1 ? track : null;
  }

  /** Puts the real pills back without letting a fade run on them.
   * @param {HTMLElement} track */
  function _settle(track) {
    var btns = _buttons(track);
    btns.forEach(function (b) {
      b.style.transition = 'none';
    });
    track.classList.remove('seg-gliding');
    void track.offsetWidth;
    btns.forEach(function (b) {
      b.style.transition = '';
    });
  }

  /** While the copy slides, no button's own fade runs on its colour, background or shadow: the pill left behind
   * would fade out under the copy, and the new lit one would read as clear at the start of its fade-in, so the copy
   * took that clear colour and nothing showed slide, then the pill popped in at the end (Colin, Dec 6 2026: "they
   * both slide and flash"). Its other moves (a press's dip) keep theirs. _settle gives the buttons their own back.
   * @param {HTMLElement} b */
  function _still(b) {
    const cs = getComputedStyle(b);
    const at = (/** @type {string} */ list, /** @type {number} */ i) => {
      const all = list.split(/,(?![^(]*\))/);
      return all[i % all.length].trim();
    };
    const keep = cs.transitionProperty
      .split(',')
      .map((p, i) => [
        p.trim(),
        at(cs.transitionDuration, i),
        at(cs.transitionTimingFunction, i),
        at(cs.transitionDelay, i),
      ])
      .filter(t => !/^(all|color|background|background-color|box-shadow)$/.test(t[0]));
    b.style.transition = keep.length ? keep.map(t => t.join(' ')).join(', ') : 'none';
  }

  /** The lit button's own look, once every button in the slider is still (_still): its colours as they end, not as a
   * fade begins. @param {HTMLElement} track @param {HTMLElement} on */
  function _litStyle(track, on) {
    _buttons(track).forEach(_still);
    return getComputedStyle(on);
  }

  /** Where the copy of the pill goes, in the track's own pixels. The rects are the window's, which are bigger than
   * the track's when the page is zoomed (the student page's Text Size, s/student.css): at Large the copy slid 15
   * percent too far and ran past a 320 px phone's edge (issue 2587). The zoom is the browser's own where it says
   * (currentCSSZoom; offsetWidth is rounded to a whole pixel), else the rect's width over the track's.
   * @param {HTMLElement} track @param {DOMRect} box @param {{ left: number, width: number }} from @param {DOMRect} to */
  function _place(track, box, from, to) {
    const own = /** @type {any} */ (track).currentCSSZoom;
    const z = typeof own === 'number' && own > 0 ? own : (track.offsetWidth && box.width / track.offsetWidth) || 1;
    const x = (/** @type {number} */ left) => (left - box.left) / z - track.clientLeft + track.scrollLeft;
    return {
      top: (to.top - box.top) / z - track.clientTop + track.scrollTop,
      height: to.height / z,
      width: to.width / z,
      fromX: x(from.left),
      toX: x(to.left),
    };
  }

  /** The lit pill slides from `from` to `to` (rects in the window).
   * @param {HTMLElement} track @param {{ left: number, width: number }} from
   * @param {DOMRect} to @param {number} [ms] */
  function run(track, from, to, ms) {
    if (!track.animate || !from.width || !to.width || !motionOK()) return;
    var on = lit(track);
    if (!on) return;
    var t = /** @type {any} */ (track);
    if (t._fvGlide) t._fvGlide.remove();
    var cs = _litStyle(track, on);
    const at = _place(track, track.getBoundingClientRect(), from, to);
    var glide = document.createElement('span');
    glide.className = 'seg-glide';
    glide.setAttribute('aria-hidden', 'true');
    glide.style.cssText =
      'top:' +
      at.top +
      'px;height:' +
      at.height +
      'px;left:0;width:' +
      at.width +
      'px;background:' +
      cs.backgroundColor +
      ';border-radius:' +
      cs.borderRadius +
      ';box-shadow:' +
      cs.boxShadow +
      ';';
    var placed = getComputedStyle(track).position === 'static';
    if (placed) track.style.position = 'relative';
    t._fvGlide = glide;
    track.classList.add('seg-gliding');
    track.appendChild(glide);
    var done = function () {
      glide.remove();
      if (t._fvGlide !== glide) return;
      t._fvGlide = null;
      if (placed) track.style.position = '';
      _settle(track);
    };
    var anim = glide.animate(
      [
        { transform: 'translateX(' + at.fromX + 'px) scaleX(' + from.width / to.width + ')' },
        { transform: 'translateX(' + at.toX + 'px) scaleX(1)' },
      ],
      { duration: ms || MS, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' },
    );
    anim.onfinish = done;
    anim.oncancel = done;
    // The safety timer counts from the glide's start: on a slow computer a
    // page's draw can hold the start back longer than the glide lasts.
    anim.ready.then(function () {
      setTimeout(done, (ms || MS) + 250);
    }, done);
  }

  /* ── The watcher ───────────────────────────────────────── */
  /** What a click or key in a slider found, until the lit pill is seen again.
   * @type {{ track: HTMLElement, names: string, at: DOMRect, from: DOMRect, btn: string, tries: number } | null} */
  var _was = null;

  /** @param {Element} track */
  function _names(track) {
    return _buttons(track)
      .map(function (b) {
        const id = b.getAttribute('data-val') || b.getAttribute('data-href');
        return (id || b.getAttribute('data-tab') || b.getAttribute('data-segment') || b.textContent || '').trim();
      })
      .join('|');
  }

  /** The slider to look at now: the same one, or the one drawn in its place
   * (the same buttons; the nearest to where it was when there are more).
   * @param {NonNullable<typeof _was>} w @returns {HTMLElement | null} */
  function _find(w) {
    if (w.track.isConnected) return w.track;
    /** @type {HTMLElement[]} */
    var same = [];
    document.querySelectorAll(w.btn).forEach(function (b) {
      var track = b.parentElement;
      if (track && !track.matches(SKIP) && same.indexOf(track) < 0 && lit(track) === b && _names(track) === w.names)
        same.push(track);
    });
    if (same.length < 2) return same[0] || null;
    var gap = function (/** @type {HTMLElement} */ t) {
      var r = t.getBoundingClientRect();
      return Math.abs(r.left - w.at.left) + Math.abs(r.top - w.at.top);
    };
    same.sort(function (a, b) {
      return gap(a) - gap(b);
    });
    return same[0];
  }

  function _check() {
    var w = _was;
    if (!w) return;
    var track = _find(w);
    var on = track && lit(track);
    var t = /** @type {any} */ (track);
    if (track && t._fvGlide) {
      _was = null;
      return;
    }
    if (on && track) {
      var to = on.getBoundingClientRect();
      var box = track.getBoundingClientRect();
      // Measured from the bar, so a bar drawn a little to one side still glides true.
      var moved = Math.abs(to.left - box.left - (w.from.left - w.at.left)) > 1 || Math.abs(to.width - w.from.width) > 1;
      if (moved) {
        _was = null;
        run(track, { left: box.left + (w.from.left - w.at.left), width: w.from.width }, to);
        return;
      }
    }
    if (--w.tries <= 0) _was = null;
  }

  /** @param {Event} e */
  function _note(e) {
    if (!motionOK()) return;
    if (e.type === 'keydown') {
      var k = /** @type {KeyboardEvent} */ (e).key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].indexOf(k) < 0) return;
    }
    var track = trackOf(e.target);
    var on = track && lit(track);
    if (!track || !on || /** @type {any} */ (track)._fvGlide) return;
    var litBtn = on;
    var btn = KINDS.filter(function (k) {
      return litBtn.classList.contains(k);
    })[0];
    _was = {
      track: track,
      names: _names(track),
      at: track.getBoundingClientRect(),
      from: on.getBoundingClientRect(),
      btn: '.' + (btn || 'seg-btn'),
      tries: 4,
    };
    _watch();
  }

  // Looked at on the next frames, before they are painted: after the event's
  // own work, and a bar drawn a frame or two later.
  function _watch() {
    var w = _was;
    var frame = function () {
      if (_was !== w) return;
      _check();
      if (_was === w) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', _note, true);
    document.addEventListener('keydown', _note, true);
  }

  return { run: run, lit: lit, trackOf: trackOf, motionOK: motionOK, MS: MS };
})();

window.SegGlide = SegGlide; // bridge until the classic files that read it import it
