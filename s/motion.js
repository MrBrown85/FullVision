// @ts-check
/* motion.js — the student page moves like the apps students already know
   (Colin, Dec 4 2026: "there needs to be animations on the student app. it's
   really sudden." … "i want slides on the actual screen, like it's a real app
   that they already know how to use … like instagram or snapchat").

   The page draws its whole screen again on every change (s/student.js,
   paint). This file wraps paint and, when what is shown has moved, plays the
   move over the screen already drawn:
     - a tab:      the page slides sideways to the tab's page (280 ms), the
                   way the tab lies in the bar (left or right);
     - a segment:  To Do and Coming Up, the list under the switch slides the
                   same way (280 ms; the lit segment glides, shared/seg-glide.js);
     - a screen opened from a card (Check and Hand In, Write It Here, a quiz,
                   a recording, Your Feedback and the rest): it slides in from
                   the right over the page (220 ms); Back slides it out again;
     - a sheet:    it rises from the bottom and its scrim fades in (220 ms).
   The screen that is leaving is a copy of it (a "ghost"), drawn in a closed
   shadow root over or under the page, inert and hidden from screen readers
   and tests, and removed when the move ends. The new screen is the real one
   from the first frame: it takes taps, focus and typing while it moves, so
   nothing waits on an animation. Each move is an ordinary Element.animate
   (shared/motion-safety.js finishes it if the page's clock stalls). Nothing
   moves with Reduce Motion, in print, or in a hidden tab.

   Which screen is "deeper" is read from the page's state, not from what a
   screen holds: a screen not seen since the list is opened over it, one
   already passed on the way is gone back to (`stack`). s/motion-swipe.js
   moves the page with the finger and hands its place over (`fromDrag`). */
