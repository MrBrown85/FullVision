// @ts-check
/* pin-page.js — the phone app's page stays put.
   The page is pinned to the screen (styles.css, body.mobile-mode) and only
   each screen's content scrolls. iOS can still leave the page itself
   scrolled: it puts a scroll back after a reload, scrolls the page to show a
   field the keyboard would cover and does not always scroll it back, and can
   lose its place on a turn. That slides the tab bar up and shows a strip
   under it, so whenever the page is found scrolled and no field is being
   typed in, it goes back to the top. */

(function () {
  'use strict';

  function _pinPage() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    function typing() {
      const a = document.activeElement;
      return a instanceof HTMLElement && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    }
    function settle() {
      if ((window.scrollY || window.scrollX) && !typing()) window.scrollTo(0, 0);
    }
    window.addEventListener('scroll', settle, { passive: true });
    window.addEventListener('pageshow', settle);
    window.addEventListener('orientationchange', function () {
      setTimeout(settle, 300);
    });
    document.addEventListener('focusout', function () {
      setTimeout(settle, 0);
    });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', settle);
  }

  /* A sheet stays above the keyboard. The keyboard shrinks only the visible
     part of the screen (visualViewport), so a sheet fixed to the bottom stayed
     under it, and its field with it (Colin, Dec 6 2026: Write a Bulletin's
     Words, from the Home Screen). --m-kb is how much of the screen's bottom
     the keyboard covers and --m-vvh the height left above it; styles.css
     lifts and fits .m-sheet by them, and the field being typed in is brought
     into sight inside the sheet. */
  function _sheetOverKeyboard() {
    const vv = window.visualViewport;
    if (!vv) return;
    const view = vv;
    const root = document.documentElement;
    let raf = 0;
    function measure() {
      raf = 0;
      const kb = Math.max(0, Math.round(root.clientHeight - (view.offsetTop + view.height)));
      root.style.setProperty('--m-kb', kb + 'px');
      root.style.setProperty('--m-vvh', Math.round(view.height) + 'px');
      root.classList.toggle('m-kb-up', kb > 80);
      const a = document.activeElement;
      if (kb > 80 && a instanceof HTMLElement && a.closest('.m-sheet')) a.scrollIntoView({ block: 'nearest' });
    }
    function later() {
      if (!raf) raf = requestAnimationFrame(measure);
    }
    vv.addEventListener('resize', later);
    vv.addEventListener('scroll', later);
    document.addEventListener('focusin', later);
    measure();
  }

  _pinPage();
  _sheetOverKeyboard();
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
