// @ts-check
/* tab-room.js — how much of the page's bottom the tab bar covers, measured.

   Each screen's content leaves --m-tab-under clear at its bottom, so its last card or its buttons end just above
   the tab bar (styles.css). The sum it was (the bar, its gap, and Safari's toolbar as 100lvh − 100svh) came out
   about 80 points too big when the app is opened from the Home Screen, where there is no toolbar: the Students
   card stopped short of the bar and Bulletins' two buttons floated above it (Colin, Dec 6 2026: "the cards should
   re-size as to the size of available space. same with the button placement"). So it is measured: from the top of
   the tab bar to the bottom of the page, in Safari and from the Home Screen alike, again on a turn or a resize.
   The sum in styles.css stays as the first guess, until this runs.

   A measure taken while iOS has the page moved is wrong, and it stayed until the next resize: with the keyboard up
   iOS scrolls the page to show the field, the page's bottom rises and the fixed bar does not, so the room came out
   the scroll smaller (7 px) and Post a Photo and Write a Bulletin sat under the tab bar (Colin, Dec 8 2026, from
   the Home Screen). So the page's own scroll is added back, nothing is measured while a field is being typed in or
   the keyboard is up, the room is never less than the bar and its gap, and it is measured again once the page is
   back in place (pin-page.js scrolls it back) and the keyboard has gone. */
(function () {
  'use strict';

  function typing() {
    const a = document.activeElement;
    return a instanceof HTMLElement && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  function measure() {
    const bar = document.getElementById('m-tab-bar');
    if (!bar || !bar.offsetHeight || !document.body) return; // a screen that hides the bar keeps the last measure
    if (typing() || document.documentElement.classList.contains('m-kb-up')) return; // measured once it goes
    // The least the bar takes: itself and the gap under it (#m-tab-bar's bottom).
    const least = bar.offsetHeight + (parseFloat(getComputedStyle(bar).bottom) || 0);
    const pageBottom = document.body.getBoundingClientRect().bottom + (window.scrollY || 0);
    const under = Math.max(least, pageBottom - bar.getBoundingClientRect().top);
    document.body.style.setProperty('--m-tab-under', Math.round(under) + 'px');
  }

  let raf = 0;
  function soon() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      measure();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon);
  else soon();
  window.addEventListener('load', soon);
  window.addEventListener('resize', soon);
  window.addEventListener('orientationchange', function () {
    setTimeout(measure, 300);
  });
  window.addEventListener('pageshow', soon);
  // The page back in place (pin-page.js), and the keyboard gone.
  window.addEventListener('scroll', soon, { passive: true });
  document.addEventListener('focusout', function () {
    setTimeout(soon, 0);
  });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', soon);
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