window.StudentMotion = (function () {
  'use strict';

  var TAB_MS = 280;
  var LAYER_MS = 220;
  var SHEET_MS = 220;
  var EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease: no overshoot
  var EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)'; // a screen leaving speeds up as it goes
  // What is open over the list on the Assignments screen (s/student.js, overList), in the order it opens.
  var OVER = ['feedback', 'work', 'handout', 'card', 'bulletinFile'];
  // Card and sign-in screens: they change in place.
  var STILL = /^(card|loading$|signedout$|message$|notme$|unreached$|$)/;

  var S = /** @type {any} */ (null);
  var root = /** @type {HTMLElement | null} */ (null);
  /** @type {{ screen: string, layer: string, tab: string, segment: string, page: boolean } | null} */
  var last = null;
  /** @type {string[]} */
  var stack = [];
  /** @type {any} */
  var run = null;
  // A swipe let go past the line (s/motion-swipe.js): the slide goes on from where the finger left it.
  var drag = { dx: 0 };
  /** @type {string[]} */
  var sheets = [];

  /** @returns {boolean} */
  function motionOK() {
    try {
      if (!window.matchMedia || typeof Element.prototype.animate !== 'function') return false;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if (window.matchMedia('print').matches) return false;
      return document.visibilityState !== 'hidden';
    } catch (e) {
      return false;
    }
  }

  /** @param {any} s */
  function keyOf(s) {
    var screen = String((s && s.screen) || '');
    var over =
      screen === 'assignments'
        ? OVER.filter(function (k) {
            return !!s[k];
          }).join('+')
        : '';
    return {
      screen: screen,
      layer: screen + (over ? ':' + over : ''),
      tab: String(s.tab || ''),
      segment: String(s.segment || ''),
      page: !STILL.test(screen),
    };
  }

  /** What moved between two screens, and the way back to the list kept up to date.
   * @param {NonNullable<typeof last> | null} a @param {NonNullable<typeof last>} b @returns {string} */
  function kindOf(a, b) {
    if (!b.page) {
      stack = [];
      return '';
    }
    if (!a || !a.page) {
      stack = b.layer === 'assignments' ? ['assignments'] : ['assignments', b.layer];
      return '';
    }
    if (a.layer !== b.layer) {
      var at = stack.indexOf(b.layer);
      if (at >= 0 || b.layer === 'assignments') {
        stack = at >= 0 ? stack.slice(0, at + 1) : ['assignments'];
        return 'back';
      }
      stack.push(b.layer);
      return 'open';
    }
    if (b.layer !== 'assignments') return '';
    if (a.tab !== b.tab) return 'tab';
    return a.segment !== b.segment ? 'segment' : '';
  }

  /* ── The ghost: a copy of what is leaving ──────────────────── */

  var host = /** @type {HTMLElement | null} */ (null);
  var shadow = /** @type {ShadowRoot | null} */ (null);

  // The host lives outside the page's root, so a draw never replaces it; its copies of the page's stylesheets
  // load once, with the page.
  function ensureHost() {
    if (!host) {
      if (!document.body || typeof document.body.attachShadow !== 'function') return false;
      host = document.createElement('div');
      host.className = 'sp-motion-host';
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('inert', '');
      shadow = host.attachShadow({ mode: 'closed' });
      document.body.insertBefore(host, document.body.firstChild);
    }
    var sh = /** @type {ShadowRoot} */ (shadow);
    document.querySelectorAll('link[rel="stylesheet"]').forEach(function (l) {
      var href = l.getAttribute('href') || '';
      if (!sh.querySelector('link[href="' + CSS.escape(href) + '"]')) sh.appendChild(l.cloneNode(false));
    });
    return true;
  }

  /** @param {HTMLElement} el @param {{ left: number, top: number, width: number, height?: number }} r
   * @param {{ left: number, top: number }} pr */
  function place(el, r, pr) {
    var st = el.style;
    st.position = 'absolute';
    st.left = r.left - pr.left + 'px';
    st.top = r.top - pr.top + 'px';
    st.width = r.width + 'px';
    st.height = r.height == null ? 'auto' : r.height + 'px';
    st.margin = '0';
    st.transform = 'none';
    st.animation = 'none';
  }

  /** An ancestor's copy: its classes (for the page's selectors and container queries), nothing painted.
   * @param {Element} a @param {{ left: number, top: number, width: number, height?: number }} r
   * @param {{ left: number, top: number }} pr */
  function frameOf(a, r, pr) {
    var c = /** @type {HTMLElement} */ (a.cloneNode(false));
    place(c, r, pr);
    c.style.cssText += ';background:transparent;border:0;box-shadow:none;overflow:visible;min-height:0;max-width:none';
    return c;
  }

  /** A part's copy keeps where its own boxes were scrolled to (a handout's pages on a card).
   * @param {Element} from @param {Element} to */
  function keepScroll(from, to) {
    var a = from.querySelectorAll('*');
    var b = to.querySelectorAll('*');
    for (var i = 0; i < a.length && i < b.length; i++) {
      if (a[i].scrollLeft || a[i].scrollTop) {
        b[i].scrollLeft = a[i].scrollLeft;
        b[i].scrollTop = a[i].scrollTop;
      }
    }
  }

  /** A stage over the whole window, empty, in the host. @param {boolean} opaque */
  function stage(opaque) {
    var st = document.createElement('div');
    st.style.cssText = 'position:absolute;inset:0;';
    if (opaque) st.style.background = getComputedStyle(document.body).backgroundColor;
    /** @type {ShadowRoot} */ (shadow).appendChild(st);
    return st;
  }

  /** Copies of `parts` (children of one parent in the page), each where it is on screen now.
   * @param {Element[]} parts @param {boolean} opaque @returns {HTMLElement | null} */
  function ghostOf(parts, opaque) {
    if (!parts.length || !root || !ensureHost()) return null;
    var chain = [];
    for (var a = parts[0].parentElement; a && a !== root.parentElement; a = a.parentElement) chain.unshift(a);
    var st = stage(opaque);
    var holder = /** @type {HTMLElement} */ (st);
    var pr = { left: 0, top: 0 };
    chain.forEach(function (anc) {
      var r = anc.getBoundingClientRect();
      var c = frameOf(anc, r, pr);
      holder.appendChild(c);
      holder = c;
      pr = r;
    });
    parts.forEach(function (p) {
      var c = /** @type {HTMLElement} */ (p.cloneNode(true));
      place(c, p.getBoundingClientRect(), pr);
      holder.appendChild(c);
      keepScroll(p, c);
    });
    return st;
  }

  /** @param {string} z */
  function show(z) {
    if (!host) return;
    host.style.zIndex = z;
    host.style.display = 'block';
  }

  /* ── The move ──────────────────────────────────────────────── */

  // The page's lit tab and the new one, by their places in the bar on screen.
  function tabTurn(next) {
    var bars = /** @type {HTMLElement[]} */ (Array.prototype.slice.call(root ? root.querySelectorAll('nav') : []));
    var bar = bars.filter(function (b) {
      return b.querySelector('[data-act="tab"]') && b.offsetParent !== null;
    })[0];
    if (!bar) return 0;
    var ids = Array.prototype.map.call(bar.querySelectorAll('[data-act="tab"]'), function (/** @type {Element} */ b) {
      return b.getAttribute('data-tab');
    });
    var on = bar.querySelector('[data-act="tab"][aria-current="page"]');
    var from = on ? ids.indexOf(on.getAttribute('data-tab')) : -1;
    var to = ids.indexOf(next.tab);
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // The segment switch in `el`, or null: the row of two or more segment buttons.
  /** @param {ParentNode} el @returns {Element | null} */
  function segTrack(el) {
    var b = el.querySelector('[data-act="segment"][aria-pressed]');
    var t = b && b.parentElement;
    return t && t.querySelectorAll(':scope > [data-act="segment"]').length > 1 ? t : null;
  }

  /** @param {any} next */
  function segTurn(next) {
    var t = root && segTrack(root);
    if (!t) return 0;
    var btns = Array.prototype.slice.call(t.querySelectorAll(':scope > [data-act="segment"]'));
    var from = btns.findIndex(function (/** @type {Element} */ b) {
      return b.getAttribute('aria-pressed') === 'true';
    });
    var to = btns.findIndex(function (/** @type {Element} */ b) {
      return b.getAttribute('data-segment') === next.segment;
    });
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // What moves, in a page drawn: the tab's page, the list under the segments, or the whole screen.
  /** @param {string} kind @param {HTMLElement} r @returns {Element[]} */
  function partsOf(kind, r) {
    if (kind === 'tab') {
      var main = r.querySelector('.sp-view > main');
      return main ? [main] : [];
    }
    if (kind === 'segment') {
      var parts = [];
      for (var el = segTrack(r); el && el.nextElementSibling; el = el.nextElementSibling)
        parts.push(el.nextElementSibling);
      return parts;
    }
    return Array.prototype.slice.call(r.children);
  }

  // Before the draw: what is leaving, copied, while it is still on screen.
  function before() {
    var next = keyOf(S);
    var kind = kindOf(last, next);
    last = next;
    if (!kind || !root || !motionOK()) return null;
    var dir = kind === 'tab' ? tabTurn(next) : kind === 'segment' ? segTurn(next) : 1;
    if (!dir) return null;
    end();
    var st = ghostOf(partsOf(kind, root), kind === 'back');
    return st ? { kind: kind, dir: dir, stage: st, dx: drag.dx } : null;
  }

  /** The moves for each kind: the ghost's, and the new parts'. @param {any} m @param {number} w */
  function movesOf(m, w) {
    var x = function (/** @type {number} */ v) {
      return { transform: 'translateX(' + v + 'px)' };
    };
    if (m.kind === 'open')
      return { z: '0', ms: LAYER_MS, ghost: [{ opacity: 1 }, { opacity: 0 }], part: [x(w), { transform: 'none' }] };
    if (m.kind === 'back') return { z: '50', ms: LAYER_MS, ease: EASE_IN, ghost: [x(0), x(w)], part: null };
    var left = 1 - Math.min(Math.abs(m.dx) / w, 0.9);
    return {
      z: '1',
      ms: Math.round(TAB_MS * (m.dx ? Math.max(left, 0.4) : 1)),
      ghost: [x(m.dx), x(-m.dir * w)],
      part: [x(m.dir * w + m.dx), { transform: 'none' }],
    };
  }

  // After the draw: the ghost leaves and the new screen comes, already drawn and working.
  /** @param {any} m */
  function start(m) {
    drag.dx = 0;
    var r = /** @type {HTMLElement} */ (root);
    var parts = partsOf(m.kind, r);
    var box = parts[0] ? parts[0].getBoundingClientRect() : null;
    var w =
      m.kind === 'open' || m.kind === 'back'
        ? window.innerWidth - (box ? Math.max(box.left, 0) : 0)
        : box
          ? box.width
          : 0;
    if (!w) {
      m.stage.remove();
      return;
    }
    var mv = movesOf(m, w);
    var opts = { duration: mv.ms, easing: mv.ease || EASE };
    run = { stage: m.stage, kind: m.kind, mv: mv, opts: opts, anims: [], fixes: [] };
    r.style.overflowX = 'clip';
    show(mv.z);
    var lead = m.stage.animate(mv.ghost, opts);
    run.lead = lead;
    if (mv.part) moveParts(parts);
    var me = run;
    var done = function () {
      if (run === me) end();
    };
    lead.onfinish = done;
    lead.oncancel = done;
    // A safety net counted from the start: a page busy drawing holds the start back.
    lead.ready.then(function () {
      setTimeout(done, mv.ms + 250);
    }, done);
  }

  /** The new screen's parts move, from the moment the move is at. @param {Element[]} parts */
  function moveParts(parts) {
    var at = run.lead && typeof run.lead.currentTime === 'number' ? run.lead.currentTime : 0;
    parts.forEach(function (p) {
      var el = /** @type {HTMLElement} */ (p);
      // Opened over the page: the new screen hides the one under it as it comes.
      if (run.kind === 'open' && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(el).backgroundColor)) {
        el.style.backgroundColor = getComputedStyle(document.body).backgroundColor;
        run.fixes.push(el);
      }
      var a = el.animate(run.mv.part, run.opts);
      a.currentTime = at;
      run.anims.push(a);
    });
  }

  // The move ends: the ghost goes, the page is as drawn.
  function end() {
    var r = run;
    if (!r) return;
    run = null;
    r.anims.forEach(function (/** @type {Animation} */ a) {
      a.cancel();
    });
    r.fixes.forEach(function (/** @type {HTMLElement} */ el) {
      el.style.backgroundColor = '';
    });
    r.stage.remove();
    if (root) root.style.overflowX = '';
    tidy();
  }

  // The host is out of the way when nothing is in it.
  function tidy() {
    if (host && shadow && !shadow.querySelector('div')) host.style.display = 'none';
  }

  /* ── Sheets ────────────────────────────────────────────────── */

  /** @param {Element} el */
  function sheetName(el) {
    return (
      el.tagName + '.' + el.className.replace(/\s*sp-set-in\b/, '') + '|' + (el.getAttribute('aria-labelledby') || '')
    );
  }

  // A sheet just opened (a dialog along the bottom of the window) rises, and its scrim fades in.
  function sheetsIn() {
    var now = /** @type {HTMLElement[]} */ (
      Array.prototype.slice.call(root ? root.querySelectorAll('[aria-modal="true"]') : [])
    );
    var was = sheets;
    sheets = now.map(sheetName);
    if (!motionOK()) return;
    now.forEach(function (el) {
      if (was.indexOf(sheetName(el)) >= 0 || el.getAnimations().length) return;
      var cs = getComputedStyle(el);
      var r = el.getBoundingClientRect();
      if (cs.position !== 'fixed' || r.bottom < window.innerHeight - 2 || r.top <= 0) return;
      el.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: SHEET_MS, easing: EASE });
      var back = el.previousElementSibling;
      if (back && getComputedStyle(back).position === 'fixed')
        back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHEET_MS, easing: 'linear' });
    });
  }

  /* ── The draw, wrapped ─────────────────────────────────────── */

  function after(/** @type {any} */ m) {
    sheetsIn();
    if (m) start(m);
    // Drawn again while a move plays (an answer from the server): the new parts go on from the same moment.
    else if (run && run.mv.part && root) moveParts(partsOf(run.kind, root));
  }

  if (typeof StudentPage !== 'undefined' && StudentPage.addScreens) {
    var inner = StudentPage.paint;
    StudentPage.paint = function (/** @type {any} */ focusSel) {
      var m = /** @type {any} */ (null);
      try {
        m = before();
      } catch (e) {
        m = null;
      }
      inner(focusSel);
      try {
        after(m);
      } catch (e) {
        /* decoration: never stops a draw */
      }
    };
    StudentPage.addScreens({
      render: {},
      test: {},
      share: function (/** @type {any} */ s, /** @type {HTMLElement} */ r) {
        S = s;
        root = r;
        if (r) ensureHost();
      },
    });
  }

  return {
    motionOK: motionOK,
    ghostOf: ghostOf,
    frameOf: frameOf,
    stage: stage,
    show: show,
    ensureHost: ensureHost,
    place: place,
    end: end,
    tidy: tidy,
    // s/motion-swipe.js: a swipe let go past the line goes on from here (px, + is right).
    fromDrag: function (/** @type {number} */ dx) {
      drag.dx = dx;
    },
    state: function () {
      return S;
    },
    root: function () {
      return root;
    },
    running: function () {
      return !!run;
    },
    EASE: EASE,
    TAB_MS: TAB_MS,
  };
})();
