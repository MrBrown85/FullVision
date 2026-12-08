// @ts-check
/* tab-room.js — how much of the page's bottom the tab bar covers, measured.

   Each screen's content leaves --m-tab-under clear at its bottom, so its last card or its buttons end just above
   the tab bar (styles.css). The sum it was (the bar, its gap, and Safari's toolbar as 100lvh − 100svh) came out
   about 80 points too big when the app is opened from the Home Screen, where there is no toolbar: the Students
   card stopped short of the bar and Bulletins' two buttons floated above it (Colin, Dec 6 2026: "the cards should
   re-size as to the size of available space. same with the button placement"). So it is measured: from the top of
   the tab bar to the bottom of the page, in Safari and from the Home Screen alike, again on a turn or a resize.
   The sum in styles.css stays as the first guess, until this runs. */
(function () {
  'use strict';

  function measure() {
    const bar = document.getElementById('m-tab-bar');
    if (!bar || !bar.offsetHeight || !document.body) return; // a screen that hides the bar keeps the last measure
    const under = document.body.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
    if (under > 0) document.body.style.setProperty('--m-tab-under', Math.round(under) + 'px');
  }

  function soon() {
    requestAnimationFrame(measure);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon);
  else soon();
  window.addEventListener('load', soon);
  window.addEventListener('resize', soon);
  window.addEventListener('orientationchange', function () {
    setTimeout(measure, 300);
  });
  window.addEventListener('pageshow', soon);
})();
