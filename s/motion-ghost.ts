// @ts-check
/* motion-ghost.js — the copy of a student page screen that is leaving
   (s/motion.js, s/motion-swipe.js).

   A slide shows two screens at once, but the page draws only one: the one
   leaving is copied here, into a closed shadow root in a host outside the
   page's root (so a draw never replaces it), with copies of the page's own
   stylesheets. Each part is placed where it was on screen, inside copies of
   its ancestors (for the page's selectors and container queries) that paint
   nothing. The host is inert and aria-hidden, takes no pointer, and a closed
   shadow root is out of reach of the page's scripts and of tests, so nothing
   can be found or tapped twice. */
export const StudentGhost = (function () {
  'use strict';

  let host = null as HTMLElement | null;
  let shadow = null as ShadowRoot | null;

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
    const sh = shadow as ShadowRoot;
    const have = Array.prototype.map.call(sh.querySelectorAll('link'), function (l: Element) {
      return l.getAttribute('href');
    });
    document.querySelectorAll('link[rel="stylesheet"]').forEach(function (l) {
      if (have.indexOf(l.getAttribute('href')) < 0) sh.appendChild(l.cloneNode(false));
    });
    return true;
  }

  function setAt(
    el: HTMLElement,
    r: { left: number; top: number; width: number; height?: number },
    pr: { left: number; top: number },
  ) {
    Object.assign(el.style, {
      position: 'absolute',
      left: r.left - pr.left + 'px',
      top: r.top - pr.top + 'px',
      width: r.width + 'px',
      height: r.height == null ? 'auto' : r.height + 'px',
      margin: '0',
      transform: 'none',
      animation: 'none',
    });
  }

  /** An ancestor's copy: its classes (for the page's selectors and container queries), nothing painted.
   **/
  function frameOf(
    a: Element,
    r: { left: number; top: number; width: number; height?: number },
    pr: { left: number; top: number },
  ) {
    const c = a.cloneNode(false) as HTMLElement;
    setAt(c, r, pr);
    c.style.cssText += ';background:transparent;border:0;box-shadow:none;overflow:visible;min-height:0;max-width:none';
    return c;
  }

  /** A part's copy keeps where its own boxes were scrolled to (a handout's pages on a card).
   **/
  function keepScroll(from: Element, to: Element) {
    const a = from.querySelectorAll('*');
    const b = to.querySelectorAll('*');
    for (let i = 0; i < a.length && i < b.length; i++) {
      if (a[i].scrollLeft || a[i].scrollTop) {
        b[i].scrollLeft = a[i].scrollLeft;
        b[i].scrollTop = a[i].scrollTop;
      }
    }
  }

  /** A stage over the whole window, empty, in the host.*/
  function stage(opaque: boolean) {
    const st = document.createElement('div');
    st.style.cssText = 'position:absolute;inset:0;';
    if (opaque) st.style.background = getComputedStyle(document.body).backgroundColor;
    (shadow as ShadowRoot).appendChild(st);
    return st;
  }

  /** Copies of `parts` (children of one parent in `root`, the page's root), each where it is on screen now.
   * `opaque`: the stage hides the page under it; `fill`: each part does, where it has no colour of its own.
   **/
  function ghostOf(parts: Element[], opaque: boolean, root: HTMLElement | null, fill?: boolean): HTMLElement | null {
    if (!parts.length || !root || !ensureHost()) return null;
    const chain = [];
    for (let a = parts[0].parentElement; a && a !== root.parentElement; a = a.parentElement) chain.unshift(a);
    const st = stage(opaque);
    let holder = st as HTMLElement;
    let pr = { left: 0, top: 0 };
    chain.forEach(function (anc) {
      const r = anc.getBoundingClientRect();
      const c = frameOf(anc, r, pr);
      holder.appendChild(c);
      holder = c;
      pr = r;
    });
    parts.forEach(function (p) {
      const c = p.cloneNode(true) as HTMLElement;
      setAt(c, p.getBoundingClientRect(), pr);
      if (fill && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(p).backgroundColor))
        c.style.backgroundColor = getComputedStyle(document.body).backgroundColor;
      holder.appendChild(c);
      keepScroll(p, c);
    });
    return st;
  }

  function show(z: string) {
    if (!host) return;
    host.style.zIndex = z;
    host.style.display = 'block';
  }

  // The host is out of the way when nothing is in it.
  function tidy() {
    if (host && shadow && !shadow.querySelector('div')) host.style.display = 'none';
  }

  return {
    ensureHost: ensureHost,
    setAt: setAt,
    frameOf: frameOf,
    stage: stage,
    ghostOf: ghostOf,
    show: show,
    tidy: tidy,
  };
})();

window.StudentGhost = StudentGhost; // bridge until the classic files that read it import it
