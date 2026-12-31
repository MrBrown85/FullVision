// @ts-check
/* motion-swipe.ts — on a phone, a sideways swipe moves between the tabs, as
   in Instagram or Snapchat (Colin, Dec 4 2026; docs/decisions/
   2026-12-04-student-page-motion.md).

   A finger that moves sideways first (more than 8 px, more sideways than up
   or down) takes the tab's page with it, one to one, with the next tab's page
   beside it; one that moves up or down first scrolls the page as it always
   has (touch-action: pan-y, s/motion.css). Let go past a fifth of the width,
   or flicked, the page goes on to that tab: the tab's own button is pressed,
   so the page changes exactly as a tap changes it, and s/motion.ts slides it
   on from where the finger left it. Let go short of the line, it slides back.
   The first and last tabs go no further than their edge.

   Only on the tabs' pages on a phone (the bar along the bottom showing), with
   nothing open over them, and not on a box that scrolls sideways itself (a
   handout's pages on a card), a text box or a button being held to drag.
   The page beside is a picture of that tab's page drawn the same way
   (StudentPageView.html), in s/motion.ts's ghost: nothing in it can be
   tapped, and it goes when the finger lifts. Nothing with Reduce Motion. */
(function () {
  'use strict';

  const M = window.StudentMotion;
  const G = window.StudentGhost;
  if (!M || !G) return;

  const START = 8; // px before the direction is decided
  const LINE = 0.2; // of the width: past it, the page goes on
  const FLICK = 0.4; // px per ms: a flick goes on, however short
  // Cleared in the copy of the page drawn beside: nothing open over it, no sheet.
  const CLOSED = {
    feedback: null,
    work: null,
    handout: null,
    card: null,
    bulletinFile: null,
    whole: null,
    compare: null,
    levels: null,
    settings: false,
    logout: false,
    handoutMenu: null,
    classHold: '',
  };

  // Open over the list: no swipe (s/student.ts, overList).
  const OVER = ['feedback', 'work', 'handout', 'card', 'bulletinFile'];

  /** A finger down on a tab's page: where it began, and, once it turns sideways, the pages it drags. */
  interface Drag {
    id: number;
    x: number;
    y: number;
    on: boolean;
    main: HTMLElement;
    bar: Element;
    dx: number;
    v: number;
    t: number;
    n: { prev: string; next: string };
    w: number;
    stage: HTMLElement;
  }
  let d: Drag | null = null;

  function sideways(el: Element, main: Element) {
    for (let e = el as Element | null; e && e !== main; e = e.parentElement) {
      const ox = getComputedStyle(e).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && e.scrollWidth > e.clientWidth + 1) return true;
    }
    return false;
  }

  /** The tab's page under the finger, when a swipe may start there.*/
  function pageUnder(e: PointerEvent) {
    const S = M.state();
    const root = M.root();
    if (!S || !root || S.screen !== 'assignments' || e.pointerType === 'mouse' || !e.isPrimary) return null;
    if (S.settings || S.logout || S.handoutMenu || S.classHold || !M.motionOK()) return null;
    if (
      OVER.some(function (k) {
        return !!S[k];
      })
    )
      return null;
    const bar = root.querySelector('.sp-tabs-bottom');
    const main = root.querySelector('.sp-view > main');
    const t = e.target as Element;
    if (!bar || !main || getComputedStyle(bar).display === 'none' || !main.contains(t)) return null;
    if (t.closest('input, textarea, select, [contenteditable], [draggable="true"]') || sideways(t, main)) return null;
    return { main: main as HTMLElement, bar: bar };
  }

  /** The tab before and after the one on, by the bar.*/
  function neighbours(bar: Element) {
    const ids = Array.from(bar.querySelectorAll('[data-act="tab"]'), function (b) {
      return b.getAttribute('data-tab') || '';
    });
    const on = bar.querySelector('[aria-current="page"]');
    const at = on ? ids.indexOf(on.getAttribute('data-tab') || '') : -1;
    return at < 0 ? null : { prev: ids[at - 1] || '', next: ids[at + 1] || '' };
  }

  /** The page of tab `id` beside the one on (side -1 left, 1 right), in the ghost. */
  function besideOf(st: HTMLElement, id: string, side: number) {
    const S = M.state();
    const SP = window.StudentPage;
    const PV = window.StudentPageView;
    if (!id || !PV || !SP || typeof SP.viewOf !== 'function') return;
    const ui = Object.assign({}, S, CLOSED, { tab: id });
    const view = SP.viewOf(ui);
    if (!view) return;
    // page-view.ts's own page, every name through esc, read into a document of its own (nothing in it runs) and
    // drawn only into the ghost, which nothing can tap.
    const sv = new DOMParser().parseFromString(PV.html(view, ui), 'text/html').querySelector('.sp-view');
    const main = (sv && sv.querySelector(':scope > main')) as HTMLElement | null;
    const root = M.root() as HTMLElement;
    const realView = root.querySelector('.sp-view');
    const realMain = realView && realView.querySelector(':scope > main');
    if (!sv || !main || !realView || !realMain) return;
    const rr = root.getBoundingClientRect();
    const vr = realView.getBoundingClientRect();
    const mr = realMain.getBoundingClientRect();
    const rf = G.frameOf(root, rr, { left: 0, top: 0 });
    const vf = G.frameOf(sv, vr, rr);
    // At the top of its page, as it opens: under the header, wherever this page is scrolled to.
    G.setAt(main, { left: mr.left + side * mr.width, top: mr.top + window.scrollY, width: mr.width }, vr);
    vf.appendChild(main);
    rf.appendChild(vf);
    st.appendChild(rf);
  }

  function down(e: PointerEvent) {
    if (d) return;
    const at = pageUnder(e);
    if (!at) return;
    d = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      on: false,
      main: at.main,
      bar: at.bar,
      dx: 0,
      v: 0,
      t: e.timeStamp,
    } as Drag;
  }

  // Sideways first: the page and the ones beside it are taken.
  function begin() {
    const n = neighbours(d!.bar);
    if (!n || !G.ensureHost()) {
      d = null;
      return;
    }
    M.end();
    d!.n = n;
    d!.w = d!.main.getBoundingClientRect().width;
    d!.stage = G.stage(false);
    besideOf(d!.stage, n.prev, -1);
    besideOf(d!.stage, n.next, 1);
    G.show('1');
    d!.on = true;
  }

  function move(e: PointerEvent) {
    if (!d || e.pointerId !== d.id) return;
    let dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) > START && Math.abs(dy) >= Math.abs(dx)) d = null;
      else if (Math.abs(dx) > START) begin();
      if (!d || !d.on) return;
    }
    // The first and last tabs stop at their edge.
    if ((dx > 0 && !d.n.prev) || (dx < 0 && !d.n.next)) dx = 0;
    const dt = e.timeStamp - d.t;
    if (dt > 0) d.v = (dx - d.dx) / dt;
    d.t = e.timeStamp;
    d.dx = dx;
    const tx = 'translateX(' + dx + 'px)';
    d.main.style.transform = tx;
    d.stage.style.transform = tx;
  }

  function up(e: PointerEvent) {
    if (!d || e.pointerId !== d.id) return;
    const g = d;
    d = null;
    if (!g.on) return;
    let go =
      e.type === 'pointerup'
        ? g.dx < -g.w * LINE || g.v < -FLICK
          ? g.n.next
          : g.dx > g.w * LINE || g.v > FLICK
            ? g.n.prev
            : ''
        : '';
    if (go && (go === g.n.next) !== g.dx < 0) go = '';
    const btn = go ? g.bar.querySelector('[data-act="tab"][data-tab="' + go + '"]') : null;
    if (btn) {
      g.main.style.transform = '';
      g.stage.remove();
      M.fromDrag(g.dx);
      // A swipe just before this one is still eating its lift's click; this tab's press is not that click.
      stopEating();
      (btn as HTMLElement).click();
      M.fromDrag(0);
      eatClick();
      return;
    }
    eatClick();
    back(g);
  }

  // Short of the line: the page slides back to where it was, and the pages beside it with it.
  function back(g: Drag) {
    g.main.style.transform = '';
    const frames = [{ transform: 'translateX(' + g.dx + 'px)' }, { transform: 'none' }];
    const opts = { duration: Math.round(80 + (M.TAB_MS - 80) * Math.min(Math.abs(g.dx) / g.w, 1)), easing: M.EASE };
    g.main.animate(frames, opts);
    const a = g.stage.animate(frames, opts);
    const done = function () {
      g.stage.remove();
      G.tidy();
    };
    a.onfinish = done;
    a.oncancel = done;
    setTimeout(done, opts.duration + 250);
  }

  // The lift after a swipe is not a tap on what was under the finger. One eater at a time: a second swipe inside
  // the 400 ms ends the first's, so its own tab press goes through (two quick swipes, two tabs).
  let eating: null | (() => void) = null;
  function stopEating() {
    if (eating) eating();
  }
  function eatClick() {
    stopEating();
    const eat = function (ev: Event) {
      ev.stopPropagation();
      ev.preventDefault();
    };
    document.addEventListener('click', eat, true);
    const timer = setTimeout(stop, 400);
    function stop() {
      clearTimeout(timer);
      document.removeEventListener('click', eat, true);
      eating = null;
    }
    eating = stop;
  }

  document.addEventListener('pointerdown', down, { passive: true });
  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerup', up, { passive: true });
  document.addEventListener('pointercancel', up, { passive: true });
  // Safari applies :active (the buttons' dip, s/motion.css) only on a page that listens for touches.
  document.addEventListener('touchstart', function () {}, { passive: true });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
