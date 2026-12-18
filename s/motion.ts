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
   What moves are copies (s/motion-ghost.js): of the screen leaving and of the one coming, drawn in a closed shadow
   root, inert and hidden from screen readers and tests, and removed when the move ends. The new screen is the real
   one from the first frame, in its own place: unseen while its copy moves (as shared/open-glide.js does the grader),
   it takes taps, focus and typing at once and never moves under a finger or a measure, so nothing waits on an
   animation. Each move is an ordinary Element.animate (shared/motion-safety.js finishes it if the page's clock
   stalls). With Reduce Motion nothing slides: the screen leaving fades out and the one coming fades in, over 150 ms,
   and a swipe does not move the page. Nothing moves in print or in a hidden tab.

   Which screen is "deeper" is read from the page's state, not from what a
   screen holds: a screen not seen since the list is opened over it, one
   already passed on the way is gone back to (`stack`). s/motion-swipe.js
   moves the page with the finger and hands its place over (`fromDrag`). */

export const StudentMotion = (function () {
  'use strict';

  let TAB_MS = 280;
  let LAYER_MS = 220;
  let SHEET_MS = 220;
  let FADE_MS = 150; // Reduce Motion: --motion-fast
  let EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease: no overshoot
  let EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)'; // a screen leaving speeds up as it goes
  // What is open over the list on the Assignments screen (s/student.js, overList), in the order it opens.
  let OVER = ['feedback', 'work', 'handout', 'card', 'bulletinFile'];
  // Card and sign-in screens: they change in place.
  let STILL = /^(card|loading$|signedout$|message$|notme$|unreached$|$)/;

  /** One move to play, made before a draw and played after it. */
  interface MotionMove {
    kind: string;
    dir: number;
    stage: HTMLElement;
    dx: number;
  }
  /** The move now playing. */
  interface MotionRun {
    stage: HTMLElement;
    come: HTMLElement | null;
    kind: string;
    opts: { duration: number; easing: string };
    anims: Animation[];
    lead?: Animation;
    onScroll?: () => void;
  }
  /** The page's state, read by name (OVER's keys). */
  type MotionState = StudentPageState & Record<string, unknown>;
  let S = null as MotionState | null;
  let root = null as HTMLElement | null;
  let last: { screen: string; layer: string; tab: string; segment: string; page: boolean } | null = null;
  let stack: string[] = [];
  let run: MotionRun | null = null;
  // A swipe let go past the line (s/motion-swipe.js): the slide goes on from where the finger left it.
  let drag = { dx: 0 };
  let sheets: string[] = [];
  let G = window.StudentGhost;

  /** Reduce Motion is on: fade, do not slide.*/
  function calm(): boolean {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** The page can play a move: a slide, or with Reduce Motion a fade. A finger moves the page (s/motion-swipe.js)
   * only when `fade` is not given: not with Reduce Motion.*/
  function motionOK(fade?: boolean): boolean {
    try {
      if (!window.matchMedia || typeof Element.prototype.animate !== 'function') return false;
      if (!fade && calm()) return false;
      if (window.matchMedia('print').matches) return false;
      return document.visibilityState !== 'hidden';
    } catch (e) {
      return false;
    }
  }

  function keyOf(st: MotionState | null) {
    let s = (st || {}) as MotionState;
    let screen = String(s.screen || '');
    let over =
      screen === 'assignments'
        ? OVER.filter(function (k) {
            // Your Work under Your Feedback's switch is a half of that screen, not a screen over it (s/fb-rubric.js).
            return !!s[k] && !(k === 'work' && s.work === s.feedback && window.FbRubric && FbRubric.drewTabs(s.work));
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
   **/
  function kindOf(a: NonNullable<typeof last> | null, b: NonNullable<typeof last>): string {
    if (!b.page) {
      stack = [];
      return '';
    }
    if (!a || !a.page) {
      stack = b.layer === 'assignments' ? ['assignments'] : ['assignments', b.layer];
      return '';
    }
    if (a.layer !== b.layer) {
      let at = stack.indexOf(b.layer);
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

  /* ── The move ──────────────────────────────────────────────── */

  // The page's lit tab and the new one, by their places in the bar on screen.
  function tabTurn(next: { tab: string }) {
    let bars = Array.prototype.slice.call(root ? root.querySelectorAll('nav') : []) as HTMLElement[];
    let bar = bars.filter(function (b) {
      return b.querySelector('[data-act="tab"]') && b.offsetParent !== null;
    })[0];
    if (!bar) return 0;
    let ids = Array.prototype.map.call(bar.querySelectorAll('[data-act="tab"]'), function (b: Element) {
      return b.getAttribute('data-tab');
    });
    let on = bar.querySelector('[data-act="tab"][aria-current="page"]');
    let from = on ? ids.indexOf(on.getAttribute('data-tab')) : -1;
    let to = ids.indexOf(next.tab);
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // The segment switch in `el`, or null: the row of two or more segment buttons.
  function segTrack(el: ParentNode): Element | null {
    let b = el.querySelector('[data-act="segment"][aria-pressed]');
    let t = b && b.parentElement;
    return t && t.querySelectorAll(':scope > [data-act="segment"]').length > 1 ? t : null;
  }

  function segTurn(next: { segment: string }) {
    let t = root && segTrack(root);
    if (!t) return 0;
    let btns = Array.prototype.slice.call(t.querySelectorAll(':scope > [data-act="segment"]'));
    let from = btns.findIndex(function (b: Element) {
      return b.getAttribute('aria-pressed') === 'true';
    });
    let to = btns.findIndex(function (b: Element) {
      return b.getAttribute('data-segment') === next.segment;
    });
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // What moves, in a page drawn: the tab's page, the list under the segments, or the whole screen.
  function partsOf(kind: string, r: HTMLElement): Element[] {
    if (kind === 'tab') {
      let main = r.querySelector('.sp-view > main');
      return main ? [main] : [];
    }
    if (kind === 'segment') {
      let parts = [];
      for (let el = segTrack(r); el && el.nextElementSibling; el = el.nextElementSibling)
        parts.push(el.nextElementSibling);
      return parts;
    }
    return Array.prototype.slice.call(r.children);
  }

  // Before the draw: what is leaving, copied, while it is still on screen.
  function before() {
    let next = keyOf(S);
    let kind = kindOf(last, next);
    last = next;
    window.StudentMotionPill.before(root, kind === 'tab');
    if (!kind || !root || !motionOK(true)) return null;
    let dir = kind === 'tab' ? tabTurn(next) : kind === 'segment' ? segTurn(next) : 1;
    if (!dir) return null;
    end();
    let st = G.ghostOf(partsOf(kind, root), kind === 'back', root);
    return st ? { kind: kind, dir: dir, stage: st, dx: drag.dx } : null;
  }

  /** The moves for each kind: the copy leaving, and the copy of the new screen coming.
   **/
  function movesOf(m: MotionMove, w: number) {
    let x = function (v: number) {
      return { transform: 'translateX(' + v + 'px)' };
    };
    // Reduce Motion: the screen leaving fades out where it stands, the one coming fades in.
    if (calm())
      return {
        z: m.kind === 'tab' || m.kind === 'segment' ? '1' : '50',
        ms: FADE_MS,
        ghost: [{ opacity: 1 }, { opacity: 0 }],
        come: m.kind === 'back' ? null : [{ opacity: 0 }, { opacity: 1 }],
      };
    if (m.kind === 'open')
      return { z: '50', ms: LAYER_MS, ghost: [{ opacity: 1 }, { opacity: 0 }], come: [x(w), { transform: 'none' }] };
    if (m.kind === 'back') return { z: '50', ms: LAYER_MS, ease: EASE_IN, ghost: [x(0), x(w)], come: null };
    let left = 1 - Math.min(Math.abs(m.dx) / w, 0.9);
    return {
      z: '1',
      ms: Math.round(TAB_MS * (m.dx ? Math.max(left, 0.4) : 1)),
      ghost: [x(m.dx), x(-m.dir * w)],
      come: [x(m.dir * w + m.dx), { transform: 'none' }],
    };
  }

  // The real new screen, already in its place and working, is not seen until the move ends (open-glide.js does the
  // same): what is seen coming is its copy. So nothing on the page moves under a finger or a measure.
  let HIDE = [{ opacity: 0 }, { opacity: 0 }];

  // After the draw: the copy leaving goes, the copy of the new screen comes.
  function start(m: MotionMove) {
    drag.dx = 0;
    let r = root as HTMLElement;
    let parts = partsOf(m.kind, r);
    let box = parts[0] ? parts[0].getBoundingClientRect() : null;
    let wide = m.kind === 'open' || m.kind === 'back';
    let w = wide ? window.innerWidth - (box ? Math.max(box.left, 0) : 0) : box ? box.width : 0;
    let come = w && m.kind !== 'back' ? G.ghostOf(parts, false, r, m.kind === 'open') : null;
    if (!w || (m.kind !== 'back' && !come)) {
      m.stage.remove();
      G.tidy();
      return;
    }
    let mv = movesOf(m, w);
    let opts = { duration: mv.ms, easing: mv.ease || EASE };
    run = { stage: m.stage, come: come, kind: m.kind, opts: opts, anims: [] };
    G.show(mv.z);
    let lead = m.stage.animate(mv.ghost, opts);
    run.lead = lead;
    if (come) run.anims.push(come.animate(mv.come, opts));
    hideParts(parts);
    follow(come);
    let me = run;
    let done = function () {
      if (run === me) end();
    };
    lead.onfinish = done;
    lead.oncancel = done;
    // A safety net counted from the start: a page busy drawing holds the start back.
    lead.ready.then(function () {
      setTimeout(done, mv.ms + 250);
    }, done);
  }

  /** The copy coming stays over its screen when the page scrolls under it (s/student.js puts a tab's page at its
   * top after the draw).*/
  function follow(come: HTMLElement | null) {
    if (!come) return;
    let y0 = window.scrollY;
    let cur = run!;
    cur.onScroll = function () {
      come.style.top = y0 - window.scrollY + 'px';
    };
    window.addEventListener('scroll', cur.onScroll, { passive: true });
  }

  /** The new screen's real parts are unseen while the move plays (from the moment it is at).*/
  function hideParts(parts: Element[]) {
    let cur = run!;
    if (!cur.come) return;
    let at = cur.lead && typeof cur.lead.currentTime === 'number' ? cur.lead.currentTime : 0;
    parts.forEach(function (p) {
      let a = p.animate(HIDE, cur.opts);
      a.currentTime = at;
      cur.anims.push(a);
    });
  }

  // The move ends: the copies go, the page is as drawn.
  function end() {
    let r = run;
    if (!r) return;
    run = null;
    r.anims.forEach(function (a: Animation) {
      a.cancel();
    });
    r.stage.remove();
    if (r.come) r.come.remove();
    if (r.onScroll) window.removeEventListener('scroll', r.onScroll);
    G.tidy();
  }

  /* ── Sheets ────────────────────────────────────────────────── */

  function sheetName(el: Element) {
    return (
      el.tagName + '.' + el.className.replace(/\s*sp-set-in\b/, '') + '|' + (el.getAttribute('aria-labelledby') || '')
    );
  }

  // A sheet just opened (a dialog along the bottom of the window): its copy rises over it, and its scrim fades in.
  function sheetsIn() {
    let now = Array.prototype.slice.call(root ? root.querySelectorAll('[aria-modal="true"]') : []) as HTMLElement[];
    let was = sheets;
    sheets = now.map(sheetName);
    if (!motionOK(true)) return;
    now.forEach(function (el) {
      if (was.indexOf(sheetName(el)) >= 0 || el.getAnimations().length) return;
      let r = el.getBoundingClientRect();
      if (getComputedStyle(el).position !== 'fixed' || r.bottom < window.innerHeight - 2 || r.top <= 0) return;
      rise(el, window.innerHeight - r.top);
    });
  }

  function rise(el: HTMLElement, dy: number) {
    let copy = G.ghostOf([el], false, root);
    if (!copy) return;
    let fade = calm();
    let ms = fade ? FADE_MS : SHEET_MS;
    let opts = { duration: ms, easing: EASE };
    G.show('50');
    let hide = el.animate(HIDE, opts);
    let from = fade ? { opacity: 0 } : { transform: 'translateY(' + dy + 'px)' };
    let a = copy.animate([from, fade ? { opacity: 1 } : { transform: 'none' }], opts);
    let back = el.previousElementSibling;
    if (back && getComputedStyle(back).position === 'fixed') back.animate([{ opacity: 0 }, { opacity: 1 }], opts);
    let done = function () {
      hide.cancel();
      copy.remove();
      G.tidy();
    };
    a.onfinish = done;
    a.oncancel = done;
    a.ready.then(function () {
      setTimeout(done, ms + 250);
    }, done);
  }

  /* ── The draw, wrapped ─────────────────────────────────────── */

  function after(m: MotionMove | null) {
    sheetsIn();
    window.StudentMotionPill.glide(root, TAB_MS);
    if (m) start(m);
    // Drawn again while a move plays (an answer from the server): the new parts stay unseen until it ends.
    else if (run && root) hideParts(partsOf(run.kind, root));
  }

  if (window.StudentPage) {
    let inner = StudentPage.paint;
    StudentPage.paint = function (focusSel) {
      let m = null;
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
      share: function (s, r: HTMLElement) {
        S = s as MotionState;
        root = r;
        if (r && motionOK(true)) G.ensureHost();
      },
    });
  }

  return {
    motionOK: motionOK,
    end: end,
    // s/motion-swipe.js: a swipe let go past the line goes on from here (px, + is right).
    fromDrag: function (dx: number) {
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

window.StudentMotion = StudentMotion; // bridge until the classic files that read it import it
