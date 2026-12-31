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
     - a screen opened from a card (Check and Hand In, Write in FullVision, a quiz,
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

  const TAB_MS = 280;
  const LAYER_MS = 220;
  const SHEET_MS = 220;
  const FADE_MS = 150; // Reduce Motion: --motion-fast
  const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'; // --motion-ease: no overshoot
  const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)'; // a screen leaving speeds up as it goes
  // What is open over the list on the Assignments screen (s/student.js, overList), in the order it opens.
  const OVER = ['feedback', 'work', 'handout', 'card', 'bulletinFile'];
  // Card and sign-in screens: they change in place.
  const STILL = /^(card|loading$|signedout$|message$|notme$|unreached$|$)/;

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
  const drag = { dx: 0 };
  let sheets: string[] = [];
  const G = window.StudentGhost;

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

  function keyOf(s: MotionState | null) {
    const screen = String((s && s.screen) || '');
    const over =
      screen === 'assignments'
        ? OVER.filter(function (k) {
            // Your Work under Your Feedback's switch is a half of that screen, not a screen over it (s/fb-rubric.js).
            return (
              !!s![k] && !(k === 'work' && s!.work === s!.feedback && window.FbRubric && FbRubric.drewTabs(s!.work))
            );
          }).join('+')
        : '';
    return {
      screen: screen,
      layer: screen + (over ? ':' + over : ''),
      tab: String(s!.tab || ''),
      segment: String(s!.segment || ''),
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
      const at = stack.indexOf(b.layer);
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
    const bars = Array.prototype.slice.call(root ? root.querySelectorAll('nav') : []) as HTMLElement[];
    const bar = bars.filter(function (b) {
      return b.querySelector('[data-act="tab"]') && b.offsetParent !== null;
    })[0];
    if (!bar) return 0;
    const ids = Array.prototype.map.call(bar.querySelectorAll('[data-act="tab"]'), function (b: Element) {
      return b.getAttribute('data-tab');
    });
    const on = bar.querySelector('[data-act="tab"][aria-current="page"]');
    const from = on ? ids.indexOf(on.getAttribute('data-tab')) : -1;
    const to = ids.indexOf(next.tab);
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // The segment switch in `el`, or null: the row of two or more segment buttons.
  function segTrack(el: ParentNode): Element | null {
    const b = el.querySelector('[data-act="segment"][aria-pressed]');
    const t = b && b.parentElement;
    return t && t.querySelectorAll(':scope > [data-act="segment"]').length > 1 ? t : null;
  }

  function segTurn(next: { segment: string }) {
    const t = root && segTrack(root);
    if (!t) return 0;
    const btns = Array.prototype.slice.call(t.querySelectorAll(':scope > [data-act="segment"]'));
    const from = btns.findIndex(function (b: Element) {
      return b.getAttribute('aria-pressed') === 'true';
    });
    const to = btns.findIndex(function (b: Element) {
      return b.getAttribute('data-segment') === next.segment;
    });
    return from < 0 || to < 0 || from === to ? 0 : to > from ? 1 : -1;
  }

  // What moves, in a page drawn: the tab's page, the list under the segments, or the whole screen.
  function partsOf(kind: string, r: HTMLElement): Element[] {
    if (kind === 'tab') {
      const main = r.querySelector('.sp-view > main');
      return main ? [main] : [];
    }
    if (kind === 'segment') {
      const parts = [];
      for (let el = segTrack(r); el && el.nextElementSibling; el = el.nextElementSibling)
        parts.push(el.nextElementSibling);
      return parts;
    }
    return Array.prototype.slice.call(r.children);
  }

  // Before the draw: what is leaving, copied, while it is still on screen.
  function before() {
    const next = keyOf(S);
    const kind = kindOf(last, next);
    last = next;
    window.StudentMotionPill.before(root, kind === 'tab');
    if (!kind || !root || !motionOK(true)) return null;
    const dir = kind === 'tab' ? tabTurn(next) : kind === 'segment' ? segTurn(next) : 1;
    if (!dir) return null;
    end();
    const st = G.ghostOf(partsOf(kind, root), kind === 'back', root);
    return st ? { kind: kind, dir: dir, stage: st, dx: drag.dx } : null;
  }

  /** The moves for each kind: the copy leaving, and the copy of the new screen coming.
   **/
  function movesOf(m: MotionMove, w: number) {
    const x = function (v: number) {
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
    const left = 1 - Math.min(Math.abs(m.dx) / w, 0.9);
    return {
      z: '1',
      ms: Math.round(TAB_MS * (m.dx ? Math.max(left, 0.4) : 1)),
      ghost: [x(m.dx), x(-m.dir * w)],
      come: [x(m.dir * w + m.dx), { transform: 'none' }],
    };
  }

  // The real new screen, already in its place and working, is not seen until the move ends (open-glide.js does the
  // same): what is seen coming is its copy. So nothing on the page moves under a finger or a measure.
  const HIDE = [{ opacity: 0 }, { opacity: 0 }];

  // After the draw: the copy leaving goes, the copy of the new screen comes.
  function start(m: MotionMove) {
    drag.dx = 0;
    const r = root as HTMLElement;
    const parts = partsOf(m.kind, r);
    const box = parts[0] ? parts[0].getBoundingClientRect() : null;
    const wide = m.kind === 'open' || m.kind === 'back';
    const w = wide ? window.innerWidth - (box ? Math.max(box.left, 0) : 0) : box ? box.width : 0;
    const come = w && m.kind !== 'back' ? G.ghostOf(parts, false, r, m.kind === 'open') : null;
    if (!w || (m.kind !== 'back' && !come)) {
      m.stage.remove();
      G.tidy();
      return;
    }
    const mv = movesOf(m, w);
    const opts = { duration: mv.ms, easing: mv.ease || EASE };
    run = { stage: m.stage, come: come, kind: m.kind, opts: opts, anims: [] };
    G.show(mv.z);
    const lead = m.stage.animate(mv.ghost, opts);
    run.lead = lead;
    if (come) run.anims.push(come.animate(mv.come, opts));
    hideParts(parts);
    follow(come);
    const me = run;
    const done = function () {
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
    const y0 = window.scrollY;
    run!.onScroll = function () {
      come.style.top = y0 - window.scrollY + 'px';
    };
    window.addEventListener('scroll', run!.onScroll, { passive: true });
  }

  /** The new screen's real parts are unseen while the move plays (from the moment it is at).*/
  function hideParts(parts: Element[]) {
    if (!run!.come) return;
    const at = run!.lead && typeof run!.lead.currentTime === 'number' ? run!.lead.currentTime : 0;
    parts.forEach(function (p) {
      const a = p.animate(HIDE, run!.opts);
      a.currentTime = at;
      run!.anims.push(a);
    });
  }

  // The move ends: the copies go, the page is as drawn.
  function end() {
    const r = run;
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
    const now = Array.prototype.slice.call(root ? root.querySelectorAll('[aria-modal="true"]') : []) as HTMLElement[];
    const was = sheets;
    sheets = now.map(sheetName);
    if (!motionOK(true)) return;
    now.forEach(function (el) {
      if (was.indexOf(sheetName(el)) >= 0 || el.getAnimations().length) return;
      const r = el.getBoundingClientRect();
      if (getComputedStyle(el).position !== 'fixed' || r.bottom < window.innerHeight - 2 || r.top <= 0) return;
      rise(el, window.innerHeight - r.top);
    });
  }

  function rise(el: HTMLElement, dy: number) {
    const copy = G.ghostOf([el], false, root);
    if (!copy) return;
    const fade = calm();
    const ms = fade ? FADE_MS : SHEET_MS;
    const opts = { duration: ms, easing: EASE };
    G.show('50');
    const hide = el.animate(HIDE, opts);
    const from = fade ? { opacity: 0 } : { transform: 'translateY(' + dy + 'px)' };
    const a = copy.animate([from, fade ? { opacity: 1 } : { transform: 'none' }], opts);
    const back = el.previousElementSibling;
    if (back && getComputedStyle(back).position === 'fixed') back.animate([{ opacity: 0 }, { opacity: 1 }], opts);
    const done = function () {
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
    const inner = StudentPage.paint;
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
