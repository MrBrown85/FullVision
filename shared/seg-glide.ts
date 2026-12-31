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

  /** A track with the pill sliding in it. */
  type GlideTrack = HTMLElement & { _fvGlide?: HTMLElement | null };

  const MS = 220;
  // The slider buttons, by the class each kind uses.
  const KINDS = [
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
  const BTN = KINDS.map(function (k) {
    return '.' + k;
  }).join(', ');
  const LIT =
    '.active, .is-on, .is-active, .m-seg-active, .tb-seg-active, [aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current="page"]';

  function motionOK(): boolean {
    if (!window.matchMedia) return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !window.matchMedia('print').matches;
  }

  /** A slider's buttons: the direct children that are slider buttons.
   **/
  function _buttons(track: Element): HTMLElement[] {
    return Array.prototype.filter.call(track.children, function (c: Element) {
      return c.matches(BTN);
    });
  }

  /**
   * The lit button of a slider, or null.
   **/
  function lit(track: Element): HTMLElement | null {
    const on = _buttons(track).filter(function (b) {
      return b.matches(LIT);
    });
    return on.length === 1 ? on[0] : null;
  }

  /**
   * The slider a button sits in, or null.
   **/
  function trackOf(el: Element | null | undefined): HTMLElement | null {
    const btn = el && el.closest ? el.closest(BTN) : null;
    const track = btn && btn.parentElement;
    return track && !track.matches(SKIP) && _buttons(track).length > 1 ? track : null;
  }

  /** Puts the real pills back without letting a fade run on them.
   **/
  function _settle(track: HTMLElement) {
    const btns = _buttons(track);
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
   **/
  function _still(b: HTMLElement) {
    const cs = getComputedStyle(b);
    const at = (list: string, i: number) => {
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
   * fade begins.*/
  function _litStyle(track: HTMLElement, on: HTMLElement) {
    _buttons(track).forEach(_still);
    return getComputedStyle(on);
  }

  /** Where the copy of the pill goes, in the track's own pixels. The rects are the window's, which are bigger than
   * the track's when the page is zoomed (the student page's Text Size, s/student.css): at Large the copy slid 15
   * percent too far and ran past a 320 px phone's edge (issue 2587). The zoom is the browser's own where it says
   * (currentCSSZoom; offsetWidth is rounded to a whole pixel), else the rect's width over the track's.
   **/
  function _place(track: HTMLElement, box: DOMRect, from: { left: number; width: number }, to: DOMRect) {
    const own = (track as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom;
    const z = typeof own === 'number' && own > 0 ? own : (track.offsetWidth && box.width / track.offsetWidth) || 1;
    const x = (left: number) => (left - box.left) / z - track.clientLeft + track.scrollLeft;
    return {
      top: (to.top - box.top) / z - track.clientTop + track.scrollTop,
      height: to.height / z,
      width: to.width / z,
      fromX: x(from.left),
      toX: x(to.left),
    };
  }

  /** The lit pill slides from `from` to `to` (rects in the window).
   * */
  function run(track: HTMLElement, from: { left: number; width: number }, to: DOMRect, ms?: number) {
    if (!track.animate || !from.width || !to.width || !motionOK()) return;
    const on = lit(track);
    if (!on) return;
    const t = track as GlideTrack;
    if (t._fvGlide) t._fvGlide.remove();
    const cs = _litStyle(track, on);
    const at = _place(track, track.getBoundingClientRect(), from, to);
    const glide = document.createElement('span');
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
    const placed = getComputedStyle(track).position === 'static';
    if (placed) track.style.position = 'relative';
    t._fvGlide = glide;
    track.classList.add('seg-gliding');
    track.appendChild(glide);
    const done = function () {
      glide.remove();
      if (t._fvGlide !== glide) return;
      t._fvGlide = null;
      if (placed) track.style.position = '';
      _settle(track);
    };
    const anim = glide.animate(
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
   **/
  let _was: { track: HTMLElement; names: string; at: DOMRect; from: DOMRect; btn: string; tries: number } | null = null;

  function _names(track: Element) {
    return _buttons(track)
      .map(function (b) {
        const id = b.getAttribute('data-val') || b.getAttribute('data-href');
        return (id || b.getAttribute('data-tab') || b.getAttribute('data-segment') || b.textContent || '').trim();
      })
      .join('|');
  }

  /** The slider to look at now: the same one, or the one drawn in its place
   * (the same buttons; the nearest to where it was when there are more).
   **/
  function _find(w: NonNullable<typeof _was>): HTMLElement | null {
    if (w.track.isConnected) return w.track;
    const same: HTMLElement[] = [];
    document.querySelectorAll(w.btn).forEach(function (b) {
      const track = b.parentElement;
      if (track && !track.matches(SKIP) && same.indexOf(track) < 0 && lit(track) === b && _names(track) === w.names)
        same.push(track);
    });
    if (same.length < 2) return same[0] || null;
    const gap = function (t: HTMLElement) {
      const r = t.getBoundingClientRect();
      return Math.abs(r.left - w.at.left) + Math.abs(r.top - w.at.top);
    };
    same.sort(function (a, b) {
      return gap(a) - gap(b);
    });
    return same[0];
  }

  function _check() {
    const w = _was;
    if (!w) return;
    const track = _find(w);
    const on = track && lit(track);
    const t = track as GlideTrack | null;
    if (track && t!._fvGlide) {
      _was = null;
      return;
    }
    if (on && track) {
      const to = on.getBoundingClientRect();
      const box = track.getBoundingClientRect();
      // Measured from the bar, so a bar drawn a little to one side still glides true.
      const moved =
        Math.abs(to.left - box.left - (w.from.left - w.at.left)) > 1 || Math.abs(to.width - w.from.width) > 1;
      if (moved) {
        _was = null;
        run(track, { left: box.left + (w.from.left - w.at.left), width: w.from.width }, to);
        return;
      }
    }
    if (--w.tries <= 0) _was = null;
  }

  function _note(e: Event) {
    if (!motionOK()) return;
    if (e.type === 'keydown') {
      const k = (e as KeyboardEvent).key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].indexOf(k) < 0) return;
    }
    const track = trackOf(e.target as Element | null);
    const on = track && lit(track);
    if (!track || !on || (track as GlideTrack)._fvGlide) return;
    const litBtn = on;
    const btn = KINDS.filter(function (k) {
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
    const w = _was;
    const frame = function () {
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
